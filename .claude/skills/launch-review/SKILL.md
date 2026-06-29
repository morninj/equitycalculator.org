---
name: launch-review
description: |
  Comprehensive launch-readiness review for shipping this project as a SaaS business.
  A go/no-go gate that audits everything required to launch publicly — not just code.
  Six parallel tracks: (A) codebase & production readiness, (B) docs & support,
  (C) legal & compliance, (D) business operations & monetization, (E) marketing &
  go-to-market, (F) competitive landscape. Cross-references the CEO launch plan and
  product roadmap so it never re-flags shipped work, then produces one prioritized
  punch list and a single GO / GO-WITH-RISKS / NO-GO verdict.
  Use when asked to "launch review", "are we ready to launch", "launch readiness",
  "what's left before we launch", "review everything before we go live", or
  "can we ship this as a business".
allowed-tools:
  - Bash
  - Read
  - Edit
  - Write
  - Grep
  - Glob
  - Agent
  - WebSearch
  - WebFetch
  - AskUserQuestion
---

# /launch-review: Comprehensive SaaS Launch-Readiness Review

This is the broadest review in the toolbox. `/review` checks a diff, `/qa` checks
flows, `/skeptical-user-review` checks one buyer's adoption decision, `/cso` checks
security. **`/launch-review` checks whether the whole thing is ready to be a public
business** — product, docs, legal, money, marketing, and how it stacks up against
the competitors a buyer will compare it to.

The output is a single launch-readiness report ending in **one verdict** —
`GO` / `GO-WITH-RISKS` / `NO-GO` — backed by a prioritized punch list where every
item names a file (or page/claim), a severity, and a concrete fix.

It does **not** make code changes. It produces the punch list; shipping the fixes is
a separate pass (`/ship` each item, or feed blockers into `src/lib/product-roadmap.ts`).

---

## Core principles

1. **Verify against the working tree, never assume.** Every finding cites evidence —
   a file:line, a page, a quoted claim, a command output, or a cited source URL. The
   CEO launch plan models this (`F1–F18` verified facts); match that bar.
2. **Don't re-flag shipped or knowingly-deferred work.** Read the roadmap and the CEO
   plan first. If something is `status: "done"` or explicitly cut for launch, it is
   NOT a finding — at most a one-line confirmation. Re-reporting fixed work destroys
   the report's signal.
3. **Truthful claims are non-negotiable.** This product makes legal, security, and
   storage promises to customers. Any claim the code can't back is a BLOCKER, full
   stop — the project has a recurring history of this (false "Vercel Blob / AES-256"
   storage copy, "Unlimited" vs. a flat send cap, "legal holds" that didn't exist).
   Treat every superlative and every security/compliance/retention sentence as a
   claim to be proven against code.
4. **Launch ≠ feature-complete.** The bar is "safe, honest, and viable to put in front
   of paying strangers," not "has every feature." Separate true launch blockers from
   fast-follow. The CEO plan's launch frame governs scope — read it and respect its
   cut line.
5. **Be fair.** Call out what is genuinely launch-ready. A review that finds only
   problems is not credible and gets ignored.

---

## Step 0 — Load context (do this yourself, before dispatching anything)

Read enough to know what the product claims, what's already shipped, and what's been
deliberately cut. This prevents the single biggest failure mode: re-flagging done work.

**Product & positioning:**
- `src/app/page.tsx` (landing / value prop), `src/lib/pricing-data.ts` (tiers + features)
- `src/app/faq/page.tsx`, `src/app/docs/*/page.tsx` (all docs pages)
- `DESIGN.md` (design system — the bar for visual/brand readiness)

**Truth-of-record for claims:**
- `src/lib/security-facts.ts` + `src/app/security/page.tsx` (security claims SSOT)
- `src/app/privacy/page.tsx`, `src/app/terms/page.tsx` (legal pages)

**What's shipped / what's cut (READ THESE — they define non-findings):**
- `src/lib/product-roadmap.ts` (in-app roadmap; `status` field is authoritative)
- The active CEO launch plan:
  ```bash
  ls -t ~/.gstack/projects/morninj-freshnda/ceo-plans/*.md | head -3
  ```
  Read the most recent launch/readiness plan in full — its **LAUNCH GATE**,
  **FAST-FOLLOW**, and **Explicitly NOT needed for launch** sections are the scope
  contract. Honor them.
- Recent ships for tone of what "done" looks like:
  ```bash
  git log --oneline -25
  cat VERSION
  ```

Build a short **"already handled" ledger** (shipped + deliberately-cut items with IDs).
Pass it into every track so subagents suppress known-resolved findings.

If the launch frame is genuinely unclear (no launch plan exists, or no definition of
"launch" — beta? public? paid?), ask the user **one** `AskUserQuestion` to pin it down
before proceeding. Otherwise assume the CEO plan's frame and state that assumption.

---

## Step 1 — Dispatch six review tracks in parallel

Spawn one subagent per track with the `Agent` tool (run them concurrently — send the
calls in a single message). Give each subagent: the product one-liner, the
"already handled" ledger, and its track checklist below. Require each to return
**structured findings** in this shape so synthesis is mechanical:

```
[SEVERITY] <title>
  Track:    A–F
  Evidence: file:line | page | "quoted claim" | command output | source URL
  Why:      one sentence on launch impact (who is harmed / what breaks / who notices)
  Fix:      one concrete change (often a simplification or a copy edit, not a feature)
  Roadmap:  suggested priority — dealbreaker | serious | friction | missing | nice-to-have
```

**Severity scale (launch-oriented):**
- `BLOCKER` — cannot launch publicly. Legal exposure, false claim, data loss,
  security hole, money handled wrong, or a core flow that fails for a stranger.
- `HIGH` — launch is risky/embarrassing without it; fix in the launch window.
- `MEDIUM` — real gap, schedule as fast-follow; doesn't block the gate.
- `LOW` — polish; note and move on.

Use `Explore` subagents for code/docs-mapping tracks (A, B) and `general-purpose`
for tracks needing web research + judgment (C, D, E, F). Scale breadth to the ask —
"quick launch check" → lighter passes; "thorough / be comprehensive" → deeper passes
and an adversarial second look at every BLOCKER before it lands in the report.

### Track A — Codebase & production readiness
Read the real implementation of every revenue- and trust-critical path. Looking for
what breaks when a stranger (not the dogfood user) hits it.
- **Auth & tenancy:** every API route checks auth AND org ownership (not auth alone);
  no IDOR via token/ID guessing; reusable-link flows gate at the API, not just UI.
- **Billing correctness:** Stripe checkout, webhooks (idempotency/dedup, retry safety,
  no billing-state drift on partial failure), plan-tier enforcement matches
  `pricing-data.ts`, downgrade/upgrade/proration, failed-payment handling, what a user
  can do at/over their limit mid-flow.
- **Data integrity:** the executed artifact (signed PDF) is immutable and matches what
  was signed; audit trail is complete; no silent truncation (CSV/export caps must fail
  loudly); migrations are idempotent (per CLAUDE.md).
- **Failure modes:** email delivery fails, webhook never arrives, session expires
  mid-flow, blob/storage token missing, duplicate submit, cron misses its window.
- **Security hygiene:** input validation/sanitization, rate limiting on public
  endpoints, secrets not leaked to client, no PII in logs, dependency vulns
  (`npm audit`), `.context/maintenance.md` findings.
- **Observability & ops:** error reporting wired, healthchecks, deploy + rollback path,
  required prod env vars documented (e.g. `BLOB_READ_WRITE_TOKEN` gates a privacy claim).
- **Test coverage** on the money/sign/auth paths; CI is green.
Don't duplicate a fresh `/cso` or `/qa` if one ran this week — cite it and focus on gaps.

### Track B — Docs & support readiness
- Every docs page (getting-started, sending, signing, reusable-links, teams, billing)
  is accurate to current behavior — no stale steps, no described-but-unbuilt features.
- A new user can self-onboard from zero (empty states, first-run guidance) without a
  human.
- Support path exists and is honest: a real contact/help route, response expectation,
  status/incident story. `replyTo` on transactional email so replies reach a human.
- Internal consistency: docs ⇄ FAQ ⇄ pricing ⇄ legal say the same thing (retention,
  expiry, tiers, limits). Flag every contradiction with both locations quoted.
- Cross-check copy rules from CLAUDE.md/memory: no collective pronouns ("we/our/us"),
  lowercase a.m./p.m., `{" "}` spacing after `</strong>`.

### Track C — Legal & compliance
Not legal advice — a gap audit a founder takes to counsel.
- **Truthful claims (highest priority):** every security, storage, encryption,
  retention, certification, and "legally binding" statement is backed by code/reality.
  Cross-check `security-facts.ts`, `/security`, `/privacy`, `/terms`, `/faq`, docs.
  Any unbacked claim = BLOCKER.
- **Contracts in place:** Terms of Service, Privacy Policy, acceptable-use, subprocessor
  list, DPA availability (B2B buyers' legal will ask), cookie/consent posture.
- **E-signature defensibility (domain-critical):** ESIGN/UETA consent captured at the
  moment of signing and recorded as an event (not just stated on a static page);
  intent-to-sign, attribution, tamper-evidence, audit certificate; jurisdiction caveats
  on "legally binding."
- **Privacy regime:** GDPR/CCPA posture, lawful basis, data-subject rights (access,
  deletion — and whether the deletion path actually exists vs. "email us"), retention
  schedule that matches the product, breach-notification stance.
- **IP / corporate:** trademark/name clearance, third-party template licensing (e.g.
  Bonterms attribution/terms), OSS license compliance, business entity + terms
  governing-law clause.

### Track D — Business operations & monetization
- **Pricing & packaging:** tiers are coherent, the free→paid boundary is defensible,
  what's gated actually gates, no tier promises something the product can't do.
- **Billing operations:** dunning/failed-payment recovery, refund policy + path,
  cancellation/offboarding (data export on the way out), proration, invoicing/receipts,
  tax (Stripe Tax / VAT) posture.
- **Unit economics & metrics:** is there instrumentation to know activation, conversion,
  churn, MRR? You can't run a business you can't measure — flag if there's no analytics.
- **Trust & procurement:** can a buyer's security/legal team self-serve a trust packet
  (security page, subprocessors, DPA) without a sales call? This is a B2B adoption gate.
- **Operational readiness:** who gets paged, what's the SLA story, status page,
  incident comms, abuse/fraud controls (send caps, verification on public link flows).

### Track E — Marketing & go-to-market
- **Positioning & messaging:** is the value prop specific and true, or vague
  superlatives ("best/fastest/easiest") the product can't substantiate? Quote and fix.
- **Landing-page conversion:** clear ICP, problem→solution, differentiated hook, single
  primary CTA, objection handling, social proof (and whether claimed proof is real).
- **Trust signals above the fold** for a skeptical B2B buyer: security, legal posture,
  who's behind it.
- **Acquisition fundamentals:** SEO basics (title/meta/OG tags, sitemap, robots,
  structured data), shareable OG image, analytics + attribution wired, a real launch
  channel plan (not just "post on Twitter").
- **Lifecycle:** onboarding email, activation nudges, transactional email quality and
  deliverability (SPF/DKIM/DMARC, corporate-spam survival), waitlist/early-access if
  pre-public.

### Track F — Competitive landscape (web research)
Use `WebSearch` + `WebFetch`. Compare against the comps a real buyer evaluates —
for this product: **DocuSign, PandaDoc, Dropbox Sign, Ironclad, and Common Paper**
(the closest positioning comp). For each, capture and contrast:
- Table-stakes features this product lacks (what every comp has → "immature" signal).
- Pricing model + price points (where does this land; is the free tier competitive?).
- Trust/compliance presentation (SOC 2, DPA, security page) — what buyers expect to see.
- Legal-page and e-signature-certificate conventions (what a defensible cert looks like).
- Onboarding & activation patterns worth copying.
Return: a short comparison table + a ranked list of the gaps that most affect a
buyer's "why not just use X?" objection. **Cite every source URL** and date-stamp the
research (prices/features drift). Flag anything you couldn't verify as unconfirmed.

---

## Step 2 — Synthesize the launch-readiness report

Merge all six tracks. De-duplicate (the same root cause often surfaces in 2–3 tracks —
that convergence is a strength signal; note it). Drop anything already in the
"already handled" ledger. For thorough runs, adversarially re-check every BLOCKER
against the code before it lands — a false BLOCKER in a launch report is expensive.

Write the report in this structure:

---

# Launch-Readiness Review — <project> (<date>, <VERSION>)

**Verdict:** `GO` / `GO-WITH-RISKS` / `NO-GO`
**Launch frame:** <the definition used — e.g. "2-week design-partner beta, then public">
**One-line bottom line:** <what you'd tell the founder in one sentence>

**Scorecard:**

| Track | Readiness | Blockers | Top risk |
|-------|-----------|----------|----------|
| A. Codebase & production | 🟢/🟡/🔴 | n | … |
| B. Docs & support | 🟢/🟡/🔴 | n | … |
| C. Legal & compliance | 🟢/🟡/🔴 | n | … |
| D. Business & monetization | 🟢/🟡/🔴 | n | … |
| E. Marketing & GTM | 🟢/🟡/🔴 | n | … |
| F. Competitive position | 🟢/🟡/🔴 | n | … |

## 🚫 Launch Blockers
Numbered. Each: severity, evidence (file:line / page / quoted claim / source), why it
blocks, concrete fix. These are the gate — the verdict is NO-GO until they're closed.

## ⚠️ High-Priority (fix in the launch window)
## 🔧 Fast-Follow (launch without; schedule after)
## 💡 Competitive & Strategic Notes
What comps do that matters; where to differentiate vs. where to reach parity.
## ✅ Launch-Ready
Genuinely done and credible — be specific and fair.

## Prioritized Punch List
The single ordered to-do, highest launch-impact first. Each line:
```
N. [SEVERITY] short description
   Where: file:line | page | claim
   Why:   one-sentence launch impact
   Fix:   concrete change
   → roadmap: <suggested priority>  (so it can drop into src/lib/product-roadmap.ts)
```

---

## Step 3 — Prompt to add the findings to the plan (required, do not skip)

A launch report that lives only in chat scrollback is forgotten by the next session.
After presenting the report, **always prompt the user to turn the findings into
tracked plan tasks** — this is a required step, not an optional offer. Don't write
anything to the plan until the user answers.

Ask with `AskUserQuestion`: "Add these N launch-review findings to the plan as tasks?"
Default/recommended = **A**. Options:
- **A) Add all BLOCKER + HIGH findings** (recommended) — each becomes a tracked item.
- **B) Add BLOCKERs only** — just the hard launch gates.
- **C) Let me pick** — list the punch-list items numbered; the user selects which to add.
- **D) Don't add any** — leave the report in chat only.

Then write the selected findings to **both** plan surfaces (they're kept in sync here):
1. **`src/lib/product-roadmap.ts`** — the in-app source of truth. Append each selected
   finding as a `RoadmapItem` under the launch-readiness section (or a new
   `Launch Review (<date>)` section), with `status: "planned"`, a `priority` mapped
   from severity (BLOCKER→`dealbreaker`, HIGH→`serious`, MEDIUM→`friction`/`missing`,
   LOW→`nice-to-have`), the `file` hint, and a `note` carrying the evidence + fix.
   Reuse existing IDs' numbering scheme (e.g. next `p2-NN`/`p3-NN`).
2. **The active CEO launch plan** — add a short dated "Launch Review findings (<date>)"
   subsection listing the same items, so the planning artifact and the in-app roadmap
   agree (per this project's "sync roadmap with plans" convention).

Echo back exactly what was written (IDs + file) so the user can verify. If the user
picked D, write nothing and say so.

Whichever was already covered by an existing roadmap item or a deliberate cut: skip it,
don't duplicate — name the existing ID instead.

## After the report

- Do **not** auto-fix. The verdict and punch list are the deliverable; fixes go through
  `/ship` per item so each gets its own review + version bump.
- If the verdict is GO or GO-WITH-RISKS, state precisely which residual risks the user
  is accepting by launching.

## Notes for this codebase
- The CEO launch plan + `product-roadmap.ts` are the scope contract — when they
  disagree with a "best practice," the plan's deliberate cut wins (note the tension,
  don't override it).
- Recurring trap to check hard every run: **claims the code can't back.** History
  includes false storage/encryption copy, an "Unlimited" claim contradicted by a flat
  send cap, and a pricing "legal holds" feature that didn't exist. Grep marketing/legal
  superlatives and verify each against code.
- Keep `/security` claims sourced from `security-facts.ts`; no SOC 2 pretense; MFA is
  deferred (needs Clerk Pro) — don't flag it as missing, it's a known deferral.
- If `/cso`, `/qa`, or `/skeptical-user-review` ran recently, build on them — cite and
  cover the gaps rather than repeating them.
