# Architecture and Module Depth Reference

Use this reference for all active, non-mechanical code reviews and architecture audits. The goal is **leverage** for callers, **locality** for maintainers, interface-level testability, and navigability.

## Core Vocabulary

Use consistent architectural terms in findings and redesign proposals:

- **Module**: Any unit with an external interface and an implementation (a function, class, file, package, or vertical slice).
- **Interface**: Everything a caller must learn to use the module safely: type signature, invariants, call-order constraints, error modes, required configuration, and performance characteristics.
- **Implementation**: Internal code hidden behind the module's interface.
- **Depth**: Capability exercised per unit of interface a caller or test must learn (leverage at the interface, not implementation-to-interface line count).
  - **Deep module**: Small interface hiding substantial policy, orchestration, and edge cases.
  - **Shallow module**: Interface nearly as complex as its implementation.
- **Seam**: Place where an interface lives so behavior can vary without editing callers. Distinct from **internal seams** kept private to a module's implementation.
- **Adapter**: Concrete implementation satisfying an interface at a seam (describes role at the seam, such as an HTTP transport adapter vs. an in-memory test fake).
- **Leverage**: Capability callers and tests gain per unit of interface learned; one deep module pays off across `N` call sites and `M` tests.
- **Locality**: Concentration of domain rules, edits, bugs, and verification inside one module rather than scattered across callers.

## Scoping and Domain Grounding

1. **Weight active hotspots for refactoring (YAGNI)**:
   - Deepening pays off where future changes land. In repository or broad directory audits without a narrow target path, inspect file-level commit churn (`git log --no-merges --format=format: --name-only -n 100` or `git log --no-merges --stat -n 50`) to focus architectural deepening effort on frequently modified paths first, widening when churn is evenly distributed.
   - Use churn weighting only to prioritize structural refactoring; never skip correctness, security, or dead-code defects in low-churn files within the selected scope. Avoid proposing disruptive structural refactors in stable, untouched code without concrete defects or coupling risk.
2. **Ground in domain language (`GLOSSARY.md`, `GLOSSARY-MAP.md`)**:
   - When a glossary exists, name modules, interfaces, and seams with its canonical domain nouns rather than generic technical labels.
   - Flag terminology drift where code identifiers or behavior contradict the documented domain model.
3. **Respect Architecture Decision Records (`docs/adr/`)**:
   - Do not re-litigate settled ADRs for theoretical cleanliness.
   - Surface a refactor that contradicts an ADR only when concrete friction in the code justifies reopening the decision, and state explicitly which ADR conflicts and why.

## Architectural Friction Signals

Look for concrete friction while tracing flows across modules:

- **Concept fragmentation**: Understanding or changing one domain rule requires hopping across many shallow module interfaces or pass-through layers (distinct from cohesive one-type-per-file organization hidden behind a single deep module interface).
- **Pass-through shallowness**: Semantic-free wrappers, managers, or layers whose interface mirrors downstream signatures without hiding policy, validation, or invariants.
- **Inverted or cyclic dependency direction**: Core domain modules importing transport/UI/infrastructure layers, or circular dependencies across modules that force lockstep changes.
- **Speculative abstractions**: Unused extension hooks, over-parameterized generics, or premature configurability not tied to current requirements.
- **Lost locality from over-extraction**: Pure helpers extracted solely for isolated unit tests while real bugs live in untested caller ordering and wiring.
- **Seam leakage**: Callers or peers depend on internal data shapes, storage schemas, execution order, or transport details behind another module's seam.
- **Duplicated sources of truth**: Domain invariants, state transitions, or configuration defaults repeated across multiple modules that must change in lockstep.
- **Hard-to-test construction**: Modules instantiate concrete external dependencies internally or rely on hidden side effects instead of explicit inputs and returned results.

## Filtering Heuristics

### 1. The Deletion Test

Apply this four-outcome test before flagging an abstraction as shallow or proposing a merge:

- **Complexity vanishes** (single module deleted): Ceremony disappears with no caller burden -> flag as unnecessary pass-through indirection; delete or inline it.
- **Complexity scatters across `N` callers** (single module deleted): Hidden invariants, error handling, or policy spill out into callers -> **the module earns its keep; keep it**.
- **Caller complexity concentrates** (cluster of shallow modules merged): Scattered caller orchestration collapses behind one smaller interface -> flag as a deepening opportunity.
- **Complexity merely shifts**: Deleting or merging leaves total interface complexity unchanged in a new place -> do not flag.

### 2. Seam Discipline

- **Use adapter count as a prompt to inspect the boundary.** Apply the deletion test even with a single implementation. Keep a boundary that isolates protocol details, ownership, failure handling or a framework contract. Flag indirection only when removing it simplifies the system without spreading those responsibilities. A second implementation alone does not establish depth.
- **Keep internal seams private**: A deep module may use internal seams for its own structure, but do not widen its external interface solely to expose internal collaborators to tests.

## Dependency Categories and Deepening Strategy

Classify a candidate module cluster's dependencies to recommend the right target shape and test setup:

| Category | Characteristics | Deepening & Testing Strategy |
| --- | --- | --- |
| `in-process` | Pure computation or in-memory state, no I/O | Merge shallow modules directly; test observable outcomes through the deepened interface with zero adapters. |
| `local-substitutable` | Has an engine-faithful fast local stand-in (PGLite for Postgres, in-memory SQLite for SQLite, local emulator, in-memory FS) | Deepen behind one module interface; run the local stand-in in tests and keep the storage seam internal. |
| `ports & adapters` | Team-owned remote boundary (microservice, internal HTTP/gRPC/queue) | Keep domain logic in one deep module; define a narrow port at the seam with a transport adapter in production and an in-memory adapter in tests. |
| `mock` | True third-party external system (Stripe, Twilio, OAuth provider) | Inject a narrow domain-shaped port at the seam; provide a fake or mock adapter in tests. |

## Testing Strategy: Replace, Don't Layer

- **The interface is the test surface**: Callers and tests cross the same external interface and assert observable behavior, allowing internal refactors without rewriting tests.
- **Flag tests reaching past the interface**: Report brittle tests that mock internal helpers, inspect private state, or lock in shallow call sequences.
- **Replace superseded unit tests**: When recommending that shallow modules be merged into a deep module, specify deleting redundant shallow-module unit tests once interface-level tests cover the behavior.

## Framing Redesign Proposals

- **Design It Twice for non-obvious interfaces**: When recommending a non-trivial module deepening where multiple shapes are plausible, evaluate at least two distinct interface designs (for example, minimal 1-3 entry-point high-leverage interface vs. common-caller ergonomic interface vs. port-injected seam) across **depth**, **locality**, and **seam placement**, then recommend the strongest option or hybrid.
- **Audit prioritization**: When reporting multiple evidence-backed deepening candidates in an architecture audit, tag each with recommendation strength (`Strong` or `Worth exploring`) and dependency category, use a compact before/after Mermaid diagram only when graph relationships clarify tangled seams, and identify the single highest-leverage candidate to tackle first.
