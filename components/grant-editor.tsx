"use client";

import { formatValue, groupDigits, stripDigits } from "@/lib/format";
import { type CadenceUnit, type Grant, type GrantType } from "@/lib/grants";

type Props = {
  grant: Grant;
  index: number;
  preferredPricePerShare: string;
  onChange: (field: keyof Grant, value: string) => void;
  onRemove: () => void;
  canRemove: boolean;
};

export function GrantEditor({
  grant,
  index,
  preferredPricePerShare,
  onChange,
  onRemove,
  canRemove,
}: Props) {
  // Unique field id per grant so labels and inputs don't collide across grants.
  const fid = (field: string) => `${field}-${index}`;

  // Total value of the whole grant: shares × (preferred PPS − strike).
  const totalShareValue =
    Number(grant.totalShares) *
    (Number(preferredPricePerShare) - Number(grant.strikePrice));

  // With no cliff (0 or empty months), the "percent vested at cliff" field has
  // no meaning, so it's disabled and shows "N/A" instead of a number.
  const cliffDisabled = Number(grant.vestingCliffMonths) <= 0;

  return (
    <section className="grant card">
      {canRemove && (
        <div className="grant-actions">
          <button type="button" className="btn-remove" onClick={onRemove}>
            Remove
          </button>
        </div>
      )}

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
          className={
            grant.grantType === "milestone" ? "field-total-wide" : undefined
          }
        >
          <label className="label-wrap">
            Total share value (at current valuation)
          </label>
          <span className="field-value">{formatValue(totalShareValue)}</span>
        </p>
      </div>
    </section>
  );
}
