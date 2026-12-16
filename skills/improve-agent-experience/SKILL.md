---
name: improve-agent-experience
description: Review, design, and improve Agent Experience (AX) across CLIs, HTTP/RPC APIs, services, MCP/tool servers, SDKs, and internal agent pipelines. Use when asked to make a tool, API, or service more AI-friendly, reduce token usage without losing accuracy, eliminate round-trips, or fix agent failure modes across outputs, schemas, batching, state, errors, or discovery. Not for human-only visual UI/UX or generic code-style reviews.
---

# Improve Agent Experience (AX)

Strong Agent Experience (AX) treats tokens as bandwidth, round-trips as compounding context cost, callers as stateless across turns, and external inputs as untrusted. Optimize defaults for autonomous agents and let humans opt into decoration.

**Method:** Assess risk & tier (Proportionality Gate) → Trace workflows & enforce the 6 Lossless Invariants → Audit or improve across the 8 AX Pillars → Verify tokens, turns/calls, and real-state accuracy in a table-first report.

**Contract vs. defaults:** The 6 Invariants and behavioral checks are hard contracts; concrete thresholds, flags, and wire formats in `references/*.md` are workload-specific defaults.

## 6 Lossless Invariants

Dropping essential signal forces extra round-trips, guessing, wrong mutations, and lower accuracy. Maximize lossless information density while upholding these hard invariants:

1. **Never delete signal; only delete noise.** Strip ANSI escapes, chrome, empty wrappers, null boilerplate, and unchanged state. Keep identity, causality, status text, meaningful source Unicode, and error details.
2. **Never collapse distinguishability.** Disambiguate colliding items on demand with zero overhead when unique. Never truncate callable IDs, handles, or tool names.
3. **Never hide loss or truncation.** Filtered, sliced, or capped outputs must return explicit partialness and continuation metadata (`has_more`, `truncated: true`, `showing`, `next_cursor`/pull-more flag), plus `total` and `matched` when cheaply available or required.
4. **Never drop common-path signal in ways that force extra turns or guessing.** Dropping signal needed on normal paths forces follow-up calls, guesswork, and higher total cost. Deterministic on-demand fetches for rare or deep details are valid under explicit cost trade-offs: set the primary objective and acceptable guardrails (accuracy, latency, and turn budgets) upfront, and report each metric's delta independently.
5. **Never guess under ambiguity or stale state.** Before mutating, verify target identity continuity (immutable ID/non-recycled handle plus revision precondition when needed); never retarget writes via semantic label matching alone. Fail closed, name the exact blocker or conflict, and emit the exact refresh or recovery action.
6. **Never compress away error causality or trust boundaries.** Preserve machine codes, `retryable` hints, root causes, recovery commands, and trust boundaries. Shield critical errors from truncation.

## Proportionality Gate (Do Not Over-Engineer; Safety Follows Risk)

Choose optimization layers by **risk and bottleneck profile**, not operation count alone. Even a 3-endpoint service requires idempotency, identity/revision preconditions, and trust boundaries if it handles concurrent writes or untrusted input.

| Tier | Workload & Risk Profile | Adopt | Skip (YAGNI) |
| --- | --- | --- | --- |
| Small / Stateless | Small surface (`<= 15` ops), fast start (`< 100 ms`), small replies, low concurrency/untrusted exposure | Compact defaults, typed schemas, recovery errors, intent help (plus write/trust controls whenever mutations or untrusted inputs exist) | Background daemons, delta engines, tool profiles, worktree sessions |
| Medium / Heavy | Slow start, multi-step flows, multi-KB replies, or active write concurrency | Fast paths, server filtering/projection, cursor pagination, batching/async jobs, tiered docs, write identity/concurrency preconditions | Full adaptive fallback ladders unless workflows repeat heavily |
| Large / Multi-Agent | Broad surface (`40+` ops), shared/concurrent state, or untrusted data | Tool profiles, scoped schema compaction, concurrency/idempotency controls, session isolation/pinning, dispatch action policies, defense-in-depth fences, dual evals | Any layer lacking a concrete token, round-trip, or safety bottleneck |

## Surface Map

| Concern | CLI | HTTP / RPC API & Service | MCP / Tool Server | SDK / Internal Pipeline |
| --- | --- | --- | --- | --- |
| Lossless output | Compact text default, `--json`, `--max-output` | Sparse fields, `?view=full`, `{ has_more, next_cursor, items }` (optional `total`/`matched`) | Compact text or slim JSON, optional `full` flag | Summary structs, artifact paths over raw megabyte blobs |
| Flow & round-trips | `batch --bail`, `--observe`, `--delta`, fast paths | Bulk/intent ops, `ETag`, `202` async jobs, server filters | Intent workflow tools, delta replies after mutations | Deterministic filtering and dedup before serialization |
| Discovery & schemas | Thin stub + `skills get core --ref`, `--help` | Lean root + grouped OpenAPI, strict enums/defaults | Domain profiles (`core`), scoped declared schemas + concise `instructions`, pagination | Lazy capability loading, tiered prompt context |
| Isolation & trust | Worktree session IDs, pinning, action policies, nonce fences | `Idempotency-Key`, `If-Match` (`412`) / version (`409`), `429 Retry-After` | Server-scoped sessions, delegate to canonical core | Isolated handles, action policies, CSPRNG fences (untrusted data, defense-in-depth), taint tags |

## The 8-Pillar Checklist

| Pillar | Audit Lens | Preservation Guard |
| --- | --- | --- |
| 1. Compression & Projection | Compact defaults, monotonic short handles, server filtering/projection, cursor pagination, auto-focus | Keep status text, ancestors, and meaningful Unicode; separate clean display labels from machine handles; disambiguate collisions on demand; emit explicit completeness |
| 2. Output Budgets & Signal | ANSI off by default, stdout/stderr separation, terse acks, UTF-8/JSON-safe output caps | Mark absent values (`null`/empty line); emit `showing` / `has_more` + pull-more hint; keep trust boundaries intact |
| 3. Deltas & Observation | Revisioned deltas (`unchanged` + thresholded patch), post-mutation observation, conditional reads, clean diffs | Validate caller `base_revision` (`full` fallback on miss); exact diffs for decision-bearing data (percentage thresholds only for approximate visual/multimodal observations); atomic rollback on observe error; non-drifting baselines |
| 4. Internal Flow & Execution | Zero-heavy-runtime fast paths, complete single-intent lookups (no cross-tool fallback workarounds), fail-fast batching + trailing observe, async jobs, fallback ladders, persistent daemons | `not-sent` vs. `outcome-unknown` retry split, scoped idempotency (concurrent/crash safe) + `If-Match` (`412`), per-step partial-completion status + safe batch resume, write-once ledger, pass paths |
| 5. Discovery & Schemas | 3-layer docs, domain profiles + pagination, scoped declared schemas + concise shared contract, schema hygiene | Keep typed schemas (never one raw `argv` tool); keep root stubs readable; fix tool gaps in code instead of doc workarounds; declare every callable arg; test routing coverage; Levenshtein arg hints |
| 6. Fail-Closed Precision | Precondition checks, exact blocker names, machine `code`/`retryable`/retry hints, read-only self-diagnostics | Bind writes (including idempotent mutations and UI confirmations) to target identity and current content/revision; semantic fallback read-only; never recycle handles; truncate-proof quota errors |
| 7. Ergonomics & Isolation | Consistent naming, escaping-free inputs, lightweight op/modifier orthogonality, explicit session/tenant scoping, canonical operation registry | Never rely on ambient shell state; flag only concrete overlap/coupling friction without forcing breaking redesigns; pin resources (fail closed); guard autosave with restore checks |
| 8. Trust & Verification | Dispatch action policies, CSPRNG fences (untrusted data, defense-in-depth), repo config allowlist, fail-closed security config, benchmarks | Neutralize spoofed fences and bidi/control chars; zero secret echo; pair size indicators with real-state/usage evals |

## Finding Severity

Assess each finding by impact, exposure and recoverability. Apply the first matching level below. Compare total task cost, including retries and follow-up calls, with the workflow's baseline and guardrails. Exclude justified on-demand reads for rare details under invariant 4.

- **P0 (Critical)** applies to silent wrong or duplicate writes, security bypasses or unrecoverable loss, even on rare paths. For example, retrying a timed-out request silently creates a second order.
- **P1 (High)** applies to recurring accuracy or recovery failures, defects that block valid tasks, or major avoidable costs across the workload. For example, after a timeout the caller consistently cannot determine whether the order exists.
- **P2 (Medium)** applies when the caller can reliably get the correct result but a defect violates an invariant, forces extra work or adds material overhead. For example, a receipt omits the status needed on the common path, forcing a separate lookup.
- **P3 (Low)** covers minor inefficiencies that leave invariants, accuracy, recovery and required steps intact. For example, a receipt repeats the same help text twice. Cite the concrete benefit and omit stylistic preferences or speculative savings.

## Operating Modes

### Review Mode (Read-Only Audit)

Do not edit files unless explicitly asked.

1. **Scope, risk profile, and tier.** Identify entrypoints, write/concurrency/trust risk, and classify the proportionality tier (safety controls follow risk, not op count).
2. **Trace representative workflows end-to-end. One affected path can suffice for a narrow change. Cover distinct risks and recovery paths, typically 3 to 5 workflows for a broader audit.** Exercise Discovery → Read/Lookup → Mutate → Verify/Synthesize → Recover on realistic inputs, checking multi-hop workarounds, call cost, error recovery, real final state, and whether display fields or end-user output leak raw handles or internal field names.
3. **Score three axes across common and rare paths.** Estimate upfront + per-turn tokens, model turns vs. tool calls separately, and wrong-write / information-loss risks.
4. **Audit against the 6 Invariants and 8 Pillars.** Load only matching `references/*.md` file(s).
5. **Test a negative control** for a decision-bearing check where practical. Use an isolated invalid case such as a stale revision or a missing candidate and verify rejection for the expected reason. Confirm a valid control still succeeds. Never corrupt shared state to test a guard. For projected or derived results, compare what the caller sees with independent evidence. Try changing a consequential field while leaving the underlying data intact. Check whether the documented recovery path actually exposes the discrepancy.
6. **Emit the Review Report.** Order findings by severity from P0 to P3. Record the affected pillar and any violated invariant separately from severity.

### Improve / Design Mode

1. **Set objective and baselines.** Declare the primary objective and guardrails, then record target workflows (common and rare), baseline tokens/turns/calls, and accuracy criteria.
2. **Fix P0/P1 safety and invariant violations first** (wrong-target/duplicate writes, security bypasses, silent truncation, ambiguous IDs, opaque errors) before compressing.
3. **Apply the 8 Pillars proportionally** across parsing, internal processing, output formatting, and discovery.
4. **Add guards and verify dual metrics.** Ship coarse payload-size, routing, schema/parity, and real-state behavioral checks verifying the declared primary objective within guardrails and no regression on the tested suite (avoid tight token caps or literal copy assertions on human-authored docs; see `references/progressive-discovery-and-schemas.md`).
5. **Verify negative controls** as in Review Mode for new or changed guards.
6. **Emit the Improvement Report** using the table format below.

## Load References On Demand

Load **only** the reference file(s) matching the target subsystem. Never load all four by default.

| Reference | Load when auditing or designing |
| --- | --- |
| [references/lossless-compression-and-deltas.md](references/lossless-compression-and-deltas.md) | Outputs, compact views, sparse fields, cursor pagination, handles, disambiguation, projection, deltas, `--observe`, `--if-changed`, `--max-output` |
| [references/information-flow-and-execution.md](references/information-flow-and-execution.md) | Internal data flow, fast paths, `batch`, async jobs, adaptive ladders, daemons, idempotency/retry safety, isolation, restore |
| [references/progressive-discovery-and-schemas.md](references/progressive-discovery-and-schemas.md) | `--help`/API root, 3-layer docs, tool profiles, schema hygiene, scoped schema compaction, parity, dynamic discovery, dual evals |
| [references/precision-diagnostics-and-trust.md](references/precision-diagnostics-and-trust.md) | Input ergonomics, identity-safe preconditions, blocker diagnostics, `429`/`retryable`, `doctor`, action policies, nonce fences, config allowlists, secrets |

## Output Formats

**Strict Formatting Contract:**
- **Format:** Present findings and conclusions directly in the reply as Markdown tables.
- **Language:** Write headings, column titles, status labels, and prose in the conversation language per active rules (keep technical terms, flags, and paths in English); templates define structure only.
- **Numbering:** Use one sequence of unique integers for the entire reply. Start the first table row at 1 in the `#` column and increment by 1 for every data row across all tables. Keep headings unnumbered. Treat a follow-up such as “change 12” as referring to row 12 of the latest report.
- **Tables:** Give each independent finding or change its own row. Keep `Before`/`Current` and `After`/`Target` in separate columns. Mark measured and estimated values and fill every guard and evidence cell. Template rows are examples. Expand the full scorecard to all eight pillars and renumber rows after expansion. Distinguish observed results from proposed checks.

### Incremental Review Report

For repeated reviews of a bounded step with a known baseline, use this table in place of the four full review tables. Keep the same internal invariant, pillar and verification checks. Escalate to the full report on request, when the risk profile changes or when the baseline is missing.

Report new, changed and unresolved findings. Give each newly resolved finding its own row with verification evidence, even when all findings are resolved. Use a single summary row with the scope, verdict and checks only when there are no individual findings or changes to report. Mark estimates, unavailable measurements and skipped checks explicitly.

| # | Severity and location | Invariant / pillar | Previous | Current | Evidence, risk and next action |
| --- | --- | --- | --- | --- | --- |
| 1 | Severity and `file:line` or scope for a summary | Affected checks | Baseline | Observed change or verdict | Verified behavior, negative control or gap |

### Review Mode Report

```markdown
Surfaces, tier & risk: <CLI / HTTP API / MCP / SDK / Pipeline> (<Small / Medium / Large>; <write/concurrency/trust risk>)

#### Workflow Baseline vs. Target
| # | Workflow | Current (Tokens / Turns / Calls) | Target (Tokens / Turns / Calls) | Main Bottleneck |
| --- | --- | --- | --- | --- |
| 1 | <workflow> | <Est./Measured> | <Est.> | <bottleneck> |

#### 8-Pillar Scorecard
| # | Pillar | Status | Biggest Leak or Accuracy Risk |
| --- | --- | --- | --- |
| 2 | Compression & Projection | Pass / Partial / Gap / N/A | ... |

#### Findings by Severity
| # | Severity | Location | Invariant / Pillar | Evidence and Impact | Concrete Fix + Preservation Guard |
| --- | --- | --- | --- | --- | --- |
| 3 | P0 / P1 / P2 / P3 | `file:line` | <pillar and any violated invariant> | <observed behavior and cost or risk> | <fix + guard> |

#### Dual Verification
| # | Axis | Command / Eval | Pass Criteria | Observed result or blocker |
| --- | --- | --- | --- | --- |
| 4 | Footprint, turns & calls | <command> | <threshold (turns/calls/size)> | <measurement, estimate or gap> |
| 5 | Accuracy & completeness | <eval/test> | <required behavior> | <positive and negative controls or gap> |
```

### Improve / Design Mode Report

```markdown
Surfaces, tier & risk: <CLI / HTTP API / MCP / SDK / Pipeline> (<Small / Medium / Large>; <write/concurrency/trust risk>)

#### Before vs. After Impact
| # | Change (`file:line`) | Pillar | Before (Tokens / Turns / Calls) | After (Tokens / Turns / Calls) | Preservation Guard |
| --- | --- | --- | --- | --- | --- |
| 1 | <change> | <#> | <Measured/Est.> | <Measured/Est.> | <signal/recovery kept> |

#### Verification Matrix
| # | Axis | Command / Eval | Result | Evidence |
| --- | --- | --- | --- | --- |
| 2 | Footprint, turns & calls | <command> | Pass / Fail | <Measured delta> |
| 3 | Accuracy & completeness | <test/eval> | Pass / Fail | <pass count> |

#### Intentionally Skipped (YAGNI)
| # | Omitted Layer | Reason (Proportionality Gate) |
| --- | --- | --- |
| 4 | <layer> | <why skipped> |
```

## Done Gate

- Proportionality Gate respected (safety controls match write/concurrency/trust risk; no speculative complexity on simple tools).
- Behavioral checks pass with no introduced invariant regressions in Improve/Design mode (or every finding ranked independently by impact, exposure, and recoverability in Review mode).
- Evaluation claims match tested evidence directly.
- Final output matches conversation language and the selected full or incremental table layout (unique consecutive row numbers across all tables, measured vs. estimated marked).
