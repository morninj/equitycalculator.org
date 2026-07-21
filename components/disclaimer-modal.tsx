"use client";

import { useState } from "react";

export function DisclaimerModal() {
  // Shown on every page load; dismisses for the current view only.
  const [open, setOpen] = useState(true);

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal">
        <p>
          These figures are illustrative only. They show a hypothetical value
          for the equity portion of your compensation. They are not a guarantee
          of value, a promise of liquidity, or a representation that you will
          realize any particular return.
        </p>
        <p>
          Stock options are speculative. Their eventual value, if any, depends
          on factors outside your company&apos;s control, including future
          financings, market conditions, and company performance. Your equity
          may end up worth more than shown here, less, or nothing at all.
        </p>
        <p>
          Do not rely on these figures to predict outcomes or as a substitute
          for your own assessment of the risks of equity compensation.
        </p>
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
