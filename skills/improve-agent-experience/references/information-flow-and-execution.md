# End-to-End Internal Information Flow and Execution Architecture

Great Agent Experience (AX) depends on all three hops of information flow: inbound ergonomics, internal processing/state reuse, and outbound minimal-loss delivery. Eliminating unnecessary LLM round-trips often saves more tokens and latency than shrinking any single response.

## 1. Optimize All Three Hops of Information Flow

1. **Inbound (Agent → Service/CLI):** Accept batched workflows, intent-level actions, and escaping-free payloads so agents express multi-step goals in one request.
2. **Internal (Processing & State):** Bypass heavy runtimes on lightweight paths, reuse warm session state across stateless caller turns, aggregate/filter/dedup deterministically in code, and pass artifact paths or handles instead of inlining megabyte blobs.
3. **Outbound (Service/CLI → Agent):** Piggyback compact post-mutation state when helpful, return async job handles instead of blocking into timeouts, and surface deterministic shortcuts when applicable.

## 2. Zero-Heavy-Runtime Fast Paths

- **Universal runtime-launch registry:** Declare `launches_runtime: bool` per operation so reads, metadata queries, auth checks, state inspection, and teardown never boot heavy engines (containers, sandboxes, JVMs, browsers, or full indexers).
- **For Web & Document Tools:** Try structured compact formats via content negotiation before rendering full pages:
  1. `Accept: text/markdown, text/plain;q=0.9, text/html;q=0.7` (`source: "accept-markdown"`).
  2. Markdown path conventions (`<path>.md` or `/index.md`).
  3. Ancestor discovery indexes (`llms.txt` / `llms-full.txt`).
  4. Lightweight HTML-to-markdown extraction, paired with `--outline`, `--filter <query>`, a streaming cap (for example `2 MiB`), and per-redirect domain checks.

## 3. Intent-Level Operations, Multi-Step Batching, and Async Jobs

- **Prefer intent-level operations over chatty CRUD:** When agents routinely chain 4 to 6 calls (create draft → attach item → validate → submit), provide one workflow endpoint or subcommand with clear rollback semantics.
- **Consolidate single-intent reads and lookups at the source:** When workflows or docs instruct agents to query one lookup/search operation (`A`) and fall back to an unrelated secondary tool or external search (`B`) on misses for common entity types, treat that hop as a data-completeness gap in `A` rather than documenting a multi-command workaround. When `A` owns that domain and consolidating does not cross trust/auth, freshness, or heavy-runtime boundaries, expand `A`'s backing index or source so one deterministic call serves the full domain; otherwise keep the boundary explicit and route cleanly.
- **Batching with fail-fast and trailing observation:** Support `batch` via positional args or JSON stdin arrays (`[["create", ...], ["attach", ...], ["publish", ...]]`) alongside HTTP bulk endpoints. Add `--bail` to abort on the first failure before downstream steps corrupt state.
- **Partial completion and safe resume for non-transactional batches:** Unless the backend executes the entire batch atomically, stopping on first failure leaves earlier steps committed. Report explicit per-step outcomes (`completed` with created resource IDs/artifacts, `failed`, `outcome_unknown`, and `skipped`) so callers recover without duplicating earlier writes: for input or business failures (such as `validation_error`), keep already-created resource IDs, fix the failed step's arguments, and execute the remaining steps directly without reusing an old `Idempotency-Key` on a modified payload; for identical-payload retry eligibility, follow Section 6.
- **Pre-planned trailing observation:** Run a side-effect-free dry-run parse over a batch to attach `--observe` **only** to the final mutating step, and suppress it when an explicit read already follows. Redact secrets before echoing failed batch items, and forbid global flags inside sub-items.
- **Async handles for long operations (`202 Accepted`):** For builds, exports, or crawls exceeding synchronous tool budgets (for example ~5 to 10 seconds), return `202 Accepted` with `{ job_id, status_url, poll_after_ms }` rather than blocking until gateway or tool-call timeout.

```text
Bad (6 sequential calls, up to 6 turns depending on harness + redundant full reads):
  create draft → get draft → attach item → get draft → publish → get record

Good (1 batched call via batch/intent op + --bail + trailing --observe):
  batch --bail --observe '[["draft","create","..."],["draft","attach","..."],["draft","publish"]]'

Good partial-failure output (safe resume without creating a second draft):
  { "success": false, "steps": [
    { "step": 0, "status": "completed", "resource_id": "drf_1" },
    { "step": 1, "status": "failed", "code": "validation_error" },
    { "step": 2, "status": "skipped" }
  ] }  # keep drf_1; fix step 1 args, run `draft attach drf_1 ...`, then `draft publish drf_1` (do not reuse old Idempotency-Key on modified args; see Section 6)
```

## 4. Adaptive Protocol Shortcuts and Safe Fallback Ladders

*Optional for simple single-path services.* When a fast direct path (direct RPC/HTTP, compiled query, cached shortcut) sits in front of an expensive fallback (full recompute, sandbox, or UI replay), combine speed with safety:

- **Tiered fallback ladder:** Try the cheapest verified tier first and fall back gracefully to heavier execution only when the upper tier cannot satisfy environment or protocol constraints (for example in browser automation: `Direct HTTP → In-Page Fetch → UI Replay`).
- **Persist winning tiers and invalidate on drift:** Save which tier succeeded per workflow so future runs jump straight to the working tier, and invalidate cached shortcuts automatically whenever response structure (`signature`) drifts.
- **At-most-once write ledger:** Record any 2xx/3xx or ambiguous write outcome (`outcome_unknown`) so a mutation is **never** replayed on a lower fallback tier, and disable automatic redirects on write requests. Stop immediately on terminal blockers (`auth_expired`, `rate_limited`, `blocked`, `outcome_unknown`, `write_applied`) with actionable recovery advice.

## 5. Persistent Daemons (CLI and Local Runtimes)

*Applies to stateful CLIs or local runtimes with slow cold starts; network services are already persistent.*

- **Detached daemon with atomic publication:** Auto-start background runtimes in a detached process group. Bind a `.tmp` socket/port, write `.pid`/`.version` metadata, then atomically `rename` the socket into place. Serialize concurrent startups with a per-session startup lock and restart stale `.version` daemons transparently.
- **Clean shutdown handshake:** Drop the listener and unlink session files **before** sending the `close` acknowledgment so an immediate next command never connects to an exiting daemon.
- **Idle reaping without disrupting humans:** Persist state and reap idle background daemons (for example after 1 hour), while exempting interactive or externally attached human sessions.
- **Zero settle-sleep:** Probe socket connectivity directly instead of checking PIDs (PID-namespace safe). Remove arbitrary post-spawn sleeps; catch transient connect races and respawn-and-retry once.

## 6. Idempotency, Optimistic Concurrency, and Safe Retry Boundaries

Retrying blind failures causes duplicate mutations and lost updates across both local IPC and HTTP/RPC APIs.

- **Local IPC / CLI wire-boundary split (`not-sent` vs. `outcome-unknown`):** Retry `not-sent` (0 bytes transmitted) freely. Retry `outcome-unknown` (bytes transmitted before disconnect/timeout) **only** for an explicit read-only allowlist; for mutations, return `code: "outcome_unknown"` so the agent verifies state before retrying. Compute read timeouts from operation timeout plus headroom.
- **HTTP / RPC `Idempotency-Key`:** Accept client-supplied `Idempotency-Key` headers on mutating endpoints (`POST`/`PATCH`/`DELETE`) with these guarantees:
  - **Scope, TTL, and payload match:** Scope keys by tenant/caller plus operation within a bounded retention window (TTL), and reject same-key retries whose request payload fingerprint differs (for example `422` or `409`).
  - **Concurrency and failure boundaries:** Reserve the key atomically before side effects (such as an `in_progress` state) with deterministic concurrent replay behavior (wait for completion or return a retryable in-progress conflict). Release reservations on pre-commit transient failures so safe same-key retries succeed, and replay committed or terminal outcomes within TTL.
  - **Crash-safe persistence and verification:** Persist the idempotency record atomically with the state mutation where possible; when calling external downstream writers, pass a stable idempotency key downstream and reconcile uncertain outcomes instead of re-executing blindly. Verify one effect under simultaneous retries and on a retry after commit before response delivery.
- **HTTP preconditions (`If-Match`) vs. application version conflicts:** Return **`412 Precondition Failed`** (RFC 9110 section 13.2.2, subject to the already-succeeded exception) when an HTTP `If-Match` or `If-Unmodified-Since` precondition fails, leaving the resource unchanged. Use **`409 Conflict`** for application-level revision/version or business-state conflicts. In both cases, return the current `etag`/`version` and, when available and authorized to read, the conflicting diff so the agent merges cleanly instead of overwriting blindly.

## 7. Stateless Caller Isolation and Transactional State

- **CLI / Multi-Agent Local Isolation:**
  - **Worktree-scoped deterministic IDs:** Provide `<cli> session id --scope worktree` hashing the canonical git root or CWD to `<prefix>-<hash12>` for single-agent continuity across turns, and instruct agents to pass `--session <id>` explicitly rather than relying on shell `export`. When multiple isolated agents share one worktree, assign distinct per-agent session IDs instead.
  - **Admission caps without eviction:** Enforce `--max-sessions <n>` by rejecting new sessions with a clear quota error rather than killing another agent's active session (exempting `close`).
  - **Atomic resource pinning and transactional state (`--restore`):** Persist target bindings (`0o600` + `fsync` + `rename`) so pinned sessions fail closed (`resource_gone` / `resource_locked`) instead of hijacking another agent's resource. Run idle-only autosaves (using a non-blocking lock) via temporary candidate file → JSON verify → `.previous` rotation → atomic `rename`, skipping autosave whenever post-restore validation fails so blank sessions never overwrite valid credentials.
- **HTTP / Distributed Service Isolation:**
  - Require explicit session, tenant, or workspace tokens in headers/params rather than ambient server state.
  - Bind exclusive resources via explicit leases that return `resource_gone` or `resource_locked` with owner metadata instead of silently stealing active leases.
