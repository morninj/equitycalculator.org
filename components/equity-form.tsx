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
  isValueMethod,
  makeGrant,
  type Options,
  todayISO,
} from "@/lib/grants";
import {
  decodeStateQuery,
  defaultFormState,
  encodeStateQuery,
  EXPORT_FORMAT_VERSION,
  type FormState,
  type SettingKey,
} from "@/lib/form-state";
import { ImportModal } from "@/components/import-modal";
import { ShareModal } from "@/components/share-modal";
import {
  annualEquityByYear,
  buildCombinedSchedule,
  portfolioVested,
  vestedByGrant,
} from "@/lib/schedule";
import {
  formatPct1,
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

export function EquityForm() {
  const [state, setState] = useState<FormState>(defaultFormState);

  // Which panels are collapsed, keyed by a stable panel id. Empty = all open.
  // Purely a view preference, so it stays out of the shareable form state.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (id: string) =>
    setCollapsed((c) => ({ ...c, [id]: !c[id] }));

  // Drag-to-reorder for the grant cards. `dragIndex` is the grant being dragged,
  // `overIndex` the card currently under the cursor (for a drop-target outline).
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  // The import dialog, and the confirmation banner shown at the top of the page
  // after it succeeds. Import failures are reported inside the dialog, next to
  // the JSON that caused them.
  const [importOpen, setImportOpen] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // The share link, built on demand from the current state. Held in state (not
  // computed during render) because it needs window.location, which doesn't
  // exist during the server render.
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  function openShare() {
    const { origin, pathname } = window.location;
    setShareUrl(`${origin}${pathname}?${encodeStateQuery(state)}`);
  }

  // Settings an import didn't supply, so they're showing this app's own
  // placeholder rather than the user's real figures. Every valuation on the
  // page hangs off these, so they're marked until the user touches them.
  const [unsetSettings, setUnsetSettings] = useState<Set<string>>(new Set());
  const needsAttention = (field: string) => unsetSettings.has(field);
  function clearAttention(field: string) {
    setUnsetSettings((s) => {
      if (!s.has(field)) return s;
      const next = new Set(s);
      next.delete(field);
      return next;
    });
  }

  // Today, in two forms: the long date stamped onto the printable report, and
  // the ISO date the vesting-progress figure is measured against. Both are set
  // after mount to keep "today" out of SSR (the server's date would disagree
  // with the client's and trip a hydration mismatch).
  const [reportDate, setReportDate] = useState("");
  const [mountedToday, setMountedToday] = useState("");
  useEffect(() => {
    setReportDate(
      new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    );
    setMountedToday(todayISO());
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

  // Set once the user changes anything on the page. The localStorage autosave
  // and the stale-link cleanup below both hold off until it flips, so a plain
  // page load never writes anywhere.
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
    const fromUrl = decodeStateQuery(window.location.search);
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

  // Nothing is written to the address bar as you type — the figures only leave
  // this page when you ask for a link in Tools. An incoming shared link is left
  // intact until the first edit, at which point it no longer describes what's on
  // screen; dropping it then stops someone copying the address bar and sending
  // the numbers they were given rather than the ones they're looking at.
  useEffect(() => {
    if (!userEdited.current || !window.location.search) return;
    window.history.replaceState(null, "", window.location.pathname);
  }, [state]);

  function updateOptions<K extends keyof Options>(field: K, value: Options[K]) {
    userEdited.current = true;
    clearAttention(field);
    setState((s) => ({ ...s, options: { ...s.options, [field]: value } }));
  }

  // Company post-money valuation is derived (preferred price x fully diluted
  // shares), but editable: typing a valuation back-solves the preferred price
  // per share so the two stay consistent. Needs a nonzero share count to divide.
  function updateValuation(rawDigits: string) {
    userEdited.current = true;
    // Typing a valuation answers the price question, since the price is solved
    // from it. The share count it divides by keeps its own mark.
    clearAttention("preferredPricePerShare");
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
  // The `inputs` block is what "Import data from JSON" reads back.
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
      version: EXPORT_FORMAT_VERSION,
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

  // Apply state the import dialog has already parsed. Returns false when the
  // user backs out at the confirmation, which tells the dialog to stay open.
  function applyImport(imported: FormState, missing: SettingKey[]): boolean {
    // Importing discards whatever is on the page, so confirm once the user has
    // something of their own to lose. An untouched page has nothing at stake.
    if (
      userEdited.current &&
      !window.confirm(
        "Importing replaces everything currently in the calculator. Continue?"
      )
    ) {
      return false;
    }

    userEdited.current = true;
    setState(imported);
    // Only the two independent settings are marked. The valuation is computed
    // from them, so correcting either fixes it — marking it too would just be
    // the same warning a third time.
    setUnsetSettings(new Set(missing));
    const n = imported.grants.length;
    setImportMessage(
      `Imported ${n} grant${n === 1 ? "" : "s"}.` +
        (missing.length > 0
          ? " Your data didn't include the marked settings below. The calculator is using placeholders until you fill them in."
          : "")
    );
    // The success banner sits above the first panel and the imported figures
    // start at the top of the page, but the Tools button that started this is
    // near the bottom — so send the user back up to both.
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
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

  // Portfolio-wide vesting progress for the grants footer. Uses `reportDate`'s
  // sibling `todayISO()` only after mount for the same reason: "today" during
  // the server render would disagree with the client's.
  const vestedPerGrant = vestedByGrant(schedule, mountedToday);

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
  const vested = portfolioVested(vestedPerGrant, totalGrantShares);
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
      <section className="panel panel--intro">
        <p className="app-intro">
          This tool helps you model stock option grants. You can{" "}
          <button
            type="button"
            className="link-btn"
            onClick={() => setImportOpen(true)}
          >
            import
          </button>{" "}
          grant data from platforms like Carta. All data stays in your browser;
          nothing is transmitted. It&rsquo;s{" "}
          <a
            className="link-btn"
            href="https://github.com/morninj/equitycalculator.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            open source
          </a>
          .
        </p>
      </section>

      {/* A successful import scrolls here, so the confirmation leads the page
          rather than sitting in Tools where the button was. Failures stay down
          in Tools instead — retrying means using that same button again. */}
      {importMessage && (
        <div className="import-banner" role="status" aria-live="polite">
          <span>{importMessage}</span>
          <button
            type="button"
            className="import-banner__dismiss"
            aria-label="Dismiss import confirmation"
            onClick={() => setImportMessage(null)}
          >
            ×
          </button>
        </div>
      )}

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
            <div className="grants-actions">
              {/* Whose grants these are. It labels the whole set rather than any
                  one grant, so it rides in the panel header instead of taking a
                  field row of its own above the cards. */}
              <label className="grantee-field" htmlFor="optionsName">
                <span>Grantee</span>
                <input
                  id="optionsName"
                  type="text"
                  value={options.name}
                  placeholder="name"
                  onChange={(e) => updateOptions("name", e.target.value)}
                />
              </label>
              <button type="button" className="btn-add" onClick={addGrant}>
                + Add grant
              </button>
            </div>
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
              <div className="grants-total-field">
                <span className="grants-total-label">Amount vested</span>
                <span className="grants-total-value">
                  {/* "Today" only exists after mount, and 0.0% before it would
                      be a wrong number rather than a missing one. */}
                  {mountedToday
                    ? `${formatShares(vested.shares)} (${formatPct1(vested.fraction)})`
                    : "—"}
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
          <p className={needsAttention("preferredPricePerShare") ? "field-unset" : undefined}>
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
          <p className={needsAttention("fullyDilutedShares") ? "field-unset" : undefined}>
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
                text="The typical way to calculate the dollar value of a share is to subtract the strike price from the preferred price. Alternatively, you can just use the preferred price, but this doesn't account for the cost of exercising the option."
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
              <option value="net-strike">
                Preferred PPS minus strike price
              </option>
              <option value="preferred-only">Preferred PPS only</option>
            </select>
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
              <button
                type="button"
                className="btn-add"
                onClick={() => setImportOpen(true)}
              >
                Import data
              </button>
              <button type="button" className="btn-add" onClick={exportJson}>
                Export data as JSON
              </button>
              <button type="button" className="btn-add" onClick={exportExcel}>
                Export data as Excel
              </button>
              <button type="button" className="btn-add" onClick={exportPdf}>
                Export report as PDF
              </button>
              <button type="button" className="btn-add" onClick={openShare}>
                Share a link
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

    {importOpen && (
      <ImportModal
        onImport={applyImport}
        onClose={() => setImportOpen(false)}
      />
    )}

    {shareUrl && (
      <ShareModal url={shareUrl} onClose={() => setShareUrl(null)} />
    )}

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
      vested={vestedPerGrant}
      generatedDate={reportDate}
    />
    </>
  );
}
