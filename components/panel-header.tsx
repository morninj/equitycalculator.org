"use client";

import type { ReactNode } from "react";

// A panel heading whose caret + title toggle the panel open/closed. An optional
// `action` (e.g. "Add grant") sits at the right and is hidden while collapsed,
// since it would act on content the user can't see. The header row has a fixed
// min-height (see `.panel-head`) so removing the action doesn't shrink the row
// and shift the title — headers stay perfectly stationary on toggle.
export function PanelHeader({
  title,
  collapsed,
  onToggle,
  action,
}: {
  title: string;
  collapsed: boolean;
  onToggle: () => void;
  action?: ReactNode;
}) {
  return (
    <div className={`panel-head${collapsed ? " panel-head--collapsed" : ""}`}>
      <button
        type="button"
        className="panel-toggle"
        aria-expanded={!collapsed}
        onClick={(e) => {
          // The collapsed panel is clickable as a whole; stop this from also
          // bubbling to that section handler (which would toggle a second time).
          e.stopPropagation();
          onToggle();
        }}
      >
        <span className="panel-caret" aria-hidden="true">
          {collapsed ? "▸" : "▾"}
        </span>
        <h2>{title}</h2>
      </button>
      {!collapsed && action}
    </div>
  );
}
