# Progressive Discovery, Lean Schemas, and Dual-Metric Evaluation

Loading a full CLI manual, OpenAPI spec, or 150+ MCP tool schemas into upfront context burns tens of thousands of tokens before the first call and degrades tool selection. Deliver minimal orientation upfront while keeping complete, lossless details one deterministic fetch away.

## 1. Three-Layer Progressive Documentation and Skill Delivery

Apply tiered disclosure across CLI skills, API docs (`GET /docs`), and MCP resources:

| Layer | Purpose | Target Size | Drift and Fetch Control |
| --- | --- | --- | --- |
| Layer 0: Discovery Stub | Trigger words, one-line value prop, core entrypoint command | ~500 to 900 tokens | Installed in agent harness (`hidden: true` from runtime lists); rarely changes |
| Layer 1: Core Guide | Isolation rules, core loop, checks/waits, common tasks, troubleshooting, routing table | ~3,000 to 5,000 tokens | Served directly by the runtime/API so docs always match the installed version |
| Layer 2: Scoped References | Deep flags, schemas, auth flows, templates (`--ref <name>` or resource URI) | 1 file per fetch | Loaded strictly on demand; `--full` escape hatch carries an explicit size warning |

- **Strict reference allowlist:** Resolve `--ref <stem|filename|path>` strictly against enumerated files inside the package's `references/` and `templates/` directories. Block path traversal (`../`), reject ambiguous stems, forbid combining `--ref` with `--full`, and print `Available: ...` on miss.
- **Keep listings concise:** Hide external stubs (`hidden: true`) from runtime `list` / `--all` commands while keeping explicit `get <name>` functional, and truncate descriptions at UTF-8 word boundaries (for example 70 chars) in plain-text listings.

## 2. AX Entrypoint Help and API Root

- **Open `--help` / API root with the progressive core pointer:** Place `Start here (for AI agents): <cli> skills get core` (or `docs_url` / `initialize.instructions`) at the top, followed by intent-grouped operations, `--` rules, config precedence, and env vars.
- **Fail closed on unknown commands with `--help`:** Exit non-zero (`exit 1`) on `<cli> unknown --help` rather than exiting 0 with top-level help. Agents interpret exit 0 as proof a command exists.

## 3. Domain Profiles and Pagination for Large Surfaces

Exposing 100+ tools or endpoints upfront wastes ~40k+ schema tokens and increases mis-selection.

- **Composable domain profiles:** Split large catalogs into a lean default `core` profile (~20 to 40 operations, saving 70% to 80% of schema tokens) plus opt-in packs (`read`, `admin`, `analytics`, `debug`, `all`). Expose a `tools_profiles` self-discovery tool inside `core`.
- **Cursor pagination:** Paginate `tools/list` or endpoint indexes (`64` items per page + `nextCursor`) so listings remain bounded.
- **Keep typed schemas:** Never collapse 50 typed tools into one untyped `{ args: string[] }` wrapper. That saves upfront schema tokens at the cost of flag hallucination and error loops (violating Invariant 4). Omit host-shell/high-risk local commands from remote MCP surfaces explicitly and document why in parity tests.

## 4. Schema Token Hygiene and Shared-Parameter Compaction

- **Write crisp schemas:** Keep tool/field descriptions to one clear sentence, constrain strings with strict `enum`, `default`, and `format` rules (`ISO-8601`, `uri`), and prefer flat parameter objects over deeply nested wrappers.
- **Declare global parameters once:** When 15 shared parameters (`session`, `tenant_id`, `timeout_ms`, `format`, `dry_run`, `idempotency_key`) apply across dozens of MCP tools (which use `camelCase` JSON-RPC fields like `inputSchema`), document the contract once in `initialize.instructions` (or top-level API docs), advertise universal params (`session`) on every tool, and advertise contextual params only on relevant tool subsets (mutating tools, async tools).
- **Runtime allowlists with typo recovery:** Accept the full shared-parameter allowlist even on tools that omit them from `properties`, validate unknown keys with Levenshtein `edit_distance <= 2` (`Did you mean ...`), validate enums pre-dispatch, and scope server-pinned sessions via length-prefixed IDs (`s<len>_<pinned>_<requested>`).

```text
Bad (15 shared params x 150 tools = ~2,250 redundant property definitions):
  tool.inputSchema.properties = { resource_id, session, tenant_id, timeout_ms, format, dry_run, idempotency_key, ... }

Good (declare once in initialize.instructions, advertise only relevant fields):
  tool.inputSchema.properties = { resource_id, session }  # + Levenshtein check at runtime for unadvertised shared keys
```

## 5. Single Source of Truth and Cross-Surface Parity

- **Declarative operation registry (OpenAPI, Protobuf, or a central operation spec):** Declare `{ action, launches_runtime, supported_backends, exec_kind }` once to drive lazy runtime startup, clear unsupported-backend errors, cross-backend dispatch, and policy coverage tests.
- **Delegate secondary surfaces:** Have MCP servers or HTTP gateways parse and execute through the canonical CLI/core handler so flags, defaults, output caps, and trust boundaries never diverge. Guard doc/spec/catalog alignment with automated parity tests.

## 6. Two-Stage Dynamic Capability Discovery

When exposing runtime-discovered tools (for example tenant plugins, workspace extensions, webhooks, or page-exposed tools), never inject full schemas on every turn.

- **Zero tokens when absent or unchanged:** Emit zero bytes when no dynamic tools exist or nothing changed since the last snapshot; emit `tools: []` once when tools disappear.
- **Dual-budget Stage 1 summary:** Announce tool names, compact descriptions, and origins without `inputSchema`/`annotations` under a dual byte cap (checking both raw JSON bytes and escaped rendered text bytes, for example `4 KiB`). Preserve full descriptions for tiny catalogs (`<= 4` tools) to save a schema lookup round-trip; for larger catalogs (`<= 16`), cap descriptions (`160` bytes), **never truncate callable names or IDs**, and drop whole overflow entries with `truncated: true`.
- **On-demand Stage 2 fetch and compaction recovery:** Provide a targeted per-tool schema lookup (`list <tool> --json`) plus a full catalog query to recover after context compaction. Mark external origins (`cross-origin`) and `untrusted: true` explicitly.

## 7. Dual-Metric Footprint and Accuracy Evaluation

Never declare an AX change successful on token reduction alone.

- **Deterministic footprint checks:** Measure `bytes`, `chars`, and `approx_tokens = ceil(chars / 4)` across discovery layers and profiles in CI, ensuring default profiles stay leaner than full catalogs and preserve routing links.
- **Routing coverage unit tests:** Assert programmatically that every bundled reference and non-hidden skill is reachable from the core routing table.
- **Accuracy + negative-control evals:** Verify agents load `--ref <name>` when needed and do **not** pull `--full` or extra refs when `core` suffices. Pair pattern checks with **independent real-state verification** (inspecting actual system state such as DB, API, filesystem, or UI rather than trusting model prose), prove adversarial payloads reached the model in security tests, and measure latency (`avg`, `p50`, `stddev`) and memory (`RSS` / `VmHWM`) separately from child processes.
