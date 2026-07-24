// The prompt we hand the user to paste into an LLM alongside their cap-table
// export (a Carta stakeholder ownership report, a Pulley/Shareworks export, a
// grant PDF). The model's job is to return JSON this app can import.
//
// It's built around EXAMPLE_IMPORT, a real object that the test suite feeds
// through parseFormState — so the example the model copies is guaranteed to be
// something the importer actually accepts. Change the schema and that test
// fails here first.

import { EXPORT_FORMAT_VERSION } from "@/lib/form-state";

// A complete, realistic file: one standard four-year grant with a one-year
// cliff, one milestone grant. Ids are omitted because the importer assigns its
// own (they're ephemeral React keys), and showing them would invite the model
// to invent them.
export const EXAMPLE_IMPORT = {
  version: EXPORT_FORMAT_VERSION,
  inputs: {
    options: {
      name: "Alex Rivera",
      // Deliberately not the app's own defaults (5.00 / 10000000): a model that
      // copies the example instead of reading the source should produce numbers
      // that look wrong, not numbers that look plausible.
      preferredPricePerShare: "8.75",
      fullyDilutedShares: "14250000",
      valueMethod: "net-strike",
    },
    grants: [
      {
        name: "ES-1",
        totalShares: "50000",
        strikePrice: "1.00",
        grantType: "time-based",
        vestingStartDate: "2024-03-01",
        vestingCliffMonths: "12",
        vestingCliffPercent: "25",
        vestingDurationYears: "4",
        vestingCadenceValue: "1",
        vestingCadenceUnit: "months",
      },
      {
        name: "ES-2",
        totalShares: "10000",
        strikePrice: "2.50",
        grantType: "milestone",
        milestoneDate: "2026-01-15",
      },
    ],
    cashByYear: {},
    dilutionByMultiplier: {},
    customMultiplier: "50",
  },
};

const EXAMPLE_JSON = JSON.stringify(EXAMPLE_IMPORT, null, 2);

export const IMPORT_PROMPT = `You are converting an equity compensation export into JSON for equitycalculator.org, a stock option calculator.

I will give you my equity data — most likely a Carta stakeholder ownership report (Stakeholder detail page > Download > Export stakeholder ownership report), but it could also be a Pulley or Shareworks export, a grant notice PDF, or a plain table I typed out.

Read it and reply with ONE JSON code block in exactly the shape below, then a short "Left out:" list. Nothing else.

## Hard rules

1. EVERY value is a string, including numbers. Write "50000", not 50000.
2. Numbers contain digits and at most one decimal point. No commas, currency symbols, percent signs, or spaces. "1234567.89", never "$1,234,567.89".
3. Dates are YYYY-MM-DD. Convert anything else ("3/1/24", "March 1, 2024") to that form.
4. Percentages are the bare number: 25 means 25%, so write "25".
5. NEVER invent a value, and never fill a gap with a typical or industry-standard figure. If my data doesn't contain something, leave that field out of the JSON entirely and list it under "Left out:". A missing field is fine — the calculator flags its own placeholder so I know to supply the real number. A confidently wrong price or share count is not: it silently produces valuations that look right and aren't.
6. Keep every grant separate. One object per certificate or grant, even when several share a vesting schedule. Skip grants that are fully cancelled, forfeited, or repurchased.

## Fields

Include a field only when my data actually contains it. Omit the rest.

options.name — the stakeholder / grantee name.

options.preferredPricePerShare — price per share from the company's most recent preferred round. This is NOT the 409A fair market value, NOT the strike price, and NOT the current share price of some comparable company. A cap-table export usually does NOT contain it, in which case omit the field. Do not estimate one from the strike price or the valuation.

options.fullyDilutedShares — the company's total fully diluted share count (all outstanding shares plus the unissued option pool). This is a company-wide number, never the stakeholder's own share count, and a per-stakeholder export usually does NOT contain it. Omit it rather than deriving one from an ownership percentage.

options.companyValuation — the company's post-money valuation in dollars, e.g. "1479198194". Include this ONLY if my data states it. These three figures are linked (valuation = price per share x fully diluted shares), so any two determine the third: if my data gives a valuation and a share count but no preferred price, send those two and the calculator works out the price. Never run that arithmetic backwards to invent a figure I didn't give you.

options.valueMethod — how a share's value is computed. "net-strike" subtracts the strike price from the preferred price (correct for stock options). "preferred-only" ignores the strike price (correct for RSUs, restricted stock, or plain shares). Set this from the security type in my data; omit it if the security type isn't stated.

grants[] — one object per grant. Every grant needs name and totalShares, both read from my data; if a row has neither, it isn't a grant and you should skip it.

  name — the certificate label, e.g. "ES-1", "CS-14", "RSU-3". If the row has no label, describe it from the data in the row, e.g. "2024 NSO grant".

  totalShares — the total number of shares GRANTED. Not the vested count, not the outstanding or exercisable count, not the remaining unvested count.

  strikePrice — exercise price per share. "0" for RSUs, RSAs, or shares that genuinely have no strike price. Omit it if the grant should have one and my data doesn't show it.

  grantType — "time-based" for anything that vests gradually over a schedule. "milestone" for a grant that vests all at once on a single event or date. Omit if my data doesn't say how the grant vests.

  For grantType "time-based", also set, from whatever my data states:
    vestingStartDate — the vesting commencement date. This is often EARLIER than the grant/issue date (a grant issued in June can have a vesting start of the previous January). If only an issue date exists, use it and say so under "Left out:".
    vestingCliffMonths — months before the first shares vest. "12" for a stated one-year cliff, "0" if my data states there is no cliff. Omit if the cliff isn't stated — do not assume the usual one year.
    vestingCliffPercent — percent of the whole grant that vests at the cliff. Derive it from the stated schedule: one year of a stated four-year schedule is "25". Omit if either the cliff or the duration is missing.
    vestingDurationYears — total length of the schedule in years, e.g. "4". Convert months: 48 months is "4", 36 is "3".
    vestingCadenceValue and vestingCadenceUnit — how often shares vest after the cliff. Monthly is "1" + "months"; quarterly is "1" + "quarters" (or "3" + "months"); annually is "1" + "years". Unit must be exactly "months", "quarters", or "years". Omit both if the cadence isn't stated.

  For grantType "milestone", instead set:
    milestoneDate — the date the whole grant vests.

cashByYear — my cash salary per calendar year, as {"2025": "150000"}. A cap-table export won't contain this. Use {} and I'll fill it in myself.

dilutionByMultiplier — expected percent dilution at each valuation column, as {"10": "15"}. Use {} unless I gave you dilution figures.

customMultiplier — the rightmost custom valuation column, as a multiple of today's valuation. Omit unless I asked for a specific one.

## Mapping notes for a Carta stakeholder ownership report

- Columns named Quantity, Shares, or Number of shares map to totalShares. If a row shows both granted and outstanding quantities, take the granted one.
- Exercise price or Strike price maps to strikePrice.
- Vesting schedule is often a single string such as "4 years, 1 year cliff, monthly" or "48 months / 25% at 12 months / monthly". Decompose it into the vesting fields above. If the column holds only a schedule NAME, like "Standard 4-year" or "Founder schedule", that names a schedule you cannot see — omit the vesting fields and list the name under "Left out:" so I can enter the terms myself.
- Security type tells you valueMethod: options (ISO, NSO, EMI) use "net-strike"; RSUs, RSAs, common or preferred shares use "preferred-only".
- Ignore columns about exercised, transferred, or repurchased amounts. This calculator models the grant, not the exercise history.

## Output shape

This example shows every field in position. It is a shape reference, NOT a set of fallback values — none of its numbers should appear in your answer unless they appear in my data.

\`\`\`json
${EXAMPLE_JSON}
\`\`\`

Note how the second grant carries no vesting fields: they don't apply, so they're absent rather than filled in. Do the same with anything my data doesn't cover.

After the code block, list under "Left out:" every field you omitted and why, plus anything you converted or substituted — especially a vesting start date taken from an issue date. One line each. If you left nothing out, write "Left out: nothing".

My equity data is attached, or pasted below:
`;
