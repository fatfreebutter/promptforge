---
name: promptforge
description: Optimize ambiguous, messy, or bloated prompts into high-signal, expert-framed Antigravity instructions before burning context tokens.
---

# PromptForge Skill for Antigravity

Invoke this skill before acting on vague, rambling, or poorly structured prompts—or whenever the user explicitly asks to optimize/refine a prompt.

## Instructions

1. **Optimize First**:
   - **Preferred (MCP)**: Call `optimize_prompt` from the `promptforge` MCP server:
     - `prompt`: the raw user prompt
     - `target`: `"antigravity"`
     - `compression`: `"balanced"` (or `"compact"` when minimizing token usage)
   - **Fallback (CLI)**:
     ```bash
     promptforge optimize --target antigravity --json "<raw prompt>"
     ```
2. **Apply the Output**:
   - Adopt the returned `optimizedPrompt` and expert `persona`.
   - Use `analyze_prompt` if you only need diagnostics (ambiguity score, bloat, token savings estimate) without rewriting.
   - If the optimizer identifies blocking ambiguities, clarify them concisely before running expensive multi-file searches or edits.
3. **Preserve Context Budget**:
   - Do not echo the unoptimized prompt back to the user.
   - Proceed directly with the high-signal plan.
