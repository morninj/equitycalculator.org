"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "eqcalc-agreed-v1";

// Mandatory click-through disclaimer. Shown before any numbers, including for
// shared-link recipients. Acceptance is remembered in localStorage so repeat
// users aren't re-nagged. Client-side only — no consent is recorded (no PII).
export function AgreementGate() {
  const [agreed, setAgreed] = useState(true); // assume agreed until we check (avoid flash)

  useEffect(() => {
    setAgreed(window.localStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  if (agreed) return null;

  function accept() {
    window.localStorage.setItem(STORAGE_KEY, "1");
    setAgreed(true);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gate-title"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(26,31,54,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--sp-lg)",
        zIndex: 50,
      }}
    >
      <div className="card" style={{ maxWidth: 560, width: "100%" }}>
        <h2 id="gate-title" style={{ fontSize: 20, marginBottom: "var(--sp-sm)" }}>
          Before you start
        </h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 0 }}>
          The equity value figures this tool shows are provided for illustrative purposes
          only and reflect a hypothetical valuation of the equity component based on the
          Company&apos;s current preferred price per share. This valuation is not a
          guarantee of future value, a promise of liquidity, or a representation that any
          particular return will be achieved. Stock options are inherently speculative —
          their ultimate value (if any) depends on a range of factors outside the
          Company&apos;s control, including future financing events, market conditions, and
          Company performance. The equity component of your compensation may ultimately be
          worth more or less than the values illustrated here, or may be worth nothing. You
          should not rely on these figures as a prediction of outcomes or as a substitute
          for your own independent assessment of the risks associated with equity
          compensation.
        </p>
        <button className="btn" onClick={accept} style={{ marginTop: "var(--sp-md)", width: "100%" }}>
          I understand and agree
        </button>
      </div>
    </div>
  );
}
