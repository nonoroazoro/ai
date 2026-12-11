# Fail-Closed Precision, Ergonomics, Recovery, and Trust Boundaries

Token savings collapse when fragile quoting, ambiguous targets, opaque errors, or prompt injections force multi-turn retry spirals. Make happy paths hard to misspell and failure paths deterministic and self-correcting.

## 1. Fail-Closed Preconditions and Exact Blocker Diagnostics

- **Verify preconditions before mutating:** Validate existence, enabled/ready state, lock/ownership status, and revision match before applying writes.
- **Name the exact blocker:** When blocked by a lock, conflict, gate, or covering layer, report the exact blocker and next step (for example `locked by session worker-2`, or `version conflict: expected v4, current v5`) rather than failing with a generic timeout.
- **Require identity continuity on writes:** Never retarget a mutation (including idempotent mutations and UI confirmations) via semantic label matching alone after state drift (a deleted and recreated object with the same name can still match uniquely before and after drift, and an idempotent action still requires the correct target). Require persistent identity evidence (an immutable resource ID or non-recycled handle) plus, when concurrent modification is possible, a revision precondition (`If-Match` / version); otherwise fail closed and require a fresh read.
- **Refuse ambiguous fallback matches (read-only recovery only):** Limit semantic-uniqueness fallback strictly to read-only recovery: proceed only if the original target was unique AND the current lookup matches **exactly one** live target (reporting that recovery occurred); zero or `>= 2` matches must fail closed. For mutating or destructive UI actions (such as confirmation buttons in persistent/reusable dialogs), fail closed on stale handles unless the action is bound to the affected resource identity AND current dialog contents or revision (never container/dialog identity alone, since retargeting a persistent dialog from A to B before confirmation must affect neither record).
- **Clean interrupt handling:** Race blocking waits against asynchronous interrupts (cancellations, prompts, connection drops) so callers never hang until timeout, releasing held locks and state cleanly.
- **Natural-key lookups:** Support single-step natural-key lookups for reads (failing closed on duplicates). Whenever delete-and-recreate is possible, natural-key writes must verify persistent object identity (an immutable resource ID or non-recycled handle), plus a revision precondition when concurrent overwrites must also be prevented (a revision token satisfies both only if it is bound to the specific object instance, such as an instance-scoped `ETag`).
- **UI / Browser Automation Note:** Verify target visibility, non-zero bounds, and isolated-context hit-testing before clicking, and name any covering overlay explicitly (for example `covered by <div#cookie-banner>; dismiss first`).

## 2. Recovery-Oriented Diagnostics, Rate Limits, and Self-Diagnostics

- **Structured validation errors:** Distinguish unknown commands/endpoints, unknown flags/fields, missing arguments (`Usage: <exact syntax>`), invalid enums (`Valid options: ...`), and malformed IDs with allowed character sets. Reject unknown parameters strictly instead of ignoring typos silently.
- **Machine codes, retryability, and copy-pasteable fixes:** Return stable `code`/`type` fields (`resource_gone`, `resource_locked`, `session_limit`, `outcome_unknown`), `retryable: true|false`, and on HTTP/API `429` responses include `Retry-After` / `retry_after_ms`. Pair JSON fields with exact recovery commands (`Refresh state`, `Run close --session <id>`).
- **Truncate-proof critical errors:** Keep quota/admission errors (`session_limit`) to fixed, compact pure-ASCII lines (for example 3 lines listing active IDs, exact teardown commands, and override flags/env/config keys) so output caps never slice off the fix.
- **Read-only self-diagnostics (`CLI doctor` / `Service /health?detail=checks`):** Check `environment`, `dependencies`, `runtime`, `config`, `auth`, and `connectivity`, returning `{ success, summary: { pass, warn, fail }, checks, fixed }`. On CLIs, support `--json`, `--quick`, `--offline`, and `--fix` (gating all mutating repairs). Skip live probes that consume external quotas or touch user-owned instances (`Info` status), and clean up temporary probe resources via automatic cleanup guards.

```text
Bad (opaque error forcing blind retries):
  Error 429: Request failed

Good (machine-readable retryability + exact recovery):
  { "success": false, "code": "rate_limited", "retryable": true, "retry_after_ms": 4000,
    "error": "Rate limit exceeded (60 req/min). Wait 4 s before retrying; batch or cache reads to stay within quota." }
```

## 3. Surface-Specific Input Ergonomics

- **CLI Input Ergonomics:**
  - Use consistent kebab-case flags (`--max-output`, never `--maxOutput`).
  - Eliminate shell-quoting fragility with `--stdin` (heredoc-friendly), `-b`/`--base64` (UTF-8 validated), `--password-stdin` (keeping secrets out of shell history and process lists), and `@file` payload inputs.
  - Treat everything after `--` as literal positional values while allowing negative numeric values directly (numeric negative-argument passthrough) for offsets. Accept `--flag false` to override `"flag": true` in config files, avoid splitting commas inside flag values (`--features=A,B`), and expand `~` plus relative paths against the **client's** CWD before IPC.
- **HTTP / RPC / MCP Input Ergonomics:**
  - Enforce one consistent field casing convention across every endpoint, tool schema, and error payload.
  - Document canonical scalar formats (`ISO-8601`, explicit time/byte units like `timeout_ms`), define `null` vs. omitted-field patch semantics unambiguously, and accept artifact paths/handles instead of multi-megabyte inline base64 strings.
- **Lightweight command and API orthogonality (do not over-refactor):** Check for concrete agent friction from overlapping near-duplicate ops with drifting behavior (such as `search`/`find`/`query`), inconsistent cross-cutting modifiers across sibling ops (such as `--limit` vs. `--page-size`, or modifier-baked names like `list-active-users-json`), or hidden coupling where display/read flags alter filtering or mutate state. Never enforce strict theoretical orthogonality at the expense of the user's domain design or backward compatibility: preserve intentional domain distinctions, high-frequency shortcuts, and intent-level workflows, preferring additive aliases, clearer boundaries, or fixing hidden side effects over renaming or collapsing established public interfaces.

## 4. Configuration Trust Boundaries, Action Policies, and Secrets (Primary Enforcement)

- **Untrusted workspace config allowlist:** Enforce precedence (`user config < auto-discovered repo config < env < runtime flags`, with explicit `--config` replacing discovery). Restrict auto-discovered repo files (`./tool.json`) to an explicit allowlist of harmless presentation/budget keys (for example `json`, `maxOutput`, `idleTimeout`), ignoring execution, plugin, endpoint, and security overrides with a warning.
- **Fail closed on security configuration:** Parse config files strictly (so escaped keys such as `\uXXXX` are decoded by the parser rather than bypassed by raw-text scanning) before enforcing security keys (`allowedHosts`, `actionPolicy`, `confirmActions`). If security settings are unreadable, malformed, or declare an empty allowlist, refuse execution rather than silently falling back (exempting only read-only or non-runtime maintenance commands like `help`, `version`, read-only `doctor` without `--fix`, and `close`).
- **Hardened local constraints (CLI / local runtime):** Store active session security rules in owner-only (`0o600`) non-symlink files verified with no-follow symlink checks and owner UID matching, clearing them only on explicit clean close.
- **Test-enforced action policy coverage (CLI and services):** Categorize every dispatched action (`read`, `write`, `exec`, `network`, `admin`) and enforce via unit tests that no new operation ships uncategorized. Evaluate composite commands across all sub-operations (`deny` always overrides `confirm` and `allow`).
- **Dual confirmation gates:** Support orchestrator async approval tokens (`confirm <id>` / `deny <id>` with short TTL) alongside interactive TTY prompts (`[y/N]`) that **auto-deny on non-TTY stdin**.
- **Zero secret leakage:** Never echo raw auth flags, cookies, or headers in validation errors; redact sensitive headers (`authorization`, `proxy-authorization`, `cookie`, `set-cookie`) in inspection logs; drop inherited auth headers when switching endpoints; store credentials encrypted (for example `AES-256-GCM`, `0o600`) outside LLM context.

## 5. Prompt-Injection Containment (`--content-boundaries`, Defense-in-Depth)

Any tool, API, or service returning external web pages, user records, logs, or third-party outputs is an indirect prompt-injection vector. Content fences prevent delimiter spoofing, not semantic prompt injection: instructions inside a valid fence can still influence a model, so always pair fences with dispatch-layer action policies, least-privilege scopes, and confirmation gates rather than treating fences as a standalone boundary.

- **Per-process CSPRNG nonce fences:** Generate an unpredictable nonce via the OS CSPRNG once per process (for example 128-bit / 32-hex `--- AGENT_CONTENT nonce=<32-hex> origin=<origin> ---` ... `--- END_... ---`, with `_boundary: { nonce, origin }` in JSON mode). Never derive fences from PIDs or timestamps.
- **Wrap diagnostics too:** Apply content fences to error messages, warnings, and record echoes that may interpolate untrusted strings.
- **Neutralize spoofing and hostile characters:**
  - Prefix any untrusted line matching the live nonce marker (`[untrusted] `) so untrusted text cannot close its own fence early.
  - Sanitize `origin` to strict ASCII `scheme://host[:port]` (stripping userinfo, paths, queries, and control chars).
  - Escape control characters, ANSI sequences, line separators (`U+2028`, `U+2029`), and Unicode bidirectional overrides (`U+061C`, `U+200E..200F`, `U+202A..202E`, `U+2066..2069`) as `\u{xxxx}`.
  - POSIX single-quote any untrusted values interpolated into suggested CLI commands.
