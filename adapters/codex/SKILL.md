---
name: promptforge-optimizer
description: Optimize messy, vague, or token-bloated user prompts into structured, high-signal Codex instructions using PromptForge before executing tasks.
---

# PromptForge Optimizer for Codex

Use this skill whenever a user prompt is ambiguous, rambling, poorly structured, or likely to waste context tokens on false starts.

## Workflow

1. **Optimize before executing**:
   - **Preferred (MCP)**: Call `optimize_prompt` on the `promptforge` MCP server with:
     - `prompt`: the raw user request
     - `target`: `"codex"`
     - `compression`: `"balanced"` (use `"compact"` for tight token budgets)
   - **Fallback (CLI)**:
     ```bash
     promptforge optimize --target codex --json "<raw prompt>"
     ```
2. **Inspect the result**:
   - Use the returned `optimizedPrompt` as your working specification.
   - Adopt the suggested `persona` and respect any extracted `constraints` and `acceptanceCriteria`.
   - If critical ambiguities remain that cannot be resolved from the codebase, ask the user a single concise set of clarifying questions before making edits.
3. **Execute with minimal token waste**:
   - Follow the optimized specification directly.
   - Avoid restating the prompt or writing long preambles.
