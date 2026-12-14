---
description: Optimize a messy, ambiguous, or bloated prompt into a high-signal Claude Code prompt before executing it.
argument-hint: <raw prompt>
---

# /optimize — PromptForge Optimizer for Claude Code

Transform `$ARGUMENTS` into a crisp, high-signal, token-efficient prompt before taking action.

## Steps

1. **Optimize the prompt**:
   - **Preferred (MCP)**: Call the `promptforge` MCP tool `optimize_prompt` with:
     - `prompt`: `$ARGUMENTS`
     - `target`: `"claude"`
     - `compression`: `"balanced"` (or `"compact"` if the user asks for minimal tokens)
   - **Fallback (CLI)**: If the MCP server is unavailable, run:
     ```bash
     promptforge optimize --target claude --json "$ARGUMENTS"
     ```
2. **Adopt the optimized framing**:
   - Read the returned `optimizedPrompt` (and `persona` / `constraints` / `acceptanceCriteria` if present).
   - Do **not** repeat the raw prompt or verbose meta-commentary back to the user.
   - If the optimizer flags critical missing context (`ambiguities` / `clarifyingQuestions`) that makes execution unsafe or impossible, ask only those concise questions before editing files.
3. **Execute cleanly**:
   - Follow the optimized prompt directly, keeping tool calls focused and output token-efficient.
