---
name: code-review
description: Review code changes or repositories for correctness, security, architecture and module depth, UI animations and motion, performance, maintainability, dead code, unnecessary complexity, and technical debt. Use when reviewing diffs, pull requests, modules, repositories, architecture, or UI motion.
---

## Workflow

1. **Set scope, mode, and active tracks.**
   - **Target and base**: Honor an explicit diff, commit, branch, pull request, path, or repository; establish the comparison base for changes. Clarify only material ambiguity.
   - **Default scope**: With no scope given, use the whole repository for audits, architecture, technical-debt, over-engineering, or codebase-wide motion reviews; otherwise review all staged, unstaged, and untracked changes.
   - **Reporting boundary**: Report only introduced or worsened issues in change reviews; include existing issues within scope in current-code or audit reviews. Keep all findings within the selected scope.
   - **Track routing**: Run all five tracks (`Behavior & Safety`, `Architecture & Depth`, `Dead Code`, `Performance`, and conditional `UI Motion`) by default. When the user explicitly requests a focused review (such as animation-only or architecture-only), activate only the requested track(s) in full depth, still report any incidental `P0`/`P1` correctness or security defect noticed on inspected lines, and mark unrequested tracks as `Skipped (out of focus)` (or `Skipped (out of focus; N incidental findings on inspected lines)` when triggered).

2. **Build code and domain context.**
   - Understand the goal of the change or audit, and read applicable agent instructions (such as `AGENTS.md` or `CLAUDE.md`), domain glossaries (`GLOSSARY.md`, `GLOSSARY-MAP.md`), and Architecture Decision Records (`docs/adr/`) covering the scope when present.
   - Treat the diff and source code as primary evidence; inspect affected flows, callers, tests, dependencies, Git history, and project checks as needed.
   - Distinguish intended behavior and documented ADR trade-offs from accidental defects or complexity, using the project's domain language when naming concepts.

3. **Check behavior, safety, and verification** (`Behavior & Safety`).
   - When this track is active, review correctness, edge cases, security, trust-boundary validation, data safety, general accessibility, and repository conventions. Inspect callers for symptom-level fixes where a shared root cause exists.
   - Verify both test coverage and test surface: check that tests cover the reviewed behavior, edge cases, and repeated mistakes visible in history, and that assertions target observable outcomes through the module's public interface rather than private state or internal wiring.
   - Run required and relevant project checks and investigate failures affecting the review.
   - For checks that decide whether a change is safe, use a negative control where practical. In an isolated fixture, introduce one known fault and verify the check rejects it for the intended reason. Pair it with a passing case. Avoid modifying live data or the reviewed checkout. Record what was actually tested and any remaining blind spot.
   - Trace the claim through the public result. If both sides share code or rely on a digest, test whether the check detects an incorrect public result with unchanged underlying evidence. For cleanup, verify the resource itself when possible. A missing registry entry alone cannot prove termination.

4. **Check architecture, module depth, and simplicity** (`Architecture & Depth`).
   - **Gate and mandatory load**: When this track is active, skip `references/architecture.md` only for isolated mechanical changes with no structural, dependency, or test-surface impact (such as pure copy/docs, formatting, version bumps, or literal constant tweaks), recording `Architecture & Depth: Not applicable`. For all other active reviews, read [references/architecture.md](references/architecture.md) in this session before evaluating architecture.
   - **Audit**: Apply the reference's vocabulary, hotspot-churn weighting (for broad refactoring prioritization only, never to skip correctness or security defects), domain/ADR rules, friction signals (including inverted dependency direction and circular dependencies), four-outcome deletion test, seam/adapter discipline, dependency categories, and interface-level test rules. Also check for duplicate repository functionality, custom standard-library or native-platform reimplementations, avoidable dependencies, speculative abstractions or configuration, and `DEBT:` markers missing `CEILING:` or objective `REVISIT_WHEN:`, with reached triggers, or masking unjustified shortcuts (list valid markers only when requested).

5. **Check dead and obsolete code** (`Dead Code`).
   - When this track is active, identify unused code, configuration, dependencies, obsolete or unreachable paths, and shallow-module unit tests superseded by interface-level tests.
   - Verify safe removal against callers, runtime registration, dynamic loading, and supported external consumers; missing static references alone are insufficient.

6. **Check performance, memory, and resource usage** (`Performance`).
   - When this track is active, follow frequent paths, growing inputs, I/O boundaries, and resource lifetimes for unnecessary work, scaling problems, blocking, excessive allocation, and leaks.
   - Establish impact with code evidence or measurements; do not invent savings estimates.

7. **Check UI animations and motion craft** (`UI Motion`, conditional).
   - **Gate**: When this track is active, trigger if the scope touches an explicit animation review request or any animated UI signal, including:
     - CSS `transition`, `animation`, `@keyframes`, `@starting-style`, `@view-transition`, `animation-timeline`, `scroll-behavior: smooth`, `prefers-reduced-motion`, or animated `transform`/`opacity`/`clip-path` and `:hover`/`:active` visual transforms;
     - Utility-class motion (`transition-*`, `duration-*`, `ease-*`, `animate-*`, `fade-in-*`, `zoom-in-*`, `slide-in-*`, `motion-reduce:*`, `motion-safe:*`, or state-variant `scale-*`/`translate-*` rather than static positioning);
     - JS or framework motion (WAAPI `.animate()`, `startViewTransition`, `<ViewTransition>`, Vue/Headless UI `<Transition>`, Svelte `transition:`/`in:`/`out:`, Motion / Framer Motion, React Spring, GSAP, `requestAnimationFrame` motion, swipe/drag gesture handlers);
     - Animated entering/exiting UI overlays or disclosures (`data-[state=open|closed]`, `data-[starting-style]`, `data-[ending-style]`, animated modals, drawers, sheets, popovers, dropdowns, menus, tooltips, toasts, accordions, tabs).
     Otherwise skip without loading the reference and record `UI Motion: Not applicable`.
   - **Mandatory load and audit**: When triggered, read [references/animations.md](references/animations.md) in this session before evaluating motion. Audit existing or introduced motion against all sections of that reference (purpose/frequency, curves, duration budgets and spring/modal/toast exemptions, physicality/origin, unmount-safe interruptibility, GPU compositing/gestures/accessibility with project-level config checks, escalation triggers, and the 1-9 remedial order), pulling exact replacement values from it without demanding new animation on intentionally static UI.

8. **Validate, calibrate, and consolidate findings.**
   - Report all actionable, evidence-backed issues within scope regardless of severity or correction size. Architecture, module-depth, motion-craft, maintenance, and dead-code issues qualify even when behavior is correct and tests pass.
   - Exclude stylistic preferences and speculation; include tool-detected failures only when material to the review.
   - Line count is not a quality metric. Do not flag necessary validation, error handling, security, accessibility, interface-level tests, deep modules that pass the deletion test, or justified multi-adapter seams as bloat. Dependencies are justified when they materially improve correctness, security, interoperability, or maintenance.
   - Merge findings only when they share both the root cause and the fix. Give separate rows to issues that can be fixed, verified or closed independently. Apply this rule to shallow-module clusters and related `DEBT:` issues too.

9. **Report findings, verdict, and coverage directly in the reply as Markdown tables.**
   - Use one sequence of unique integers for the entire reply. Start the first table row at 1 in the `#` column and increment by 1 for every data row across all tables. Keep headings unnumbered. Treat a follow-up such as “change 12” as referring to row 12 of the latest report.
   - Use one row per finding in severity order (`# | Severity | Location | Finding and impact | Recommended fix`). When there are no findings, go straight to the verdict and coverage table.
   - **Pre-report invariant**: Never write the report until every triggered local reference (`references/architecture.md`, `references/animations.md`) for an active track has been read in the current session.
   - **Calibrate severity** by user impact, exposure to the triggering conditions and recoverability. Use the examples below as starting points. State what triggers the failure, who is affected and whether recovery is possible. Keep rare but credible irreversible harm visible. Distinguish a demonstrated defect from a gap in its tests.
   - **Severity and findings**: Order findings by severity with practical impact, concrete code or reference evidence, an exact `file:line` reference, and a root-cause correction:
     - `P0` (critical): credible severe security impact, irreversible data loss or corruption, or a core flow unavailable without a practical workaround.
     - `P1` (high): materially wrong results on a supported path, broken trust-boundary validation, high-risk coupling or leaked invariants, severe main-thread layout thrash under load, animation on keyboard/`100+/day` actions, or `ease-in`/`scale(0)` feel-breaking UI regressions.
     - `P2` (medium): shallow module or single-adapter indirection failing the deletion test, inverted dependency direction, recoverable behavior defects, missing test coverage or brittle internal-state tests, missing reduced-motion/hover gating or duration/origin violations, dead code, avoidable performance cost, or invalid `DEBT:` markers.
     - `P3` (low): minor local simplification, redundant shallow test cleanup after deepening, or subtle motion cohesion/stagger tuning.
     Prefer smaller changes when equally effective; recommend substantial module deepening or redesign when warranted and explain trade-offs (seam placement, dependency strategy, test surface).
   - **Specialist presentation**:
     - **UI motion findings**: Include a compact `# | Location | Before | After | Why` summary table citing exact values from [references/animations.md](references/animations.md). Keep the main findings table focused on severity, UX/frame-budget impact, and root-cause grouping.
     - **Multi-module deepening findings**: State recommendation strength (`Strong` or `Worth exploring`, backed by concrete friction), dependency category (`in-process`, `local-substitutable`, `ports & adapters`, or `mock`), and how interface-level tests replace shallow tests; add a compact before/after Mermaid diagram when graph relationships clarify tangled seams, and highlight the top deepening candidate in architecture audits.
   - **Verdict and coverage**: Do not approve change reviews when findings remain or when required checks or applicable tracks were unverified or skipped; in focused reviews with zero findings, scope approval strictly to the reviewed track(s). End with a `# | Scope | Result | Evidence or blocker` table. Put the overall verdict first, followed by one row per track (`Behavior & Safety`, `Architecture & Depth`, `Dead Code`, `Performance`, `UI Motion`) using `No findings`, `N findings`, `Not applicable`, `Skipped (out of focus)` (with incidental count if any), or `Unverified: <external blocker>` (for external blockers such as unrunnable checks or missing build tools; append `(checks unverified: <blocker>)` when static review completed without dynamic checks).
