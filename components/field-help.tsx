"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";

// A small "?" affordance next to a field label. On hover or keyboard focus it
// shows a short explanatory tooltip, portaled to <body> and fixed-positioned so
// it escapes the settings grid's `overflow: hidden` clipping.
export function FieldHelp({ label, text }: { label: string; text: string }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState<{ left: number; top: number } | null>(null);

  function show() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setTip({ left: r.left + r.width / 2, top: r.top });
  }

  function hide() {
    setTip(null);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="field-help"
        aria-label={label}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        ?
      </button>
      {tip &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            role="tooltip"
            className="field-help-tip"
            style={{ left: tip.left, top: tip.top }}
          >
            {text}
          </span>,
          document.body
        )}
    </>
  );
}
