# AI

Reusable AI agent skills and plugins for Claude Code, Codex, and Antigravity.

## Agent Skills

General-purpose skills for compatible AI agents, following the [Agent Skills specification](https://agentskills.io/specification.md) and [skill creation best practices](https://agentskills.io/skill-creation/best-practices).

- [**code-review**](skills/code-review/SKILL.md) - Review code changes or repositories for correctness, security, architecture and module depth, UI animations and motion, performance, maintainability, dead code, unnecessary complexity, and technical debt
- [**create-changelog**](skills/create-changelog/SKILL.md) - Generate changelog entries from Git history following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
- [**create-git-commit**](skills/create-git-commit/SKILL.md) - Create Git commits using the repository's existing commit style
- [**improve-agent-experience**](skills/improve-agent-experience/SKILL.md) - Review, design, and improve Agent Experience (AX) across CLIs, HTTP/RPC APIs, services, MCP/tool servers, SDKs, and internal agent pipelines
- [**review-and-fix**](skills/review-and-fix/SKILL.md) - Automatically catch and fix bugs your coding agent missed without turning a small change into a rewrite. [Workflow](#review-and-fix-workflow)

---

## Agent Instructions

[AGENTS.md](AGENTS.md) contains this repository's communication, coding, and validation rules. To reuse them, choose a scope below. Merge the rules you want into the existing file, or create it if needed. Start a new CLI session in your project to use the rules.

| CLI | For all your projects | For one repository |
| --- | --- | --- |
| Codex | `~/.codex/AGENTS.md` (or `$CODEX_HOME/AGENTS.md` with a custom home) | Put `AGENTS.md` at the repository root. Codex loads it after your global rules. [Codex guide](https://developers.openai.com/codex/guides/agents-md) |
| Claude Code | `~/.claude/CLAUDE.md` | Keep shared rules in `AGENTS.md` and add a line containing `@AGENTS.md` to the adjacent `CLAUDE.md`, as in [this repository](CLAUDE.md). [Claude Code guide](https://code.claude.com/docs/en/memory) |
| Antigravity CLI (`agy`) | `~/.gemini/AGENTS.md` or `~/.gemini/GEMINI.md` | Use either `AGENTS.md` or `GEMINI.md` at the repository root. Both filenames are recognized directly. [Antigravity guide](https://antigravity.google/docs/rules/?tab=cli) |

Claude Code v2.1.277 and later can also read a project's `AGENTS.md` directly. By default, this fallback applies when the working directory and its ancestors contain none of `CLAUDE.md`, `.claude/CLAUDE.md`, or `CLAUDE.local.md`. [Claude Code discovery rules](https://code.claude.com/docs/en/memory#when-claude-code-reads-agentsmd)

## Plugin Installation

### Codex

Add marketplace:

```bash
codex plugin marketplace add nonoroazoro/ai
```

Install plugins:

```bash
codex plugin add plugins@plugins
```

### Claude Code

Add marketplace:

```bash
/plugin marketplace add nonoroazoro/ai
```

Install plugins:

```bash
/plugin
```

### Antigravity

Install plugins:

```bash
agy plugin install https://github.com/nonoroazoro/ai
```

---

## Claude Code Plugins

### Coding

- [**improve-agent-experience**](skills/improve-agent-experience/SKILL.md) - Review, design, and improve Agent Experience (AX) across CLIs, HTTP/RPC APIs, services, MCP/tool servers, SDKs, and internal agent pipelines

### Git

- [**code-review**](skills/code-review/SKILL.md) - Review code changes or repositories for correctness, security, architecture and module depth, UI animations and motion, performance, maintainability, dead code, unnecessary complexity, and technical debt
- [**create-changelog**](skills/create-changelog/SKILL.md) - Generate changelog entries from Git history following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
- [**create-git-commit**](skills/create-git-commit/SKILL.md) - Create Git commits using the repository's existing commit style
- [**review-and-fix**](skills/review-and-fix/SKILL.md) - Automatically catch and fix bugs your coding agent missed without turning a small change into a rewrite. [Workflow](#review-and-fix-workflow)

### Archive

- [**figma-to-code**](plugins/skills/figma-to-code) - Figma design to frontend code, `Agent Teams` version
- [**figma-to-code-subagents**](plugins/skills/figma-to-code-subagents) - Figma design to frontend code, `Subagents` version

---

## Appendix

### Review and Fix Workflow

Each round, two independent reviewers examine the full diff without prior context: one fresh read-only subagent from the active agent and one different installed CLI (or a second fresh subagent when none is available). The original agent checks both reports against your requirements and design decisions.

```mermaid
flowchart TD
    Start["Start fresh parallel reviews"] --> First["Reviewer 1 (Fresh subagent)"]
    Start --> Second["Reviewer 2 (Other CLI or 2nd subagent)"]
    First -->|Report| Decide["Original agent evaluates both reports<br/>and defers unrelated, non-blocking work"]
    Second -->|Report| Decide
    Decide -->|Uncertainty, wider scope or serious dependency risk| Ask["Pause for your decision"]
    Ask -->|Apply your decision| Fixes{"Any approved fixes?"}
    Ask -->|Blocked| Stop["Report unresolved issues"]
    Decide -->|Decisions settled| Fixes
    Fixes -->|Yes| Fix["Apply and verify fixes"]
    Fix -->|Passed with rounds remaining| Start
    Fix -->|Blocked or round limit reached| Stop
    Fixes -->|No| Verify{"Does the change meet the requirements?"}
    Verify -->|Yes| Done["Converged"]
    Verify -->|No| Stop
```
