<div align="center">

# PromptForge

**Turn messy, ambiguous prompts into token-saving, expert-framed instructions—before your coding agent wastes context on false starts.**

**Zero Dependencies · Offline-First · MCP Server · Apple-Grade Landing Page + Studio**

[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-111827?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-0-10b981?style=flat-square)](#security--safety-guarantee)
[![Offline-First](https://img.shields.io/badge/mode-offline--first-0ea5e9?style=flat-square)](#security--safety-guarantee)
[![License: MIT](https://img.shields.io/badge/license-MIT-6366f1?style=flat-square)](./package.json)

</div>

---

PromptForge is a universal, zero-dependency prompt optimizer built for **Claude Code**, **Codex**, **Antigravity**, and **Cursor**. It runs locally via CLI, an interactive Web Studio, or a stdio MCP server.

## Why PromptForge?

Coding agents perform dramatically better—and burn far fewer tokens—when given clear intent, constraints, and acceptance criteria on turn one.

- **Cuts token usage & follow-up turns**: Strips conversational filler, repetition, and noise (`compact`, `balanced`, and `detailed` compression modes) so agents spend context on code, not guesswork.
- **Identifies the real problem**: Parses messy, rushed, or near-gibberish prompts to extract core intent, deliverables, constraints, and tech stack automatically.
- **Applies senior/expert personas**: Matches your request to one of 8 domain-tuned personas (e.g., Staff Systems Engineer, Security Reviewer, Frontend Architect) or lets you override with `--persona`.
- **Adapts to your agent**: Formats output specifically for `universal`, `claude`, `codex`, `antigravity`, or `cursor`.

<details>
<summary><strong>See a before &amp; after example</strong></summary>

**Raw prompt (41 words):**
> "hey so our node api is kinda slow on /users and i think its doing n+1 queries or something in the controller, can u check it out and fix it without breaking the response shape and maybe add a test"

**Optimized (`--target claude --compression balanced`):**
```markdown
Role: Staff Backend Performance Engineer
Objective: Eliminate N+1 database queries in the `/users` endpoint while preserving the exact HTTP response schema.
Constraints:
- Do not alter response field names, types, or pagination shape.
- Keep changes scoped to the `/users` controller/repository path.
Acceptance Criteria:
- Query count for `/users` is constant (O(1)) regardless of user count.
- Regression test verifies both query efficiency and response schema.
```

</details>

---

## Security & Safety Guarantee

PromptForge is engineered to be safe to run on proprietary codebases and developer machines:

| Guarantee | Details |
| :--- | :--- |
| **Zero npm dependencies** | Pure Node.js (`>=20.0.0`) ESM. No third-party packages, no `node_modules` supply-chain surface. |
| **100% local & offline by default** | All analysis, persona matching, and compression run locally on your CPU. No telemetry, no background network calls. |
| **Localhost-only server** | `promptforge serve` binds strictly to `127.0.0.1`, enforces a static route allowlist, caps request bodies at 1 MB, and sets `X-Content-Type-Options: nosniff`. |
| **Non-destructive installer** | `./install.sh --dry-run` previews every change. Existing MCP configurations are never overwritten. |
| **24-test suite (6 security tests)** | Verified against DOM XSS sinks, static route/body-cap bypasses, prototype pollution, ReDoS (50 KB adversarial input), CLI shell-injection payloads, and malformed MCP JSON-RPC. |

---

## Quick Start

### 1. Clone

```bash
git clone https://github.com/fatfreebutter/promptforge.git
cd promptforge
```

### 2. Landing Page + Web Studio

Start the local server (binds to `127.0.0.1:4173` by default):

```bash
node ./bin/promptforge.mjs serve
```

- **Landing Page:** `http://127.0.0.1:4173` — Overview, benchmarks, and quick-start walkthrough.
- **Interactive Studio:** `http://127.0.0.1:4173/studio` — Live prompt editor with target dialect switching, persona selector, compression levels, and token-savings metrics.

### 3. CLI Usage

Run directly with Node or link globally via `npm link`:

```bash
# Optimize a messy prompt
node ./bin/promptforge.mjs optimize "hey can u pls look at the auth bug in login and maybe fix it so tokens dont expire too fast also add tests"

# Target a specific agent with compact compression and copy to clipboard
node ./bin/promptforge.mjs optimize --target claude --compression compact --copy "refactor db layer to stop leaking connections"

# Pipe from stdin and get structured JSON
echo "fix the race condition in webhook worker" | node ./bin/promptforge.mjs optimize --target codex --json

# Analyze intent, constraints, tech stack, and stripped noise without rewriting
node ./bin/promptforge.mjs analyze "our react checkout modal flickers on mobile safari pls fix without touching stripe logic"

# List all 8 built-in expert personas
node ./bin/promptforge.mjs personas
```

### 4. Multi-Agent Install & MCP Server

Install slash commands, skills, rules, and link the `promptforge` CLI across all supported agents in one command:

```bash
# Preview every file that will be created (no changes written)
./install.sh --all --dry-run

# Install for Claude Code, Codex, Antigravity, and Cursor + link CLI
./install.sh --all

# Or install selectively
./install.sh --claude --cursor
```

#### Installed Adapters & MCP Config Locations

| Agent | Installed File | MCP Config Location |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/commands/optimize.md` (`/optimize` command) | `~/.claude.json` or `.mcp.json` |
| **Codex** | `~/.codex/skills/promptforge/SKILL.md` | `~/.codex/config.toml` |
| **Antigravity** | `~/.agents/skills/promptforge/SKILL.md` | `~/.gemini/antigravity/mcp_config.json` |
| **Cursor** | `.cursor/rules/promptforge.mdc` (or `~/.cursor/rules/promptforge.mdc`) | `~/.cursor/mcp.json` |

`install.sh` prints the exact MCP server snippet for each selected agent so you can merge it cleanly without clobbering existing servers. Ready-to-copy snippets are also in `adapters/claude-code/mcp.json`, `adapters/cursor/mcp.json`, and `adapters/codex/AGENTS.md`.

#### Running the MCP Server Standalone (stdio JSON-RPC 2.0)

```bash
node ./src/mcp/server.mjs
```

Exposed MCP tools:
- `optimize_prompt` (`prompt`, `target`, `persona`, `compression`)
- `analyze_prompt` (`prompt`)
- `list_personas`

---

## Verification

Run the full 24-test suite (core engine, CLI, MCP stdio server, web server, and 6 dedicated security tests):

```bash
npm test
```

---

## Architecture

```text
promptforge/
├── bin/
│   └── promptforge.mjs   # CLI entrypoint (optimize, analyze, personas, serve, mcp)
├── src/
│   ├── core/             # Intent extraction, noise stripping, persona matching & formatters
│   ├── mcp/
│   │   └── server.mjs    # Zero-dependency JSON-RPC 2.0 MCP stdio server
│   └── web/              # Localhost-only Web Studio & Landing Page server
├── adapters/
│   ├── claude-code/      # /optimize slash command + MCP snippet
│   ├── codex/            # Codex SKILL.md + AGENTS.md snippet
│   ├── antigravity/      # Antigravity SKILL.md
│   └── cursor/           # Cursor .mdc rule + MCP snippet
├── tests/                # 24 unit, integration, and security tests
├── install.sh            # Idempotent, dry-run-capable multi-agent installer
└── package.json
```

## License

[MIT](./package.json)
