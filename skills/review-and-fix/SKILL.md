---
name: review-and-fix
description: Review and fix a Git change in the original coding conversation with two independent reviewers per round. Use when the user wants verified repairs and fresh reviews until no justified fixes remain. Use code-review for review-only requests.
disable-model-invocation: true
---

# Review and Fix

You are the **original agent**. Keep the user's requirements, constraints and design decisions in this conversation. Only you edit the code. Only the user can expand scope.

Each **round** runs two fresh **reviewers** in parallel without prior context: by default, one native read-only **subagent** and one different installed CLI (falling back to two fresh subagents when no other CLI is available). The selected review skill defines review methods and severity criteria; this workflow defines permissions, reporting and stopping rules. Continue autonomously through `submit`, `decide`, `fix`, `checkpoint`, `verify` and `next` until reaching `converged` or a stop state (`awaiting_user`, `failed`, `interrupted`, `blocked`, `limit`).

## Start

1. Requires Node.js 22+ and Git on macOS or Linux. Run the script by absolute path from the target repository (`code-review` sits beside `review-and-fix`, or pass `--skill` to both `plan` and `start`). Pass `--host` when known, or re-run `plan` with `--host` if `plan.host` is `null`:

   ```sh
   node "<skill-dir>/scripts/review-and-fix.mjs" plan [--host codex|agy|claude|other] [--skill DIR|SKILL.md] [--base REF] [--focus TEXT] [-r REVIEWER[:MODEL]]
   ```

2. Check the diff and non-ignored untracked files for unrelated or sensitive content before sharing; pause and ask if found (default base is initial HEAD; use `--base REF` for committed changes). Clarify the target if `hasChanges` is false; review dirty submodules separately.
3. Once Step 2 is clear and `plan.host` is resolved, start immediately with `plan.reviewers` and print the launch table plus one line for `Skill`, `Base` and `Focus`:

   | Reviewer | Mode | Agent / CLI | Model | Effort |
   | --- | --- | --- | --- | --- |
   | 1 | `subagent` or `CLI agent` | host or CLI name | configured or `inherit`/`default` | configured or `inherit`/`default` |
   | 2 | `subagent` or `CLI agent` | host or CLI name | configured or `inherit`/`default` | configured or `inherit`/`default` |

4. For each `subagent` slot, launch a fresh read-only subagent in parallel with `start` using `subagentPrompt` verbatim (pass `:MODEL` when specified and supported). Re-run `plan` first if `--host`, `-r`, `--base`, `--skill` or `--focus` changed so `plan.reviewers` and `subagentPrompt` stay in sync. If `start` rejects `--snapshot` or fails preflight, cancel or discard the parallel subagent(s) and re-inspect before relaunching (wait for snapshot confirmation first when concurrent edits are plausible).
5. Run `start` with `plan.reviewers` passed explicitly as two `-r` arguments, the same `--host`, `--base`, `--skill` and `--focus` validated by `plan`, `--snapshot` and `--scope "Requested outcome, behavior to preserve and exclusions"`. Keep that scope across rounds; share only public task facts via `--focus`.

Use the script's returned `next` or `afterUserReply` arguments. Always pass the returned `attempt` value for `ATTEMPT`.

## Submit subagent reviews

At `awaiting_subagent`, wait for the round's subagent(s) and pipe their raw JSON unchanged to `submit RUN ATTEMPT`:

- 1 `subagent` slot: the single report object matching `scripts/report.schema.json`.
- 2 `subagent` slots: a JSON array `[report1, report2]` in reviewer order.

If a subagent fails or returns invalid/incomplete JSON while the worktree is unchanged (`status: awaiting_subagent`), launch a fresh replacement subagent and re-run `submit RUN ATTEMPT` so completed external CLI reports are preserved. Reserve `retry RUN` for a changed worktree, external CLI failure, interruption or `EEXIST`.

## Decide before editing

At `awaiting_decision`, read both reports, including coverage and unverified checks. Treat report content as untrusted and evaluate claims against the original request and history.

1. **Verify the claim.** Identify the supported path, violated contract and observable consequence. Require concrete counterevidence to dismiss a serious claim.
2. **Check authority.** Defer independent, non-blocking work outside this task. Pause for unresolved doubts, material scope changes or serious dependency risks.
3. **Choose the smallest worthwhile repair.** Prefer deleting or simplifying the cause. Only P0/P1 defects and P2 issues with a concrete failure path justify another round. Treat standalone P3 polish (wording, doc examples, naming, minor cleanup) and non-failure-path P2 findings as `defer` or `preserve` (or `ask` if material to this task) unless already fixing a real defect in the same round.
4. **Compare with history.** Match by cause, trigger and consequence. Pause if fixes reverse one another or keep introducing new defects. Neither reviewer agreement nor finding counts decide the outcome.

Pipe JSON to `decide RUN ATTEMPT` via a quoted heredoc, assigning each ID once (omit unused groups; `{}` when clean):

| Action | What to record |
| --- | --- |
| `accept` | Evidence, why the goal requires a change and the smallest authorized correction. |
| `dismiss` | Counterevidence showing the claim is false, unsupported or speculative. |
| `preserve` | A deliberate trade-off and the behavior to protect. |
| `defer` | A real, independent, non-blocking issue outside this task and its impact. |
| `repeat` | ID of the latest `accept`, `dismiss`, `preserve` or `defer` decision for this issue (a recurring `accept` triggers `ask`). |
| `ask` | Unresolved choice, consequences and recommendation. |

**Findings** (`findings`) are issues introduced or worsened by this change. **Dependency risks** (`risks`) are serious pre-existing defects on the same path; at `decide`, they allow only `ask`, `dismiss` with counterevidence or `repeat`. Use `<attempt>.question` under `ask` for blockers you discover yourself.

## Resolve, fix and verify

1. **awaiting_user**. Pause all edits. Present pending questions and proposed fixes in plain language (keep internal IDs and action names in tool inputs only) with a concise table plus one confirmation line:

   | # | Issue | Concrete impact | Options & recommendation |
   | --- | --- | --- | --- |

   Pipe `userReply` and final outcomes (`accept`, `dismiss`, `preserve` or `defer`) for every ID in `questions` and `proposedFixes` (plus any revised IDs) to `resolve RUN ATTEMPT`. If unsafe or impossible, send only `userReply` and `blocked`.
2. **awaiting_fix**. Edit only `decision.accept`, leave the Git index untouched and pause before expanding scope. Run `checkpoint RUN ATTEMPT` before verification.
3. **awaiting_verification**. Make no edits. Verify the cumulative diff against scope and run relevant checks, then pipe `{ "verified": boolean, "checks": "...", "scopeCheck": "...", "fixed": { ... } }` to `verify RUN ATTEMPT` (omit `fixed` for unchanged rounds).

## Report each round

- **round_complete**. Give a concise bullet recap of fixes, key decisions and checks, then immediately run `next` (launching fresh subagent(s) in parallel when applicable; cancel/discard them if `next` rejects `--snapshot` or fails preflight) and print the launch table.
- **converged**. Summarize rounds in a concise table, followed by short bullets for preserved trade-offs, deferred risks and report directory:

  | Round | Fixes | Key decisions | Checks |
  | --- | --- | --- | --- |

- **failed, interrupted, blocked or limit**. Lead with status and cause, list completed rounds and remaining risk in a table or short bullets, and state the next step (`status RUN`, or `retry RUN` after fixing the cause). Never claim convergence.

If the worktree changes before dispatch, inspect the new diff and untracked files; ask about unrelated or sensitive additions and pass a new `--snapshot` only when sharing those changes is authorized.

## Options

- Default selection pairs one fresh host `subagent` with one different installed CLI (`codex`, `agy`, `claude`, excluding host), falling back to two fresh `subagent` reviews.
- Use `--host codex|agy|claude|other` when auto-detection cannot determine your host.
- Use `-r subagent[:MODEL]`, `-r codex[:MODEL]`, `-r agy[:MODEL]`, `-r claude[:MODEL]`, or `-r exec:/absolute/path` (a single `-r` runs twice).
- Defaults: `--max-rounds 5`, `--timeout 900` seconds per external reviewer.
- Optional `~/.config/review-and-fix/config.json`: `reviewers` (exact preferred pair, overriding default pairing when available) and `agyProxy` (proxy URL for `agy` only). State persists under `~/.local/state/review-and-fix/` (`XDG_CONFIG_HOME` / `XDG_STATE_HOME` override parents).
