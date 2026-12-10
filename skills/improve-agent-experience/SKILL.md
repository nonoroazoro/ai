---
name: improve-agent-experience
description: Review, design, and improve Agent Experience (AX) across CLIs, HTTP/RPC APIs, services, MCP/tool servers, SDKs, and internal agent pipelines. Use when asked to make a tool, API, or service more AI-friendly, reduce token usage without losing accuracy, eliminate round-trips, or fix agent failure modes across outputs, schemas, batching, state, errors, or discovery. Not for human-only visual UI/UX or generic code-style reviews.
---

# Improve Agent Experience (AX)

Strong Agent Experience (AX) treats tokens as bandwidth, round-trips as compounding context cost, callers as stateless across turns, and external inputs as untrusted. Optimize defaults for autonomous agents and let humans opt into decoration.

**Method:** Classify tier (Proportionality Gate) → Enforce the 6 Lossless Invariants → Audit or improve across the 8 AX Pillars → Verify tokens, round-trips, and accuracy in a table-first report.

## The Non-Negotiable Law: 6 Lossless Invariants

Dropping essential signal forces extra round-trips, guessing, wrong mutations, and lower accuracy. Maximize lossless information density while upholding these hard invariants:

1. **Never delete signal; only delete noise.** Strip ANSI escapes, chrome, empty wrappers, null boilerplate, and unchanged state. Keep identity, causality, status text, and error details.
2. **Never collapse distinguishability.** Disambiguate colliding items on demand with zero overhead when unique. Never truncate callable IDs, handles, or tool names.
3. **Never hide loss or truncation.** Filtered, sliced, or capped outputs must return completeness metadata (`total`, `matched`, `showing N of M`, `truncated: true`) plus the pull-more cursor/flag.
4. **Never trade tokens for extra round-trips or guessing.** If shrinking one reply forces follow-up calls or guesswork, total token cost and error rate both rise.
5. **Never guess under ambiguity or stale state.** Fail closed, name the exact blocker or version conflict, and emit the exact refresh or recovery action.
6. **Never compress away error causality or trust boundaries.** Preserve machine codes, `retryable` hints, root causes, recovery commands, and untrusted fences. Shield critical errors from truncation.

## Proportionality Gate (Do Not Over-Engineer)

| Tier | Profile | Adopt | Skip (YAGNI) |
| --- | --- | --- | --- |
| Small / Stateless | `<= 15` ops, fast start (`< 100 ms`), small replies | Compact default + `--json`/`?view=full`, `NO_COLOR`, typed schemas, recovery errors, intent-grouped help | Background daemons, delta engines, tool profiles, worktree sessions |
| Medium / Heavy | Slow start, multi-step flows, or multi-KB replies | Fast paths, `--fields`/`--where`/`--limit`, cursor pagination, `--observe`/`batch`, async jobs, tiered docs | Full adaptive fallback ladders unless workflows repeat heavily |
| Large / Multi-Agent | `40+` ops, shared/concurrent state, untrusted data | Tool profiles + schema compaction, `Idempotency-Key`/`If-Match`, isolation/pinning, nonce fences, action policies, dual evals | Any layer lacking a concrete token, round-trip, or safety bottleneck |

## Surface Map

| Concern | CLI | HTTP / RPC API & Service | MCP / Tool Server | SDK / Internal Pipeline |
| --- | --- | --- | --- | --- |
| Lossless output | Compact text default, `--json`, `--max-output` | Sparse fields, `?view=full`, `{ total, matched, items }` | Compact text or slim JSON, optional `full` flag | Summary structs, artifact paths over raw megabyte blobs |
| Flow & round-trips | `batch --bail`, `--observe`, `--delta`, fast paths | Bulk/intent ops, `ETag`, `202` async jobs, server filters | Intent workflow tools, delta replies after mutations | Deterministic filtering and dedup before serialization |
| Discovery & schemas | Thin stub + `skills get core --ref`, `--help` | Lean root + grouped OpenAPI, strict enums/defaults | Domain profiles (`core`), shared args in `instructions`, pagination | Lazy capability loading, tiered prompt context |
| Isolation & trust | Worktree session IDs, pinning, nonce fences | `Idempotency-Key`, `If-Match` (`409`), `429 Retry-After` | Server-scoped sessions, delegate to canonical core | Isolated handles, CSPRNG fences, taint tags |

## The 8-Pillar Checklist

| Pillar | AX Efficiency Pattern | Lossless Preservation Guard |
| --- | --- | --- |
| 1. Compression & Projection | Compact views, monotonic short handles, sparse fields, `--where`/`--fields`/`--limit`, cursor pagination, auto-focus scope | Keep status text and ancestors; disambiguate collisions on demand; return `{ total, matched, items }` |
| 2. Output Budgets & Signal | ANSI off by default, data vs. metadata channels, terse acks, UTF-8 safe `--max-output` | Mark absent values (`null`/empty line); emit `showing N of M` + pull-more hint; keep trust fences |
| 3. Deltas & Observation | Revisioned `--delta` (`unchanged` + thresholded patch), `--observe` on mutations, `ETag`/`--if-changed`, clean diffs | Fall back to `full` on scope/threshold change; atomic rollback on observe error; non-drifting baselines |
| 4. Internal Flow & Execution | Zero-heavy-runtime fast paths, `batch --bail` + trailing observe, `202` jobs, tiered ladders, persistent daemons | `not-sent` vs. `outcome-unknown` retry split, `Idempotency-Key` + `If-Match`, write-once ledger, pass paths |
| 5. Discovery & Schemas | 3-layer docs (thin stub + runtime core + `--ref`), domain profiles + pagination, shared args in `instructions`, schema hygiene | Keep typed schemas (never one raw `argv` tool); test routing coverage; Levenshtein arg hints |
| 6. Fail-Closed Precision | Precondition checks, exact blocker names, machine `code`/`retryable`/`Retry-After`, self-diagnostics (`doctor` / `/health`) | Refuse ambiguous fallbacks; never recycle handles; fixed pure-ASCII quota errors that never truncate |
| 7. Ergonomics & Isolation | Consistent naming, escaping-free inputs, explicit session/tenant scoping, canonical operation registry (surface rules in references) | Never rely on ambient shell state; pin resources (fail closed); guard autosave with restore checks |
| 8. Trust & Verification | CSPRNG nonce fences, repo config allowlist, fail-closed security config, footprint benchmarks | Neutralize spoofed fences and bidi/control chars; zero secret echo; pair footprint + accuracy evals |

## Operating Modes

### Review Mode (Read-Only Audit)

Do not edit files unless explicitly asked.

1. **Scope and tier.** Identify entrypoints and classify the tier via the Proportionality Gate.
2. **Trace 3 to 5 workflows end-to-end.** Follow Discovery → Read → Mutate → Verify → Recover across all three hops.
3. **Score three axes together.** Estimate upfront + per-turn tokens, round-trips, and information-loss risks.
4. **Audit against the 6 Invariants and 8 Pillars.** Load only matching `references/*.md` file(s).
5. **Emit the Review Report**, flagging every invariant violation as `P0`.

### Improve / Design Mode

1. **Set dual baselines.** Record target workflows, baseline tokens/round-trips, and accuracy criteria.
2. **Fix Invariant violations first.** Remove silent truncation, ambiguous IDs, stale guessing, and opaque errors before compressing.
3. **Apply the 8 Pillars proportionally** across parsing, internal processing, output formatting, and discovery.
4. **Add guards and verify dual metrics.** Ship footprint, routing/parity, and accuracy evals proving lower cost with zero regression.
5. **Emit the Improvement Report** using the table format below.

## Load References On Demand

Load **only** the reference file(s) matching the target subsystem. Never load all four by default.

| Reference | Load when auditing or designing |
| --- | --- |
| [references/lossless-compression-and-deltas.md](./references/lossless-compression-and-deltas.md) | Outputs, compact views, sparse fields, cursor pagination, handles, disambiguation, projection, deltas, `--observe`, `--if-changed`, `--max-output` |
| [references/information-flow-and-execution.md](./references/information-flow-and-execution.md) | Internal data flow, fast paths, `batch`, async jobs, adaptive ladders, daemons, idempotency/retry safety, isolation, restore |
| [references/progressive-discovery-and-schemas.md](./references/progressive-discovery-and-schemas.md) | `--help`/API root, 3-layer docs, tool profiles, schema hygiene, shared-arg compaction, parity, dynamic discovery, dual evals |
| [references/precision-diagnostics-and-trust.md](./references/precision-diagnostics-and-trust.md) | Input ergonomics, fail-closed preconditions, blocker diagnostics, `429`/`retryable`, `doctor`, nonce fences, config allowlists, secrets |

## Output Formats

**Strict Formatting Contract:**
- **Language:** Write headings, column titles, status labels, and prose in the conversation language per active rules (keep technical terms, flags, and paths in English); templates define structure only.
- **Tables:** Keep the column layout below (no bullet/prose downgrades) with `Before`/`Current` and `After`/`Target` separate; mark measured vs. estimated values and fill every guard/evidence cell.

### Review Mode Report

```markdown
Surfaces & tier: <CLI / HTTP API / MCP / SDK / Pipeline> (<Small / Medium / Large>)

#### 1. Workflow Baseline vs. Target
| Workflow | Current (Tokens / Calls) | Target (Tokens / Calls) | Main Bottleneck |
| --- | --- | --- | --- |
| <workflow> | <Est./Measured> | <Est.> | <bottleneck> |

#### 2. 8-Pillar Scorecard
| Pillar | Status | Biggest Leak or Accuracy Risk |
| --- | --- | --- |
| 1. Compression & Projection | Pass / Partial / Gap / N/A | ... |

#### 3. Prioritized Findings (P0 Invariant Violations First)
| Priority | Location | Issue / Invariant | Current Cost or Risk | Concrete Fix + Preservation Guard |
| --- | --- | --- | --- | --- |
| P0 | `file:line` | <Invariant # / gap> | <cost or risk> | <fix + guard> |

#### 4. Dual Verification Plan
| Axis | Command / Eval | Pass Criteria |
| --- | --- | --- |
| Footprint & calls | <command> | <threshold> |
| Accuracy & completeness | <eval/test> | <zero regression> |
```

### Improve / Design Mode Report

```markdown
Surfaces & tier: <CLI / HTTP API / MCP / SDK / Pipeline> (<Small / Medium / Large>)

#### 1. Before vs. After Impact
| Change (`file:line`) | Pillar | Before (Tokens / Calls) | After (Tokens / Calls) | Preservation Guard |
| --- | --- | --- | --- | --- |
| <change> | <#> | <Measured/Est.> | <Measured/Est.> | <signal/recovery kept> |

#### 2. Verification Matrix
| Axis | Command / Eval | Result | Evidence |
| --- | --- | --- | --- |
| Footprint & calls | <command> | Pass / Fail | <Measured delta> |
| Accuracy & completeness | <test/eval> | Pass / Fail | <pass count> |

#### 3. Intentionally Skipped (YAGNI)
| Omitted Layer | Reason (Proportionality Gate) |
| --- | --- |
| <layer> | <why skipped> |
```

## Done Gate

- Proportionality Gate respected (no unnecessary daemons, deltas, or profiles on simple tools).
- All 6 Lossless Invariants pass on every existing or proposed optimization.
- Every finding names exact files, quantified cost/risk, and a concrete replacement pattern.
- In Improve/Design mode, regression guards and real execution checks pass after final edits.
- Final output matches conversation language and table layout (no bullets; measured vs. estimated marked).
