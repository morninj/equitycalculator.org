"use client";

import { useEffect, useRef, useState } from "react";
import {
  AnnualCompensation,
  DEFAULT_CASH,
} from "@/components/annual-compensation";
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
  dilutionPercents,
  HYPOTHETICAL_MULTIPLIERS,
  hypotheticalEquityValues,
  hypotheticalMatrixByYear,
  retainedFraction,
} from "@/lib/hypothetical";
import { buildExportSheets } from "@/lib/export";
import {
  clearSavedSettings,
  loadSavedSettings,
  writeSavedSettings,
} from "@/lib/saved-settings";
import { sheetsToXlsx } from "@/lib/xlsx";
import { ReportDocument } from "@/components/report-document";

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

  // Generation date stamped onto the printable PDF report. Set after mount to
  // keep it out of SSR (avoids a server/client "today" hydration mismatch).
  const [reportDate, setReportDate] = useState("");
  useEffect(() => {
    setReportDate(
      new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    );
  }, []);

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

  // Set once the user changes anything on the page. Both the URL mirror and the
  // localStorage autosave hold off until it flips, so a plain page load never
  // writes anywhere.
  const userEdited = useRef(false);

  // Opt-in persistence of the company settings to localStorage (off unless the
  // user ticks the box in Tools). A stored record is itself the opt-in signal,
  // so a first-time visitor gets the default: nothing saved, box unticked.
  const [saveSettings, setSaveSettings] = useState(false);

  // On mount, hydrate from the URL if present; otherwise fall back to defaults
  // with today's dates, layering in any saved settings. Runs after mount to
  // avoid a server/client hydration mismatch (SSR has no URL / no "today" /
  // no localStorage).
  useEffect(() => {
    const saved = loadSavedSettings();
    if (saved) setSaveSettings(true);
    // A shared URL encodes the sender's settings deliberately, so it wins over
    // whatever this browser has saved.
    const fromUrl = decodeState(window.location.search);
    if (fromUrl) {
      setState(fromUrl);
      return;
    }
    const today = todayISO();
    setState((s) => ({
      ...s,
      options: saved ? { ...s.options, ...saved } : s.options,
      grants: s.grants.map((g) => ({
        ...g,
        vestingStartDate: g.vestingStartDate || today,
        milestoneDate: g.milestoneDate || today,
      })),
    }));
  }, []);

  // Autosave: while the option is on, write the persisted fields on every edit.
  // Gated on `userEdited` for the same reason the URL mirror is — otherwise
  // merely opening someone else's shared link would overwrite the settings this
  // browser has saved.
  const {
    preferredPricePerShare: savedPps,
    fullyDilutedShares: savedFds,
    valueMethod: savedValueMethod,
  } = state.options;
  useEffect(() => {
    if (!saveSettings || !userEdited.current) return;
    writeSavedSettings({
      preferredPricePerShare: savedPps,
      fullyDilutedShares: savedFds,
      valueMethod: savedValueMethod,
    });
  }, [saveSettings, savedPps, savedFds, savedValueMethod]);

  // Ticking the box saves what's on screen right away (the autosave effect only
  // covers later edits); unticking erases what's stored, since leaving the
  // record behind would silently resurrect it on the next visit.
  function toggleSaveSettings(enabled: boolean) {
    setSaveSettings(enabled);
    if (enabled) {
      writeSavedSettings({
        preferredPricePerShare: savedPps,
        fullyDilutedShares: savedFds,
        valueMethod: savedValueMethod,
      });
    } else {
      clearSavedSettings();
    }
  }

  // Mirror the full state into the URL, but only once the user has actually
  // changed something. This keeps a clean, param-free URL on first load (and
  // preserves an incoming shared URL untouched until it's edited).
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

  // Trigger a browser download of in-memory content (text or binary) as a file.
  function download(filename: string, mime: string, content: BlobPart) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    // Revoke on the next tick so the download has latched onto the blob first
    // (revoking synchronously can race download initiation in some browsers).
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // Cash per year with the on-page default filled in, keyed by year — shared by
  // the JSON and Excel exports.
  function resolvedCashByYear(): Record<string, number> {
    return Object.fromEntries(
      annual.map((row) => [
        row.year,
        Number(cashByYear[row.year] ?? DEFAULT_CASH) || 0,
      ])
    );
  }

  // Download everything as a JSON file: the raw inputs (same shape mirrored into
  // the URL, so it can be pasted back into `?s=`) plus all the derived tables —
  // annual compensation, future-value matrix, and the full vesting schedule.
  function exportJson() {
    const cash = resolvedCashByYear();
    // Apply the per-column dilution haircut so the exported future values match
    // the on-page table and the PDF report (the raw settings live in `inputs`).
    const dilPercents = dilutionPercents(
      hypothetical.multipliers,
      dilutionByMultiplier
    );
    const retained = dilPercents.map(retainedFraction);
    const data = {
      inputs: state,
      calculated: {
        companyValuation,
        grantTotals: {
          totalShares: totalGrantShares,
          fullyDilutedFraction: totalGrantFdFraction,
          currentValue: totalGrantCurrentValue,
        },
        annualCompensation: annual.map((row) => ({
          year: row.year,
          vestedShares: row.shares,
          vestedEquityValue: row.equity,
          cash: cash[row.year] ?? 0,
          total: row.equity + (cash[row.year] ?? 0),
        })),
        futureValue: {
          multipliers: hypothetical.multipliers,
          dilutionPercents: dilPercents,
          years: hypothetical.years.map((row) => ({
            year: row.year,
            values: row.values.map((v, i) => v * retained[i]),
          })),
          totals: hypothetical.totals.map((v, i) => v * retained[i]),
        },
        vestingSchedule: schedule,
      },
    };
    download(
      "equity-calculator-data.json",
      "application/json",
      JSON.stringify(data, null, 2)
    );
  }

  // Download an Excel workbook whose tabs mirror the on-page sections (Settings,
  // Grants, Annual compensation, Future value, Vesting schedule).
  function exportExcel() {
    const sheets = buildExportSheets({
      options,
      grants,
      companyValuation,
      grantTotals: {
        totalShares: totalGrantShares,
        fdFraction: totalGrantFdFraction,
        currentValue: totalGrantCurrentValue,
      },
      annual,
      cashByYear: resolvedCashByYear(),
      hypothetical,
      dilutionByMultiplier,
      schedule,
    });
    download(
      "equity-calculator-data.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      sheetsToXlsx(sheets)
    );
  }

  // Open the browser's print dialog over the print-only report (see
  // ReportDocument + the @media print styles). "Save as PDF" there produces the
  // formatted, paginated PDF.
  function exportPdf() {
    window.print();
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
    <>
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
          title="Potential equity value at future company valuations"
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
        className={`panel${collapsed.tools ? " panel--collapsed" : ""}`}
        onClick={collapsed.tools ? () => toggle("tools") : undefined}
      >
        <PanelHeader
          title="Tools"
          collapsed={!!collapsed.tools}
          onToggle={() => toggle("tools")}
        />
        {!collapsed.tools && (
          <>
            <div className="tools-list">
              <button type="button" className="btn-add" onClick={exportJson}>
                Export all data as JSON
              </button>
              <button type="button" className="btn-add" onClick={exportExcel}>
                Export all data as Excel
              </button>
              <button type="button" className="btn-add" onClick={exportPdf}>
                Export report as PDF
              </button>
            </div>
            <div className="tools-option">
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={saveSettings}
                  onChange={(e) => toggleSaveSettings(e.target.checked)}
                />
                <span>Remember settings in this browser</span>
              </label>
              <FieldHelp
                label="About remembering settings"
                text="Saves the preferred price per share, fully diluted share count, company post-money valuation, and value calculation method to this browser's local storage, and restores them next visit. Changes are saved as you make them. Nothing leaves your device; unticking the box erases what's stored."
              />
            </div>
          </>
        )}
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

    {/* Print-only report; a sibling of (not nested in) .grant-form so the print
        stylesheet can hide the form and still show the report. */}
    <ReportDocument
      options={options}
      grants={grants}
      companyValuation={companyValuation}
      totalGrantShares={totalGrantShares}
      totalGrantFdFraction={totalGrantFdFraction}
      totalGrantCurrentValue={totalGrantCurrentValue}
      annual={annual}
      cashByYear={cashByYear}
      hypothetical={hypothetical}
      dilutionByMultiplier={dilutionByMultiplier}
      generatedDate={reportDate}
    />
    </>
  );
}
