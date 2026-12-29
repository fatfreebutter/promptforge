import { optimizePrompt } from './core/index.mjs';
import { guardPrompt } from './core/guard.mjs';
import { benchmarkPrompts } from './core/bench.mjs';

const $ = id => document.getElementById(id);
function compare() {
  const output = $('demo-report'); output.replaceChildren();
  try {
    const original = $('demo-original').value.trim(); const candidate = $('demo-candidate').value.trim();
    if (!original || !candidate) throw new Error('Enter both prompts to compare.');
    const result = guardPrompt(original, candidate);
    $('demo-status').textContent = `${result.verdict.toUpperCase()} · ${result.summary.preserved}/${result.summary.total} checks preserved`;
    for (const check of result.checks) {
      const card = document.createElement('div'); card.className = `v2-check${check.status === 'preserved' ? ' good' : ''}`;
      const title = document.createElement('strong'); title.textContent = `${check.status.toUpperCase()} — ${check.original || check.candidate || check.kind}`;
      const note = document.createElement('span'); note.textContent = check.reason;
      card.append(title, note); output.append(card);
    }
  } catch (error) { $('demo-status').textContent = error.message; }
}
$('demo-compare').addEventListener('click', compare);
for (const id of ['demo-original','demo-candidate']) $(id).addEventListener('input', () => { $('demo-report').replaceChildren(); $('demo-status').textContent = 'Text changed; compare again.'; });
$('demo-optimize').addEventListener('click', async () => {
  try {
    const original = $('demo-original').value.trim(); if (!original) throw new Error('Enter an original task.');
    const data = await optimizePrompt(original, { target:'codex', compression:'compact', useLlm:false }); $('demo-candidate').value = data.optimizedPrompt; compare();
  } catch (error) { $('demo-status').textContent = error.message; }
});
$('benchmark-run').addEventListener('click', async () => {
  $('benchmark-run').disabled = true;
  try {
    const result = await benchmarkPrompts(); const s = result.summary;
    $('benchmark-summary').textContent = `${s.cases} fixture cases\n${s.originalEstimatedTokens} → ${s.optimizedEstimatedTokens} estimated tokens\n${s.preserved}/${s.requiredChecks} literal requirements preserved\n${s.forbiddenAdded} prohibited literals newly present\nGuarded: ${s.guardedEstimatedTokens} estimated tokens, ${s.guardedPreserved}/${s.requiredChecks} preserved, ${s.guardedFallbacks}/${s.cases} original fallbacks`;
  } catch (error) { $('benchmark-summary').textContent = error.message; }
  finally { $('benchmark-run').disabled = false; }
});
compare();
