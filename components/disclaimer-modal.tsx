"use client";

import { useState } from "react";
import { DisclaimerText } from "@/components/disclaimer-text";

export function DisclaimerModal() {
  // Shown on every page load; dismisses for the current view only.
  const [open, setOpen] = useState(true);

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal">
        <DisclaimerText />
        <button
          type="button"
          className="btn-primary"
          onClick={() => setOpen(false)}
        >
          I understand and agree
        </button>
      </div>
    </div>
  );
}
