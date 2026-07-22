"use client";

import { useEffect, useRef, useState } from "react";
import { AnnualCompensation } from "@/components/annual-compensation";
import { GrantEditor } from "@/components/grant-editor";
import { PortfolioTable } from "@/components/portfolio-table";
import {
  CADENCE_UNIT_MONTHS,
  defaultOptions,
  type Grant,
  hydrateGrant,
  isValueMethod,
  makeGrant,
  type Options,
  todayISO,
} from "@/lib/grants";
import { annualEquityByYear, buildCombinedSchedule } from "@/lib/schedule";
import {
  formatPercent,
  formatShares,
  formatValue,
  groupDigits,
  stripDigits,
} from "@/lib/format";
import { HypotheticalEquity } from "@/components/hypothetical-equity";
import { DisclaimerText } from "@/components/disclaimer-text";
import { FieldHelp } from "@/components/field-help";
import { PanelHeader } from "@/components/panel-header";
import {
  HYPOTHETICAL_MULTIPLIERS,
  hypotheticalEquityValues,
  hypotheticalMatrixByYear,
} from "@/lib/hypothetical";

// Default multiplier for the editable custom (rightmost) column.
const DEFAULT_CUSTOM_MULTIPLIER = "50";

type FormState = {
  options: Options;
  grants: Grant[];
  // Editable cash compensation per calendar year (keyed by year); missing
  // years default to DEFAULT_CASH.
  cashByYear: Record<string, string>;
  // Editable dilution percentage per hypothetical column (keyed by multiplier);
  // missing columns default to DEFAULT_DILUTION.
  dilutionByMultiplier: Record<string, string>;
  // Multiplier for the editable custom (rightmost) hypothetical column.
  customMultiplier: string;
};

const defaultState: FormState = {
  options: defaultOptions,
  grants: [makeGrant("ES-1")],
  cashByYear: {},
  dilutionByMultiplier: {},
  customMultiplier: DEFAULT_CUSTOM_MULTIPLIER,
};

// The whole form state is mirrored into this query-string param so a URL fully
// captures the inputs (shareable, survives reload).
const QS_KEY = "s";

function decodeState(search: string): FormState | null {
  try {
    const raw = new URLSearchParams(search).get(QS_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return null;
    const grants = Array.isArray(obj.grants)
      ? obj.grants.map((g: Partial<Grant>) => hydrateGrant(g))
      : [];
    if (grants.length === 0) return null;
    return {
      options: {
        name: String(obj.options?.name ?? defaultOptions.name),
        preferredPricePerShare: String(
          obj.options?.preferredPricePerShare ??
            defaultOptions.preferredPricePerShare
        ),
        fullyDilutedShares: String(
          obj.options?.fullyDilutedShares ??
            defaultOptions.fullyDilutedShares
        ),
        valueMethod: isValueMethod(obj.options?.valueMethod)
          ? obj.options.valueMethod
          : defaultOptions.valueMethod,
      },
      grants,
      cashByYear:
        obj.cashByYear && typeof obj.cashByYear === "object"
          ? obj.cashByYear
          : {},
      dilutionByMultiplier:
        obj.dilutionByMultiplier &&
        typeof obj.dilutionByMultiplier === "object"
          ? obj.dilutionByMultiplier
          : {},
      customMultiplier: String(
        obj.customMultiplier ?? DEFAULT_CUSTOM_MULTIPLIER
      ),
    };
  } catch {
    return null;
  }
}

export function EquityForm() {
  const [state, setState] = useState<FormState>(defaultState);

  // Which panels are collapsed, keyed by a stable panel id. Empty = all open.
  // Purely a view preference, so it stays out of the URL-mirrored form state.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (id: string) =>
    setCollapsed((c) => ({ ...c, [id]: !c[id] }));

  // Drag-to-reorder for the grant cards. `dragIndex` is the grant being dragged,
  // `overIndex` the card currently under the cursor (for a drop-target outline).
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function moveGrant(from: number, to: number) {
    if (from === to) return;
    userEdited.current = true;
    setState((s) => {
      const grants = [...s.grants];
      const [moved] = grants.splice(from, 1);
      grants.splice(to, 0, moved);
      return { ...s, grants };
    });
  }

  function clearDrag() {
    setDragIndex(null);
    setOverIndex(null);
  }

  // On mount, hydrate from the URL if present; otherwise fall back to defaults
  // with today's dates. Runs after mount to avoid a server/client hydration
  // mismatch (SSR has no URL / no "today").
  useEffect(() => {
    const fromUrl = decodeState(window.location.search);
    if (fromUrl) {
      setState(fromUrl);
      return;
    }
    const today = todayISO();
    setState((s) => ({
      ...s,
      grants: s.grants.map((g) => ({
        ...g,
        vestingStartDate: g.vestingStartDate || today,
        milestoneDate: g.milestoneDate || today,
      })),
    }));
  }, []);

  // Mirror the full state into the URL, but only once the user has actually
  // changed something. This keeps a clean, param-free URL on first load (and
  // preserves an incoming shared URL untouched until it's edited).
  const userEdited = useRef(false);
  useEffect(() => {
    if (!userEdited.current) return;
    const params = new URLSearchParams();
    params.set(QS_KEY, JSON.stringify(state));
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString()}`
    );
  }, [state]);

  function updateOptions<K extends keyof Options>(field: K, value: Options[K]) {
    userEdited.current = true;
    setState((s) => ({ ...s, options: { ...s.options, [field]: value } }));
  }

  // Company post-money valuation is derived (preferred price x fully diluted
  // shares), but editable: typing a valuation back-solves the preferred price
  // per share so the two stay consistent. Needs a nonzero share count to divide.
  function updateValuation(rawDigits: string) {
    userEdited.current = true;
    setState((s) => {
      const shares = Number(s.options.fullyDilutedShares);
      if (!shares) return s;
      const pps = Number(rawDigits) / shares;
      return {
        ...s,
        options: { ...s.options, preferredPricePerShare: String(pps) },
      };
    });
  }

  function updateGrant(index: number, field: keyof Grant, value: string) {
    userEdited.current = true;
    setState((s) => ({
      ...s,
      grants: s.grants.map((g, i) =>
        i === index ? { ...g, [field]: value } : g
      ),
    }));
  }

  function addGrant() {
    userEdited.current = true;
    setState((s) => ({
      ...s,
      grants: [...s.grants, makeGrant(`ES-${s.grants.length + 1}`, todayISO())],
    }));
  }

  function removeGrant(index: number) {
    userEdited.current = true;
    setState((s) => ({
      ...s,
      grants: s.grants.filter((_, i) => i !== index),
    }));
  }

  function updateCash(year: number, value: string) {
    userEdited.current = true;
    setState((s) => ({
      ...s,
      cashByYear: { ...s.cashByYear, [year]: value },
    }));
  }

  function updateDilution(key: string, value: string) {
    userEdited.current = true;
    setState((s) => ({
      ...s,
      dilutionByMultiplier: {
        ...s.dilutionByMultiplier,
        [key]: value,
      },
    }));
  }

  function updateCustomMultiplier(value: string) {
    userEdited.current = true;
    setState((s) => ({ ...s, customMultiplier: value }));
  }

  const {
    options,
    grants,
    cashByYear,
    dilutionByMultiplier,
    customMultiplier,
  } = state;

  const schedule = buildCombinedSchedule({
    preferredPricePerShare: Number(options.preferredPricePerShare),
    grants: grants.map((g) => ({
      id: g.id,
      name: g.name,
      grantType: g.grantType,
      totalShares: Number(g.totalShares),
      strikePrice: Number(g.strikePrice),
      startDate: g.vestingStartDate,
      cliffMonths: Number(g.vestingCliffMonths),
      cliffPercent: Number(g.vestingCliffPercent),
      durationMonths: Number(g.vestingDurationYears) * 12,
      cadenceMonths:
        Number(g.vestingCadenceValue) * CADENCE_UNIT_MONTHS[g.vestingCadenceUnit],
      vestingDate: g.milestoneDate,
    })),
    valueMethod: options.valueMethod,
  });

  const annual = annualEquityByYear(schedule);

  // Company valuation implied by the preferred price: preferred price per share
  // times the fully diluted share count. Derived, not an independent input.
  const companyValuation =
    (Number(options.preferredPricePerShare) || 0) *
    (Number(options.fullyDilutedShares) || 0);

  // Combined ownership across every grant, shown at the foot of the grants list
  // once there's more than one grant to add up.
  const totalGrantShares = grants.reduce(
    (sum, g) => sum + (Number(g.totalShares) || 0),
    0
  );
  const fdSharesTotal = Number(options.fullyDilutedShares) || 0;
  const totalGrantFdFraction =
    fdSharesTotal > 0 ? totalGrantShares / fdSharesTotal : 0;

  // Combined value of every grant's full share count at the current valuation
  // (the 1x multiplier), priced by the selected value method — same math as the
  // hypothetical "Current" column.
  const totalGrantCurrentValue = hypotheticalEquityValues(
    grants.map((g) => ({
      totalShares: Number(g.totalShares) || 0,
      strikePrice: Number(g.strikePrice) || 0,
    })),
    Number(options.preferredPricePerShare) || 0,
    [1],
    options.valueMethod
  )[0].value;

  // Vested equity value per year at a range of share-price multipliers, plus a
  // final user-editable custom column.
  const multipliers = [
    ...HYPOTHETICAL_MULTIPLIERS,
    Number(customMultiplier) || 0,
  ];
  const hypothetical = hypotheticalMatrixByYear(
    schedule,
    Object.fromEntries(grants.map((g) => [g.id, Number(g.strikePrice)])),
    Number(options.preferredPricePerShare) || 0,
    multipliers,
    options.valueMethod
  );

  return (
    <div className="grant-form">
      <section
        className={`panel grants-panel${
          collapsed.grants ? " panel--collapsed" : ""
        }`}
        onClick={collapsed.grants ? () => toggle("grants") : undefined}
      >
        <PanelHeader
          title="Stock option grants"
          collapsed={!!collapsed.grants}
          onToggle={() => toggle("grants")}
          action={
            <button type="button" className="btn-add" onClick={addGrant}>
              + Add grant
            </button>
          }
        />

        {!collapsed.grants && (
          <>
            {grants.map((grant, i) => (
              <GrantEditor
                key={grant.id}
                grant={grant}
                index={i}
                preferredPricePerShare={options.preferredPricePerShare}
                fullyDilutedShares={options.fullyDilutedShares}
                onChange={(field, value) => updateGrant(i, field, value)}
                onRemove={() => removeGrant(i)}
                canRemove={grants.length > 1}
                canReorder={grants.length > 1}
                isDragging={dragIndex === i}
                isDragOver={overIndex === i && dragIndex !== i}
                onDragStart={() => setDragIndex(i)}
                onDragOverCard={() => {
                  if (dragIndex !== null && dragIndex !== i) setOverIndex(i);
                }}
                onDropCard={() => {
                  if (dragIndex !== null) moveGrant(dragIndex, i);
                  clearDrag();
                }}
                onDragEnd={clearDrag}
              />
            ))}

            <div className="grants-total">
              <div className="grants-total-field">
                <span className="grants-total-label">
                  Total share count for all grants
                </span>
                <span className="grants-total-value">
                  {formatShares(totalGrantShares)}
                </span>
              </div>
              <div className="grants-total-field">
                <span className="grants-total-label">
                  Total fully diluted %
                </span>
                <span className="grants-total-value">
                  {formatPercent(totalGrantFdFraction)}
                </span>
              </div>
              <div className="grants-total-field">
                <span className="grants-total-label">
                  Total value (at current valuation)
                </span>
                <span className="grants-total-value">
                  {formatValue(totalGrantCurrentValue)}
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      <section
        className={`panel${collapsed.settings ? " panel--collapsed" : ""}`}
        onClick={collapsed.settings ? () => toggle("settings") : undefined}
      >
        <PanelHeader
          title="Settings"
          collapsed={!!collapsed.settings}
          onToggle={() => toggle("settings")}
        />
        {!collapsed.settings && (
        <div className="field-grid settings-grid">
          <p>
            <label htmlFor="preferredPricePerShare">
              Preferred price per share
            </label>
            <span className="money-input">
              <span className="money-sign">$</span>
              <input
                id="preferredPricePerShare"
                type="number"
                min="0"
                step="0.0001"
                value={options.preferredPricePerShare}
                onChange={(e) =>
                  updateOptions("preferredPricePerShare", e.target.value)
                }
              />
            </span>
          </p>
          <p>
            <label htmlFor="fullyDilutedShares">
              Fully diluted share count
            </label>
            <input
              id="fullyDilutedShares"
              type="text"
              inputMode="numeric"
              value={groupDigits(options.fullyDilutedShares)}
              onChange={(e) =>
                updateOptions("fullyDilutedShares", stripDigits(e.target.value))
              }
            />
          </p>
          <p>
            <label htmlFor="companyValuation">
              Company post-money valuation
            </label>
            <span className="money-input">
              <span className="money-sign">$</span>
              <input
                id="companyValuation"
                type="text"
                inputMode="numeric"
                value={groupDigits(String(Math.round(companyValuation)))}
                onChange={(e) => updateValuation(stripDigits(e.target.value))}
              />
            </span>
          </p>
          <p>
            <span className="field-label-row">
              <label htmlFor="valueMethod">Value calculation method</label>
              <FieldHelp
                label="About the value calculation method"
                text="The typical way to calculate the dollar value of a share is to subtract the strike price from the preferred price. Alternatively, you can just use the preferred price, but this doesn't account for the cost of exercise the option."
              />
            </span>
            <select
              id="valueMethod"
              value={options.valueMethod}
              onChange={(e) =>
                updateOptions(
                  "valueMethod",
                  isValueMethod(e.target.value)
                    ? e.target.value
                    : defaultOptions.valueMethod
                )
              }
            >
              <option value="net-strike">Preferred PPS − strike price</option>
              <option value="preferred-only">Preferred PPS only</option>
            </select>
          </p>
          <p>
            <label htmlFor="optionsName">Grantee name</label>
            <input
              id="optionsName"
              type="text"
              value={options.name}
              onChange={(e) => updateOptions("name", e.target.value)}
            />
          </p>
        </div>
        )}
      </section>

      <section
        className={`panel${collapsed.annual ? " panel--collapsed" : ""}`}
        onClick={collapsed.annual ? () => toggle("annual") : undefined}
      >
        <PanelHeader
          title="Annual compensation"
          collapsed={!!collapsed.annual}
          onToggle={() => toggle("annual")}
        />
        {!collapsed.annual && (
          <AnnualCompensation
            annual={annual}
            cashByYear={cashByYear}
            onCashChange={updateCash}
          />
        )}
      </section>

      <section
        className={`panel${collapsed.hypothetical ? " panel--collapsed" : ""}`}
        onClick={collapsed.hypothetical ? () => toggle("hypothetical") : undefined}
      >
        <PanelHeader
          title="Equity value at future company valuations"
          collapsed={!!collapsed.hypothetical}
          onToggle={() => toggle("hypothetical")}
        />
        {!collapsed.hypothetical && (
          <HypotheticalEquity
            matrix={hypothetical}
            baseValuation={companyValuation}
            dilutionByMultiplier={dilutionByMultiplier}
            onDilutionChange={updateDilution}
            customMultiplier={customMultiplier}
            onCustomMultiplierChange={updateCustomMultiplier}
          />
        )}
      </section>

      <section
        className={`panel${collapsed.vesting ? " panel--collapsed" : ""}`}
        onClick={collapsed.vesting ? () => toggle("vesting") : undefined}
      >
        <PortfolioTable
          schedule={schedule}
          collapsed={!!collapsed.vesting}
          onToggle={() => toggle("vesting")}
        />
      </section>

      <section
        className={`panel${collapsed.disclaimer ? " panel--collapsed" : ""}`}
        onClick={collapsed.disclaimer ? () => toggle("disclaimer") : undefined}
      >
        <PanelHeader
          title="Disclaimer"
          collapsed={!!collapsed.disclaimer}
          onToggle={() => toggle("disclaimer")}
        />
        {!collapsed.disclaimer && (
          <div className="disclaimer-text">
            <DisclaimerText />
          </div>
        )}
      </section>
    </div>
  );
}
