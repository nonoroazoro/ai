# Lossless Compression, Projection, and Delta Protocols

Compressing payloads improves Agent Experience (AX) only when noise is removed and every piece of decision-making signal survives. Treat every compression rule as a contract paired with a preservation guard.

## 1. Safe-to-Strip vs. Never-Strip Matrix

| Category | Safe to Strip (Noise) | Never Strip (Mandatory Signal) |
| --- | --- | --- |
| Presentation | ANSI color escapes, box drawing, decorative prose, empty wrapper containers (`<= 1` child and no ID), zero-width chars | Lightweight status symbols (`✓`, `✗`, `⚠`, `→`), structural hierarchy needed to separate siblings |
| Text & records | Duplicate child text identical to parent label, null/default ORM boilerplate in default views, unrequested audit timestamps | Visible text, status text, form/record values, state flags (`disabled`, `checked`, `status`), direct ancestors of kept items |
| Identifiers & links | Unrequested nested relations, raw internal paths, unrequested debug metadata | Callable short handles (`@eN`, `r1`), unique or disambiguated names, resource IDs, origin/tenant on cross-boundary data |
| Collections and diffs | Empty branches, unchanged lines in `--delta`, identical payloads in conditional reads, unchanged context outside diff radius | Completeness metadata (`total`, `matched`, `next_cursor`, `truncated: true`), `removed_ids` lists, real state attributes |
| Diagnostics & trust | Irrelevant internal stack frames (unless debug mode), raw secret values (redact instead) | Machine `code`, `retryable` flag, exact blocker identity, recovery command, CSPRNG content boundaries |

## 2. Compact Defaults with Structured Escape Hatches

- **CLI:** Default to raw indented semantic text (30% to 60% fewer tokens for LLMs than repeated JSON keys and quotes) with `--json` as the scripting escape hatch. Disable ANSI color by default (`NO_COLOR` > explicit opt-in env > off), separate `stdout` (data) from `stderr` (notices, warnings, errors), keep acks terse (`✓ Done`), and print an empty line for absent optional values.
- **HTTP / RPC API and Service:** Return slim default projections (omitting `null` fields, default flags, and verbose relations) and expose `?view=full` as an explicit escape hatch. Keep response bodies focused on domain payloads and place rate-limit or trace metadata in headers.
- **MCP / SDK:** Return concise semantic text or slim typed summary structs by default with an optional `full` flag.
- **Stable structured envelope:** Whenever returning JSON, use one consistent top-level shape across success, empty results, and errors: `{ success, data, error, code?, warning? }`.

## 3. Short Opaque Handles (`@eN`, `r1`, `t2`)

- **Replace verbose identifiers with monotonic short handles:** Assign short handles on a listing or snapshot pass and accept them directly in subsequent actions, reducing argument tokens and quoting mistakes.
- **Never recycle handle IDs:** Increment counters monotonically per document, snapshot, or session. Reusing an old handle after the underlying item disappears causes silent wrong-target mutations when an agent acts from earlier context.
- **Report removals and stage transactionally:** Emit `removed_ids` on refreshes. Build new handle tables in a staged copy and commit only after capture succeeds; if a scoped query fails or mutates mid-capture, keep the previous live handle table intact.

## 4. Multi-Axis Scoping and Cursor Pagination

Give callers orthogonal levers to pull exact slices without losing orientation:

- **Universal scoping levers:**
  - **Task-focused / actionable views (`-i` / `?interactive=true` / `?summary=true`):** Retain actionable items and named content while passing structural children through transparently.
  - **Linear `O(N)` branch pruning (`-c` / `?compact=true`):** Walk trees with a monotonic-indent stack to drop empty structural branches while keeping handles, values, visible/status text, and their direct ancestors.
  - **Depth, region, and blocking-context auto-focus:** Enforce depth caps (`-d`), scope to a target region (`-s`) while still tracking handles globally so outside items are not falsely marked removed, and when a blocking modal, lock, or active gate makes background items unactionable, narrow default output to the active blocking context and note what is masked.
- **API / Service collection pagination:** Use opaque cursors (`next_cursor`, `has_more`, `total`) rather than offset pagination, which drifts and duplicates or skips rows under concurrent writes.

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
- **Primary-collection detection:** When API payloads wrap lists inside envelopes (for example GraphQL `{ data: { orders: [...] }, extensions: ... }`), locate the primary object array deterministically.
- **Mandatory completeness metadata:** Always return `{ total, matched, items }` (or `showing N of M`). Never silently cap a list without reporting `total` and `matched`. Warn on unknown `--fields` keys so typos do not yield misleading empty objects.

```text
Bad (destructive truncation):
  { "items": [{ "id": "ord_1" }, { "id": "ord_2" }] }

Good (lossless slice + completeness metadata + pull-more cue):
  { "total": 148, "matched": 12, "showing": 2, "next_cursor": "cur_8f2a", "items": [{ "id": "ord_1" }, { "id": "ord_2" }] }
```

## 7. Revisioned Delta Protocols (`--delta`)

- **Three response modes:** (1) `unchanged (revision N)` (~99% token savings), (2) `delta` (structured handle adds/removes/replaces + exact line splice + readable Myers `@@ line N` hunks), and (3) `full` fallback on first read, explicit `--full`, resource/URL change, or option/scope change.
- **70% byte threshold:** Compare serialized delta candidates (`delta + hunks`, then `splice-only delta`) against full size (`delta_bytes * 10 < full_bytes * 7`). Send `full` whenever a patch reaches 70% of full size.
- **Bounded diff compute:** Guard diffing with byte, line, and wall-time caps (for example `512 KiB`, `20,000 lines`, `50 ms`) and bound per-session revision caches (LRU 32 sessions).

## 8. Action-Coupled Observation (`--observe`)

- **Mutate-only attachment:** Attach `data.observation` (continuing the session's delta baseline, or defaulting to compact interactive delta) only on mutating operations, skipping pure reads and failed primary commands.
- **Short timeout + atomic rollback:** Run observation inside a short timeout (for example `5 s`) after checkpointing handle tables and delta baselines. On timeout or error, roll back all observation state changes and still return the primary mutation result with `observation: { error: ... }`.
- **Explicit skip codes:** If observation cannot safely execute (blocking prompt, confirmation gate, unsupported backend), emit `skipped: "<reason>"` rather than blocking or guessing.

## 9. Conditional Reads (`ETag` / `--if-changed`) and Noise-Stripped Diffing

- **Conditional requests and canonical hashing:** For APIs, support `ETag`/`If-None-Match` (`304 Not Modified`). For heavy or rendered captures, hash decoded canonical bytes (such as normalized JSON payloads or decoded raw pixel buffers) rather than container metadata so timestamps never trigger false diffs.
- **Non-drifting baseline:** When change falls below `--threshold`, skip writing files, omit heavy multimodal payloads, return `unchanged (revision N, X% changed)`, and **do not advance the stored baseline** so gradual drift still accumulates and triggers.
- **Strip ephemeral handles before diffing:** Use a state-machine parser to strip ephemeral handle annotations (`ref=e12`) outside quoted literals before running diffs so ID renumbering never creates noisy false diffs.

## 10. Lossless-Aware Output Budgets (`--max-output`)

- **UTF-8 safe truncation + self-guidance:** Enforce `--max-output <chars>` (fast byte-length check before walking char indices) and append `[truncated: showing <limit> of <total_chars> chars. Use --max-output to adjust]`.
- **Preserve critical boundaries and callable IDs:** Keep closing trust-boundary markers outside the truncated slice. Cap auxiliary metadata fields independently (for example `origin <= 256 chars`, unrequested URLs `<= 96 chars`), while **never truncating callable IDs, tool names, or recovery commands**.
