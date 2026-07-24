"use client";

import { useEffect, useRef, useState } from "react";
import {
  type FormState,
  type ImportResult,
  parseImportedJson,
  type SettingKey,
} from "@/lib/form-state";
import { IMPORT_PROMPT } from "@/lib/import-prompt";

// The three-step import dialog: copy a prompt, run it against your cap-table
// export in whatever assistant you use, paste the JSON back. A file picker is
// offered alongside the textarea for anyone who already has an exported file —
// it loads the file's text into the same textarea, so there's one Import path
// and the contents stay visible and editable before committing.
export function ImportModal({
  onImport,
  onClose,
}: {
  // Returns false when the user backs out at the replace-everything
  // confirmation, which leaves the dialog open and untouched. `missing` lists
  // the settings the file didn't supply, for the form to flag.
  onImport: (state: FormState, missing: SettingKey[]) => boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Name of the uploaded file, so the confirmation can say where data came
  // from. Cleared once the textarea is edited by hand.
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Escape closes, matching the other dismissable surfaces on the page.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(IMPORT_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied or missing (insecure origin, older
      // browser). Select the prompt instead so Cmd-C still works.
      setError(
        "Couldn't reach the clipboard. Select the prompt text and copy it manually."
      );
    }
  }

  async function readFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setText(await file.text());
      setFileName(file.name);
      setError(null);
      textareaRef.current?.focus();
    } catch {
      setError("That file couldn't be read.");
    }
  }

  function submit() {
    const result: ImportResult = parseImportedJson(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (onImport(result.state, result.missing)) onClose();
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="modal modal--import">
        <h2 id="import-modal-title">Import equity data</h2>

        <ol className="import-steps">
          <li>
            <p>
              Copy this prompt and paste it into ChatGPT, Claude, or any other
              assistant, and attach your equity data. In Carta, get that from
              your stakeholder detail page:{" "}
              <strong>
                Download &gt; Export stakeholder ownership report
              </strong>
              .
            </p>
            <pre className="import-prompt">{IMPORT_PROMPT}</pre>
            <button type="button" className="btn-add" onClick={copyPrompt}>
              {copied ? "Copied" : "Copy prompt"}
            </button>
          </li>

          <li>
            <p>Paste the JSON it gives you here.</p>
            <textarea
              ref={textareaRef}
              className="import-textarea"
              value={text}
              spellCheck={false}
              aria-label="JSON to import"
              placeholder={'{\n  "version": 1,\n  "inputs": { ... }\n}'}
              onChange={(e) => {
                setText(e.target.value);
                setFileName(null);
                setError(null);
              }}
            />
            <div className="import-file">
              <span>
                You can also{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => fileRef.current?.click()}
                >
                  import a .json file
                </button>
              </span>
              {fileName && <span className="import-file__name">{fileName}</span>}
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                aria-hidden="true"
                tabIndex={-1}
                onChange={readFile}
              />
            </div>
          </li>

          <li>
            <p>Import it. This replaces everything currently on the page.</p>
            {error && (
              <p className="import-error" role="alert">
                {error}
              </p>
            )}
            <div className="import-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={!text.trim()}
                onClick={submit}
              >
                Import
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
