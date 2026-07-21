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
  makeGrant,
  type Options,
  todayISO,
} from "@/lib/grants";
import { annualEquityByYear, buildCombinedSchedule } from "@/lib/schedule";

type FormState = {
  options: Options;
  grants: Grant[];
  // Editable cash compensation per calendar year (keyed by year); missing
  // years default to DEFAULT_CASH.
  cashByYear: Record<string, string>;
};

const defaultState: FormState = {
  options: defaultOptions,
  grants: [makeGrant("ES-1")],
  cashByYear: {},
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
      },
      grants,
      cashByYear:
        obj.cashByYear && typeof obj.cashByYear === "object"
          ? obj.cashByYear
          : {},
    };
  } catch {
    return null;
  }
}

export function EquityForm() {
  const [state, setState] = useState<FormState>(defaultState);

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

  // Mirror the full state into the URL on every change. Skip the first render
  // so we don't clobber an incoming shared URL before it's read above.
  const firstWrite = useRef(true);
  useEffect(() => {
    if (firstWrite.current) {
      firstWrite.current = false;
      return;
    }
    const params = new URLSearchParams();
    params.set(QS_KEY, JSON.stringify(state));
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString()}`
    );
  }, [state]);

  function updateOptions(field: keyof Options, value: string) {
    setState((s) => ({ ...s, options: { ...s.options, [field]: value } }));
  }

  function updateGrant(index: number, field: keyof Grant, value: string) {
    setState((s) => ({
      ...s,
      grants: s.grants.map((g, i) =>
        i === index ? { ...g, [field]: value } : g
      ),
    }));
  }

  function addGrant() {
    setState((s) => ({
      ...s,
      grants: [...s.grants, makeGrant(`ES-${s.grants.length + 1}`, todayISO())],
    }));
  }

  function removeGrant(index: number) {
    setState((s) => ({
      ...s,
      grants: s.grants.filter((_, i) => i !== index),
    }));
  }

  function updateCash(year: number, value: string) {
    setState((s) => ({
      ...s,
      cashByYear: { ...s.cashByYear, [year]: value },
    }));
  }

  const { options, grants, cashByYear } = state;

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
  });

  const annual = annualEquityByYear(schedule);

  return (
    <div className="grant-form">
      <section className="panel">
        <div className="panel-head">
          <h2>Grants</h2>
          <button type="button" className="btn-add" onClick={addGrant}>
            + Add grant
          </button>
        </div>

        {grants.map((grant, i) => (
          <GrantEditor
            key={grant.id}
            grant={grant}
            index={i}
            preferredPricePerShare={options.preferredPricePerShare}
            onChange={(field, value) => updateGrant(i, field, value)}
            onRemove={() => removeGrant(i)}
            canRemove={grants.length > 1}
          />
        ))}
      </section>

      <section className="panel">
        <h2>Vesting schedule</h2>
        <PortfolioTable schedule={schedule} />
      </section>

      <section className="panel">
        <h2>Annual compensation</h2>
        <AnnualCompensation
          annual={annual}
          cashByYear={cashByYear}
          onCashChange={updateCash}
        />
      </section>

      <section className="panel">
        <h2>Settings</h2>
        <div className="field-solo">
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
            <label htmlFor="optionsName">Grantee name</label>
            <input
              id="optionsName"
              type="text"
              value={options.name}
              onChange={(e) => updateOptions("name", e.target.value)}
            />
          </p>
        </div>
      </section>
    </div>
  );
}
