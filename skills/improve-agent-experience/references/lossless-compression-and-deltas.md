# Lossless Compression, Projection, and Delta Protocols

Compressing payloads improves Agent Experience (AX) only when noise is removed and every piece of decision-making signal survives. Treat every compression rule as a contract paired with a preservation guard.

## 1. Safe-to-Strip vs. Never-Strip Matrix

| Category | Safe to Strip (Noise) | Never Strip (Mandatory Signal) |
| --- | --- | --- |
| Presentation (renderer-owned decoration only) | ANSI color escapes, box drawing, decorative prose, empty wrapper containers (`<= 1` child and no ID) | Lightweight status symbols (`✓`, `✗`, `⚠`, `→`), structural hierarchy needed to separate siblings |
| Text & records | Duplicate child text identical to parent label, null/default ORM boilerplate in default views, unrequested audit timestamps | Visible text, status text, form/record values, state flags (`disabled`, `checked`, `status`), direct ancestors of kept items, meaningful Unicode (`ZWJ`/`ZWNJ` in names/emoji; escape hostile bidi/control chars instead of deleting) |
| Identifiers & links | Unrequested nested relations, raw internal paths, unrequested debug metadata | Callable short handles (`@eN`, `r1`), unique or disambiguated names, resource IDs, origin/tenant on cross-boundary data |
| Collections and diffs | Empty branches, unchanged lines in `--delta`, identical payloads in conditional reads, unchanged context outside diff radius | Explicit completeness and continuation metadata (Section 6), `removed_ids` lists, real state attributes |
| Diagnostics & trust | Irrelevant internal stack frames (unless debug mode), raw secret values (redact instead) | Machine `code`, `retryable` flag, exact blocker identity, recovery command, trust boundaries (when untrusted content is present) |

## 2. Compact Defaults with Structured Escape Hatches

- **CLI:** Default to raw indented semantic text (typically fewer tokens for LLMs than repeated JSON keys and quotes, depending on tokenizer and payload) with `--json` as the scripting escape hatch. Disable ANSI color by default (`NO_COLOR` > explicit opt-in env > off), separate `stdout` (data) from `stderr` (notices, warnings, errors), keep acks terse (`✓ Done`), and print an empty line for absent optional values.
- **HTTP / RPC API and Service:** Return slim default projections (omitting `null` fields, default flags, and verbose relations) and expose `?view=full` as an explicit escape hatch. Keep response bodies focused on domain payloads and place rate-limit or trace metadata in headers.
- **MCP / SDK:** Return concise semantic text or slim typed summary structs by default with an optional `full` flag.
- **Consistent JSON contract per surface:** Standardize on one predictable JSON response and error shape across a surface (for example a uniform envelope `{ success, data, error, code?, warning? }` for CLI `--json`/RPC, or direct domain payloads paired with HTTP status codes and structured error objects such as RFC 9457 Problem Details for REST APIs); never mix incompatible top-level shapes across endpoints.

## 3. Short Opaque Handles (`@eN`, `r1`, `t2`)

- **Replace verbose identifiers with monotonic short handles:** Assign short handles on a listing or snapshot pass and accept them directly in subsequent actions, reducing argument tokens and quoting mistakes.
- **Never recycle handle IDs:** Increment counters monotonically across the session, or require a snapshot generation/revision token on every handle lookup so stale-snapshot handles fail closed. Reusing an old bare handle after refresh or item removal causes silent wrong-target mutations when an agent acts from earlier context.
- **Report removals and stage transactionally:** Emit `removed_ids` on refreshes. Build new handle tables in a staged copy and commit only after capture succeeds; if a scoped query fails or mutates mid-capture, keep the previous live handle table intact.
- **Separate machine handles from clean display labels:** In structured payloads, keep opaque handles, internal IDs, and schema keys (`id`, `ref`, `code`) in dedicated machine fields so internal data flow stays lossless, while keeping display fields (`label`/`title`) free of duplicated handle suffixes (for example `{ id: "item:3", label: "Widget" }`, not `{ id: "item:3", label: "Widget (item:3)" }`; CLI compact text snapshots may still place handles beside labels on a line for agent selection). When a tool feeds an end-user-facing assistant, instruct the assistant (in companion skill or output guidance) to render clean labels and plain-language explanations rather than leaking raw handles or internal field names unless debugging.

## 4. Multi-Axis Scoping and Cursor Pagination

Give callers orthogonal levers to pull exact slices without losing orientation:

- **Universal scoping levers:**
  - **Task-focused / actionable views (`-i` / `?interactive=true` / `?summary=true`):** Retain actionable items and named content while passing structural children through transparently.
  - **Linear `O(N)` branch pruning (`-c` / `?compact=true`):** Walk trees with a monotonic-indent stack to drop empty structural branches while keeping handles, values, visible/status text, and their direct ancestors.
  - **Depth, region, and blocking-context auto-focus:** Enforce depth caps (`-d`), scope to a target region (`-s`) while still tracking handles globally so outside items are not falsely marked removed, and when a blocking modal, lock, or active gate makes background items unactionable, narrow default output to the active blocking context and note what is masked.
- **API / Service collection pagination:** Use opaque keyset cursors (stable ordering plus a unique tie-breaker, returning `next_cursor`, `has_more`, and optional `total` per Section 6) rather than offset pagination, which drifts and duplicates or skips rows under concurrent writes.

## 5. Demand-Only Disambiguation Hints

When compact trees or slim lists strip enclosing structure, sibling items with identical labels or missing names become ambiguous.

- **Zero tokens when unique:** Emit hints **only** when an item's label is empty or collides with another `(kind, name)` across the full scope (evaluating the full scope prevents hints from flapping under region filters).
- **Bounded priority context:** Append deterministic disambiguators capped per component (for example ~48 chars) and strip the item's own label from its enclosing context:
  - **API / DB example:** Two `"Default"` projects → `org:acme; region:us-east` vs. `org:acme; region:eu-west`.
  - **UI / Tree example:** Two `"Delete"` buttons → `icon:trash; in:Blue mug` vs. `icon:trash; in:Red cup`.
- **Collision-safe truncation:** When two colliding items truncate to the exact same snippet despite distinct raw context, center a word-boundary window around the first differing character, falling back to a short deterministic hash suffix (`#<hex>`) only if needed.

## 6. Server-Side Projection and Completeness Metadata

Filter, project, and cap inside the CLI or service before serializing tokens to the model.

- **Projection flags/params:** Support `--where field=value` (dot-path, case-insensitive match), `--fields a,b.c` / `?fields=a,b.c` sparse fieldsets, and `--limit N`.
- **Primary-collection selection:** When API payloads wrap lists inside envelopes (for example GraphQL `{ data: { orders: [...] }, extensions: ... }`), bind projection to a schema-declared path or explicit caller selector rather than a first-array heuristic, failing closed when multiple sibling arrays make selection ambiguous.
- **Explicit completeness and continuation semantics:** Always report partialness (`has_more` / `truncated: true`, `showing`) and a usable continuation cursor or pull-more flag (`next_cursor`). Include exact `total` and `matched` when cheaply available or required by the task; do not force full-table scans on cursor-paginated backends or live streams (omit `total` or mark it unknown while preserving `has_more` and `next_cursor`). Reject unknown `--fields` keys on typed schemas (or emit an explicit warning on dynamic payloads) so typos never silently yield misleading empty objects.

```text
Bad (silent truncation without continuation or partialness signal):
  { "items": [{ "id": "ord_1" }, { "id": "ord_2" }] }

Good (cursor page with unknown total + continuation cue):
  { "has_more": true, "showing": 2, "next_cursor": "cur_8f2a", "items": [{ "id": "ord_1" }, { "id": "ord_2" }] }

Good (when exact counts are cheaply available or required):
  { "total": 148, "matched": 12, "has_more": true, "showing": 2, "next_cursor": "cur_8f2a", "items": [{ "id": "ord_1" }, { "id": "ord_2" }] }
```

## 7. Revisioned Delta Protocols (`--delta`)

- **Three response modes:** (1) `unchanged (revision N)` (minimal unchanged ack), (2) `delta` (structured handle adds/removes/replaces + exact line splice + readable Myers `@@ line N` hunks), and (3) `full` fallback on first read, explicit `--full`, resource/URL change, option/scope change, or missing/mismatched `base_revision`.
- **Consumer-bound base revisions:** Have delta consumers send their held `base_revision` (or `since_revision`), include both `base_revision` and resulting `revision` in delta responses, and validate the caller's base before splicing. If that base was lost, evicted, or belongs to a different consumer state in the same session, fall back to `full` so a dropped response never corrupts downstream snapshots.
- **Thresholded full fallback:** Compare serialized delta candidates (`delta + hunks`, then `splice-only delta`) against full size (for example ~70%, `delta_bytes * 10 < full_bytes * 7`). Send `full` whenever a patch reaches the threshold.
- **Bounded diff compute:** Guard diffing with byte, line, and wall-time caps (for example `512 KiB`, `20,000 lines`, `50 ms`) and bound per-session revision caches (for example LRU 32 sessions).

## 8. Action-Coupled Observation (`--observe`)

- **Mutate-only attachment:** Attach an observation object (for example `data.observation` in an envelope or a top-level `observation` field, continuing the session's delta baseline after validating `base_revision` with `full` fallback on miss, or using a compact interactive delta) only on mutating operations, skipping pure reads and failed primary commands.
- **Short timeout + atomic rollback:** Run observation inside a short timeout (for example `5 s`) after checkpointing handle tables and delta baselines. On timeout or error, roll back all observation state changes and still return the primary mutation result with `observation: { error: ... }`.
- **Explicit skip codes:** If observation cannot safely execute (blocking prompt, confirmation gate, unsupported backend), emit `skipped: "<reason>"` rather than blocking or guessing.

## 9. Conditional Reads (`ETag` / `--if-changed`) and Exact vs. Approximate Diffing

- **Conditional requests and canonical hashing:** For APIs, support `ETag`/`If-None-Match` (`304 Not Modified`). For heavy or rendered captures, hash decoded canonical bytes (such as normalized JSON payloads or decoded raw pixel buffers) rather than container metadata so timestamps never trigger false diffs.
- **Exact diffs for decision-bearing data; approximate thresholds only for visual/multimodal observations:** Never suppress changes to identity, permissions, actionability, or decision-bearing state fields below a percentage `--threshold` (a one-character permission flip can carry the entire decision and must report the changed field and value). Apply `--threshold` suppression only to explicitly approximate observations (such as rendered pixel buffers), where sub-threshold changes skip writing files, omit heavy multimodal payloads, return `unchanged (revision N, X% changed)`, and **do not advance the stored baseline** so gradual drift still accumulates and triggers.
- **Strip ephemeral handles before diffing:** Use a state-machine parser to strip ephemeral handle annotations (`ref=e12`) outside quoted literals before running diffs so ID renumbering never creates noisy false diffs.

## 10. Lossless-Aware Output Budgets (`--max-output`)

- **Budget-safe truncation + self-guidance:** In text mode, enforce `--max-output <chars>` (fast byte-length check before walking char indices) and append `[truncated: showing <limit> of <total_chars> chars. Use --max-output to adjust]`. In JSON mode, truncate at item or field boundaries and return valid JSON with `truncated: true` plus continuation/budget metadata; never slice raw JSON mid-payload.
- **Preserve critical boundaries and callable IDs:** Keep closing trust-boundary markers outside the truncated slice. Cap auxiliary metadata fields independently (for example `origin <= 256 chars`, unrequested URLs `<= 96 chars`), while **never truncating callable IDs, tool names, or recovery commands**.
