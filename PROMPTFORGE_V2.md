# PromptForge 2.0 preview — release design

One local-first developer toolkit, not four unrelated projects. Keep the existing deterministic optimizer compatible and ship additions as opt-in modules:

| Module | Entry point | Evidence and limits |
| --- | --- | --- |
| Optimize | `promptforge optimize` | Existing heuristic text transform; token counts and follow-up estimates are not provider usage. |
| Guard | `promptforge guard` | Source-vs-candidate checks for explicit requirements, negative constraints and salient details. Findings are heuristic; a pass is not semantic proof. |
| Relay | `promptforge relay` | A versioned, bounded, user-entered task capsule. Does not recover native sessions, read credentials or launch agents. Evidence is not independently verified. |
| Bench | `promptforge bench` | Runs the actual optimizer on synthetic cases with opt-in literal criteria and estimated token counts. Reports expansions and omissions, not coding-task success. |

## Preview scope

- CLI, MCP and Web Studio share browser-compatible core modules. No dependencies or network calls in the default browser experience.
- Browser-local Studio works on static GitHub Pages as well as local server. Landing page uses actual Guard and Bench output; no unverified percentage claims.
- Relay v1 is a portable JSON format; Guard and Bench v1 structured outputs are separate explicitly versioned records. Avoid coupling user text with any execution authority.
- No automatic rewriting of original constraints after a Guard warning, no code execution, no model credentials in the UI, no merging or publishing the branch automatically.

## Release gates beyond the preview

1. Improve compiler precision and compare outputs against the published fixtures. Add negative controls and held-out examples. Explain any parser shortcomings; never optimize only for literal scores.
2. Add end-to-end isolated coding tasks with independently authored acceptance tests, randomized paired comparison against raw and compiled prompts, and provider token/time attribution. Explicitly opt into real model use and budgets; do not infer task success from a clean prompt diff.
3. Add optional reviewed task manifests and evidence verification (Git commit hashes, paths, test results) to Relay. Do not copy native conversation logs or hidden state without explicit supported export and consent.
4. Exercise CLI and MCP in CI on Linux/macOS, document API stability, test browser/Pages on a mobile viewport and desktop, improve accessibility and error handling.
5. Release only after independent review, clean installation, tests and documented results. Recruiter demo: one minute, show a real failed check and the improvement, not vanity metrics.
