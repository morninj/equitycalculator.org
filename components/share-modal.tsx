"use client";

import { useEffect, useRef, useState } from "react";
import { confidentialNotice } from "@/lib/confidential";

// The share dialog: a link that carries the whole calculation in its query
// string. Nothing is uploaded — the figures travel inside the URL itself — so
// the dialog says so plainly and repeats the report's confidentiality notice
// before the user hands the link to anyone.
export function ShareModal({
  url,
  onClose,
}: {
  url: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Preselect the link so a keyboard user can copy it immediately, and so the
  // clipboard fallback below has something already highlighted.
  useEffect(() => {
    inputRef.current?.select();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      inputRef.current?.select();
      setError("Couldn't reach the clipboard. The link is selected — copy it.");
    }
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="modal modal--share">
        <h2 id="share-modal-title">Share a link</h2>
        <p>Your grant information is embedded in this link.</p>
        <input
          ref={inputRef}
          className="share-url"
          type="text"
          readOnly
          value={url}
          aria-label="Shareable link"
          onFocus={(e) => e.target.select()}
        />
        <p className="share-confidential">{confidentialNotice("link")}</p>
        {error && (
          <p className="import-error" role="alert">
            {error}
          </p>
        )}
        <div className="import-actions">
          <button type="button" className="btn-primary" onClick={copy}>
            {copied ? "Copied" : "Copy link"}
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
