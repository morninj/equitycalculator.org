"use client";

import { useEffect, useState } from "react";
import { DisclaimerText } from "@/components/disclaimer-text";

export function DisclaimerModal() {
  // Shown on every page load; dismisses for the current view only.
  const [open, setOpen] = useState(true);

  // Enter dismisses the modal, same as clicking the button.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Enter") {
        e.preventDefault();
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal modal--disclaimer">
        <DisclaimerText />
        <button
          type="button"
          className="btn-primary"
          autoFocus
          onClick={() => setOpen(false)}
        >
          I understand and agree
        </button>
      </div>
    </div>
  );
}
