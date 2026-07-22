"use client";

import { useRef, useState } from "react";
import { groupDigits, stripDigits } from "@/lib/format";
import { type CadenceUnit, type Grant, type GrantType } from "@/lib/grants";

type Props = {
  grant: Grant;
  index: number;
  preferredPricePerShare: string;
  fullyDilutedShares: string;
  onChange: (field: keyof Grant, value: string) => void;
  onRemove: () => void;
  canRemove: boolean;
  // Drag-to-reorder (only wired up when there's more than one grant).
  canReorder: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  onDragStart: () => void;
  onDragOverCard: () => void;
  onDropCard: () => void;
  onDragEnd: () => void;
};

export function GrantEditor({
  grant,
  index,
  preferredPricePerShare,
  fullyDilutedShares,
  onChange,
  onRemove,
  canRemove,
  canReorder,
  isDragging,
  isDragOver,
  onDragStart,
  onDragOverCard,
  onDropCard,
  onDragEnd,
}: Props) {
  // The card element, used as the drag image so the whole card (not just the
  // small handle) follows the cursor.
  const sectionRef = useRef<HTMLElement>(null);
  // Unique field id per grant so labels and inputs don't collide across grants.
  const fid = (field: string) => `${field}-${index}`;

  const shares = Number(grant.totalShares) || 0;

  // Per-share gain at the current preferred price. Total share value and share
  // count are inverses of each other through this factor, so either can drive
  // the other (see the editable share-value field below).
  const perShareValue =
    Number(preferredPricePerShare) - Number(grant.strikePrice);
  const totalShareValue = shares * perShareValue;

  // This grant's slice of the company: its shares over the fully diluted total.
  const fdShares = Number(fullyDilutedShares) || 0;
  const fdFraction = fdShares > 0 ? shares / fdShares : 0;

  // Both totals are editable and write *back* to the share count. While a field
  // is focused we hold the raw keystrokes in a draft so decimals like "0." type
  // cleanly; on blur we drop the draft and re-derive from the canonical shares.
  const [valueDraft, setValueDraft] = useState<string | null>(null);
  const [percentDraft, setPercentDraft] = useState<string | null>(null);

  // Whether this grant's fields are hidden. Local to the card so each grant
  // collapses independently; the header (caret + name + Remove) stays visible.
  const [collapsed, setCollapsed] = useState(false);

  // Can't invert a non-positive per-share gain or a zero fully diluted count.
  const valueEditable = perShareValue > 0;
  const percentEditable = fdShares > 0;

  function setSharesFromValue(input: string) {
    // Whole dollars only (the readout rounds to dollars anyway), so we can strip
    // to digits and keep the comma grouping live as the user types.
    const digits = stripDigits(input);
    setValueDraft(digits);
    if (!valueEditable) return;
    // Cleared field → clear the share count (rather than writing a literal "0").
    if (digits === "") {
      onChange("totalShares", "");
      return;
    }
    const value = Number(digits);
    // A pasted 300-digit number parses to Infinity; don't write "Infinity" into
    // the share count (it would leak as "∞"/NaN through the totals and charts).
    if (!Number.isFinite(value)) return;
    onChange(
      "totalShares",
      String(Math.max(0, Math.round(value / perShareValue)))
    );
  }

  function setSharesFromPercent(raw: string) {
    setPercentDraft(raw);
    if (!percentEditable) return;
    if (raw.trim() === "") {
      onChange("totalShares", "");
      return;
    }
    const percent = Number(raw);
    if (!Number.isFinite(percent)) return;
    onChange(
      "totalShares",
      String(Math.max(0, Math.round((percent / 100) * fdShares)))
    );
  }

  // Trim a derived percent to at most 4 decimals so tiny stakes stay readable
  // without a long float tail ("0.5", not "0.5000000001"). With no fully diluted
  // count to divide by, the field is blank rather than a misleading "0".
  const percentField = !percentEditable
    ? ""
    : percentDraft ?? valueOrEmpty(shares, Number((fdFraction * 100).toFixed(4)));
  // Share value shows comma-grouped whole dollars. While typing we group the raw
  // digit draft; the derived readout uses toLocaleString so an underwater grant
  // (strike > preferred) keeps its minus sign ("-5,000", not "5,000").
  const shareValueField =
    valueDraft !== null
      ? groupDigits(valueDraft)
      : shares > 0
        ? Math.round(totalShareValue).toLocaleString("en-US")
        : "";

  // With no cliff (0 or empty months), the "percent vested at cliff" field has
  // no meaning, so it's disabled and shows "N/A" instead of a number.
  const cliffDisabled = Number(grant.vestingCliffMonths) <= 0;

  return (
    <section
      ref={sectionRef}
      className={`grant card${isDragging ? " grant--dragging" : ""}${
        isDragOver ? " grant--drag-over" : ""
      }`}
      onDragOver={
        canReorder
          ? (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              onDragOverCard();
            }
          : undefined
      }
      onDrop={
        canReorder
          ? (e) => {
              e.preventDefault();
              onDropCard();
            }
          : undefined
      }
      onDragEnd={canReorder ? onDragEnd : undefined}
    >
      {/* A lone grant needs no header — nothing to reorder, remove, or collapse
         against, so its fields show directly. */}
      {canReorder && (
      <div className="grant-head">
        <div className="grant-head-left">
          {canReorder && (
            <span
              className="grant-drag"
              draggable
              role="button"
              aria-label="Drag to reorder grant"
              title="Drag to reorder"
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(index));
                if (sectionRef.current) {
                  e.dataTransfer.setDragImage(sectionRef.current, 0, 0);
                }
                onDragStart();
              }}
            >
              ⠿
            </span>
          )}
          <button
            type="button"
            className="grant-toggle"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((v) => !v)}
          >
            <span className="panel-caret" aria-hidden="true">
              {collapsed ? "▸" : "▾"}
            </span>
            <span className="grant-title">
              {grant.name || `Grant ${index + 1}`}
            </span>
          </button>
        </div>
        {canRemove && (
          <button type="button" className="btn-remove" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
      )}

      {(!canReorder || !collapsed) && (
      <div className="field-grid">
        <p>
          <label htmlFor={fid("name")}>Grant name</label>
          <input
            id={fid("name")}
            type="text"
            value={grant.name}
            onChange={(e) => onChange("name", e.target.value)}
          />
        </p>

        <p>
          <label htmlFor={fid("totalShares")}>Total number of shares</label>
          <input
            id={fid("totalShares")}
            type="text"
            inputMode="numeric"
            value={groupDigits(grant.totalShares)}
            onChange={(e) => onChange("totalShares", stripDigits(e.target.value))}
          />
        </p>

        <p>
          <label htmlFor={fid("strikePrice")}>Strike price</label>
          <span className="money-input">
            <span className="money-sign">$</span>
            <input
              id={fid("strikePrice")}
              type="number"
              min="0"
              step="0.0001"
              value={grant.strikePrice}
              onChange={(e) => onChange("strikePrice", e.target.value)}
            />
          </span>
        </p>

        <p>
          <label htmlFor={fid("grantType")}>Grant type</label>
          <select
            id={fid("grantType")}
            value={grant.grantType}
            onChange={(e) => onChange("grantType", e.target.value as GrantType)}
          >
            <option value="time-based">Time-based</option>
            <option value="milestone">Milestone</option>
          </select>
        </p>

        {grant.grantType === "milestone" ? (
          <p>
            <label htmlFor={fid("milestoneDate")}>Vesting date</label>
            <input
              id={fid("milestoneDate")}
              type="date"
              value={grant.milestoneDate}
              onChange={(e) => onChange("milestoneDate", e.target.value)}
            />
          </p>
        ) : (
          <>
            <p>
              <label htmlFor={fid("vestingStartDate")}>Vesting start date</label>
              <input
                id={fid("vestingStartDate")}
                type="date"
                value={grant.vestingStartDate}
                onChange={(e) => onChange("vestingStartDate", e.target.value)}
              />
            </p>

            <p>
              <label htmlFor={fid("vestingCliffMonths")}>
                Vesting cliff (months)
              </label>
              <input
                id={fid("vestingCliffMonths")}
                className="num-sm"
                type="number"
                min="0"
                step="1"
                value={grant.vestingCliffMonths}
                onChange={(e) => onChange("vestingCliffMonths", e.target.value)}
                onBlur={(e) => {
                  if (e.target.value.trim() === "") {
                    onChange("vestingCliffMonths", "0");
                  }
                }}
              />
            </p>

            <p>
              <label htmlFor={fid("vestingCliffPercent")}>
                Percent vested at cliff (%)
              </label>
              <input
                id={fid("vestingCliffPercent")}
                className="num-sm"
                type={cliffDisabled ? "text" : "number"}
                min="0"
                max="100"
                step="1"
                value={cliffDisabled ? "N/A" : grant.vestingCliffPercent}
                disabled={cliffDisabled}
                onChange={(e) => onChange("vestingCliffPercent", e.target.value)}
              />
            </p>

            <p>
              <label htmlFor={fid("vestingDurationYears")}>
                Vesting duration (years)
              </label>
              <input
                id={fid("vestingDurationYears")}
                className="num-sm"
                type="number"
                min="0"
                step="1"
                value={grant.vestingDurationYears}
                onChange={(e) =>
                  onChange("vestingDurationYears", e.target.value)
                }
              />
            </p>

            <p className="field-cadence">
              <label htmlFor={fid("vestingCadenceValue")}>Vesting cadence</label>
              <span>Every </span>
              <input
                id={fid("vestingCadenceValue")}
                className="num-xs"
                type="number"
                min="1"
                step="1"
                value={grant.vestingCadenceValue}
                onChange={(e) => onChange("vestingCadenceValue", e.target.value)}
              />{" "}
              <select
                aria-label="Vesting cadence unit"
                value={grant.vestingCadenceUnit}
                onChange={(e) =>
                  onChange("vestingCadenceUnit", e.target.value as CadenceUnit)
                }
              >
                <option value="months">Months</option>
                <option value="quarters">Quarters</option>
                <option value="years">Years</option>
              </select>
            </p>
          </>
        )}

        <p
          className={`field-total${
            grant.grantType === "milestone" ? " field-total-wide" : ""
          }`}
        >
          <span className="field-total-item">
            <label htmlFor={fid("shareValue")}>Value</label>
            <span className="money-input">
              <span className="money-sign">$</span>
              <input
                id={fid("shareValue")}
                type="text"
                inputMode="numeric"
                disabled={!valueEditable}
                value={shareValueField}
                onChange={(e) => setSharesFromValue(e.target.value)}
                onBlur={() => setValueDraft(null)}
              />
            </span>
          </span>

          <span className="field-total-item">
            <label htmlFor={fid("fdPercent")}>FD %</label>
            <span className="percent-input">
              <input
                id={fid("fdPercent")}
                type="text"
                inputMode="decimal"
                disabled={!percentEditable}
                value={percentField}
                onChange={(e) => setSharesFromPercent(e.target.value)}
                onBlur={() => setPercentDraft(null)}
              />
              <span className="percent-sign">%</span>
            </span>
          </span>
        </p>
      </div>
      )}
    </section>
  );
}

// A derived readout shows blank rather than "0" when the grant has no shares, so
// an empty grant doesn't look like a deliberate zero value.
function valueOrEmpty(shares: number, derived: number): string {
  return shares > 0 ? String(derived) : "";
}
