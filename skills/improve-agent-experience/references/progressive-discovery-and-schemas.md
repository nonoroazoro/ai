# Progressive Discovery, Lean Schemas, and Dual-Metric Evaluation

Loading a full CLI manual, OpenAPI spec, or 150+ MCP tool schemas into upfront context burns tens of thousands of tokens before the first call and degrades tool selection. Deliver minimal orientation upfront while keeping complete, lossless details one deterministic fetch away. Progressive discovery trades an occasional deterministic fetch on rare or deep workflows for upfront token savings on common paths; validate the net trade-off across both paths in Section 7.

## 1. Three-Layer Progressive Documentation and Skill Delivery

Apply tiered disclosure across CLI skills, API docs (`GET /docs`), and MCP resources:

| Layer | Purpose | Target Size (Example) | Drift and Fetch Control |
| --- | --- | --- | --- |
| Layer 0: Discovery Stub | Trigger words, one-line value prop, core entrypoint command | ~100 tokens (skill frontmatter); ~500 to 900 tokens (CLI stub) | Installed in agent harness (`hidden: true` from runtime lists); rarely changes |
| Layer 1: Core Guide | Isolation rules, core loop, checks/waits, common tasks, troubleshooting, routing table | ~3,000 to 5,000 tokens | Served directly by the runtime/API so docs always match the installed version |
| Layer 2: Scoped References | Deep flags, schemas, auth flows, templates (`--ref <name>` or resource URI) | 1 file per fetch | Loaded strictly on demand; `--full` escape hatch carries an explicit size warning |

- **Strict reference allowlist:** Resolve `--ref <stem|filename|path>` strictly against enumerated files inside the package's `references/` and `templates/` directories. Block path traversal (`../`), reject ambiguous stems, forbid combining `--ref` with `--full`, and print `Available: ...` on miss.
- **Keep listings concise:** Hide external stubs (`hidden: true`) from runtime `list` / `--all` commands while keeping explicit `get <name>` functional, and truncate descriptions at UTF-8 word boundaries (for example 70 chars) in plain-text listings.
- **Keep entry stubs and root guides universal and readable:** Reserve root discovery files (`SKILL.md` or Layer 0/1 entry guides) for universal rules, built-in discovery pointers (`--help` / schema introspection), and a clean routing table to `references/*.md`. Do not mix task-specific methodologies, redundant `--help` command dumps, or semicolon-crammed minified prose into the root entry file.
- **Never use skills to paper over tool gaps:** Audit bundled docs and skills for workaround chains (telling agents to call a secondary tool when a primary lookup misses data) or manual work the tool can compute deterministically. Converge deterministic computation, filtering, and lookups into code; keep skills focused on judgment, methodology, and synthesis.

## 2. AX Entrypoint Help and API Root

- **Open `--help` / API root with the progressive core pointer:** Place `Start here (for AI agents): <cli> skills get core` (or `docs_url` / `initialize.instructions`) at the top, followed by intent-grouped operations, `--` rules, config precedence, and env vars.
- **Fail closed on unknown commands with `--help`:** Exit non-zero (`exit 1`) on `<cli> unknown --help` rather than exiting 0 with top-level help. Agents interpret exit 0 as proof a command exists.

## 3. Domain Profiles and Pagination for Large Surfaces

Exposing 100+ tools or endpoints upfront can waste tens of thousands of schema tokens and increases mis-selection.

- **Composable domain profiles:** Split large catalogs into a lean default `core` profile (for example ~20 to 40 operations, substantially reducing upfront schema tokens on large servers) plus opt-in packs (`read`, `admin`, `analytics`, `debug`, `all`). Expose a `tools_profiles` self-discovery tool inside `core`.
- **Cursor pagination:** Paginate `tools/list` or endpoint indexes (for example `64` items per page + `nextCursor`) so listings remain bounded.
- **Keep typed schemas:** Never collapse 50 typed tools into one untyped `{ args: string[] }` wrapper. That saves upfront schema tokens at the cost of flag hallucination and error loops (violating Invariant 4). Omit host-shell/high-risk local commands from remote MCP surfaces explicitly and document why in parity tests.

## 4. Schema Token Hygiene and Shared-Parameter Compaction

- **Write crisp schemas:** Keep tool/field descriptions to one clear sentence, constrain strings with strict `enum`, `default`, and `format` rules (`ISO-8601`, `uri`), and prefer flat parameter objects over deeply nested wrappers.
- **Declare every supported parameter and compact safely:** Always declare every callable argument in each applicable tool's `inputSchema.properties` so clients using strict JSON Schema validation (`additionalProperties: false`) or constrained decoding can discover and pass them reliably. Reduce schema bloat without hiding keys:
  1. Attach contextual parameters only to relevant tool subsets (for example `idempotency_key` only on mutating tools, `timeout_ms` only on long-running operations).
  2. Move ambient `session`, `tenant_id`, or auth context to transport/protocol layers or server-scoped sessions where supported.
  3. Share parameter definitions in the source registry and keep per-tool field descriptions terse, documenting the shared contract once in `initialize.instructions` (or top-level API docs).
- **Schema validation and typo hints:** Validate representative tool calls against the published JSON Schema before dispatch. Reject unknown keys strictly at runtime with Levenshtein hints (`edit_distance <= 2`: `Did you mean ...`) and pre-dispatch enum checks; when using server-pinned sessions, encode scope safely (for example `s<len>_<pinned>_<requested>`).

```text
Bad (bloated repetition across 150 tools, or omitted params rejected by strict schema clients):
  tool.inputSchema.properties = { resource_id, session, tenant_id, timeout_ms, format, dry_run, idempotency_key, ... } # verbose shared prose repeated per tool
  tool.inputSchema.properties = { resource_id } # shared params omitted from schema; rejected by additionalProperties: false clients

Good (transport/server-scoped session, shared contract in instructions, terse applicable props declared per tool):
  read_tool.inputSchema.properties   = { resource_id, format }
  mutate_tool.inputSchema.properties = { resource_id, dry_run, idempotency_key }
```

## 5. Single Source of Truth and Cross-Surface Parity

- **Declarative operation registry (OpenAPI, Protobuf, or a central operation spec):** Declare `{ action, launches_runtime, supported_backends, exec_kind }` once to drive lazy runtime startup, clear unsupported-backend errors, cross-backend dispatch, and policy coverage tests.
- **Delegate secondary surfaces:** Have MCP servers or HTTP gateways parse and execute through the canonical CLI/core handler so flags, defaults, output caps, and trust boundaries never diverge. Guard doc/spec/catalog alignment with automated parity tests.

## 6. Two-Stage Dynamic Capability Discovery

When exposing runtime-discovered tools (for example tenant plugins, workspace extensions, webhooks, or page-exposed tools), never inject full schemas on every turn.

- **Zero tokens when absent or unchanged:** Emit zero bytes when no dynamic tools exist or nothing changed since the last snapshot; emit `tools: []` once when tools disappear.
- **Dual-budget Stage 1 summary:** Announce tool names, compact descriptions, and origins without `inputSchema`/`annotations` under a dual byte cap (checking both raw JSON bytes and escaped rendered text bytes, for example `4 KiB`). Preserve full descriptions for tiny catalogs (for example `<= 4` tools) to save a schema lookup round-trip; for larger catalogs (for example `<= 16`), cap descriptions (for example `160` bytes), **never truncate callable names or IDs**, and drop whole overflow entries with `truncated: true`.
- **On-demand Stage 2 fetch and compaction recovery:** Provide a targeted per-tool schema lookup (`list <tool> --json`) plus a full catalog query to recover after context compaction. Mark external origins (`cross-origin`) and `untrusted: true` explicitly.

## 7. Dual-Metric Footprint and Accuracy Evaluation

Never evaluate an AX change on token reduction alone. Match evaluation claims strictly to the evidence collected.

- **Deterministic CI size indicators:** Measure `bytes`, `chars`, and `approx_tokens = ceil(chars / 4)` across generated/enumerated payloads (such as schema catalogs or default list responses) as coarse regression guardrails (not exact model-token proof), ensuring default profiles stay leaner than full catalogs. Never place tight hardcoded token caps or literal phrasing assertions on human-authored prose (`SKILL.md`, reference guides, or help copy) that degrade readability.
- **Routing coverage unit tests:** Assert programmatically that every bundled reference and non-hidden skill is reachable from the core routing table.
- **Model-cost and accuracy evals:** Declare the primary objective and acceptable guardrails (accuracy, latency, and turn budgets) before running an experiment. Record actual model usage or the target model's tokenizer, evaluate common and rare workflows separately, and report the delta for each metric independently (`tokens`, `turns`, `calls`, `latency`, `accuracy`, including failed attempts) rather than requiring every metric to fall at once. Verify agents load `--ref <name>` when needed and do **not** pull `--full` or extra refs when `core` suffices. Pair pattern checks with **independent real-state verification** (inspecting actual system state such as DB, API, filesystem, or UI rather than trusting model prose), prove adversarial payloads reached the model in security tests, and measure latency (`avg`, `p50`, `stddev`) and memory (`RSS` / `VmHWM`) separately from child processes.
- **Proportional evidence reporting:** For Small changes, deterministic schema/contract checks and targeted fixtures suffice. For Medium/Large changes or published benchmark claims, report case counts, model and harness versions, repeat counts, observed failures, and the common/rare task mix.
