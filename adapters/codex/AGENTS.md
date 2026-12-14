# PromptForge Auto-Optimization Rules (Codex)

When the user's request is vague, under-specified, noisy, or overly wordy:

1. Run PromptForge **before** exploring the repository or editing files:
   - Use the `promptforge` MCP tool `optimize_prompt` with `target: "codex"`, OR
   - Run `promptforge optimize --target codex "<raw prompt>"`.
2. Execute against the optimized prompt's objective, constraints, and acceptance criteria.
3. Keep responses concise and avoid repeating the original raw prompt.
