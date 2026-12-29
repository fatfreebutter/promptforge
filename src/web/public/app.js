import { optimizePrompt, listPersonas } from './core/index.mjs';
import { estimateTokens } from './core/analyzer.mjs';
import { guardPrompt } from './core/guard.mjs';
import { optimizeGuardedPrompt } from './core/guarded.mjs';
import { createRelayCapsule, renderRelayCapsule } from './core/relay.mjs';
import { benchmarkPrompts } from './core/bench.mjs';

const PRESETS = {
  messy_app:
    "Hey um basically I really need you to like build a super fast personal finance dashboard web app in React and TypeScript with Tailwind CSS, please don't use any heavy charting libraries, make sure it's accessible and dark mode first, needs a CSV bank transaction importer, spending breakdown by category, and unit tests for the parser, thanks so much!",
  vague_bug:
    "uhh so our Node.js Express API keeps randomly crashing with 500 errors when users upload big JSON payloads to /api/import, I think maybe PostgreSQL connection pool is timing out or something?? Can you please debug why it's failing, fix the memory leak / pool issue, and add an integration test so it doesn't happen again. Don't break existing auth middleware.",
  brand_copy:
    "okay so we're launching a new privacy-first local AI note-taking app called VaultNote and we kinda need like a punchy landing page hero headline, 3 value prop bullets, and a short Product Hunt launch blurb. Keep the tone sharp and developer-friendly, no cheesy buzzwords like revolutionary or game-changing please!",
};

const els = {
  targetSelect: document.getElementById('target-select'),
  personaSelect: document.getElementById('persona-select'),
  compressionSelect: document.getElementById('compression-select'),
  agentBadges: Array.from(document.querySelectorAll('.agent-badge')),
  presetButtons: Array.from(document.querySelectorAll('.preset-btn')),
  rawPrompt: document.getElementById('raw-prompt'),
  rawTokenEstimate: document.getElementById('raw-token-estimate'),
  optimizeBtn: document.getElementById('optimize-btn'),
  clearBtn: document.getElementById('clear-btn'),
  copyBtn: document.getElementById('copy-btn'),
  copyBtnLabel: document.getElementById('copy-btn-label'),
  statusLive: document.getElementById('status-live'),
  detectedPersona: document.getElementById('detected-persona'),
  metricRaw: document.getElementById('metric-raw'),
  metricOptimized: document.getElementById('metric-optimized'),
  metricSaved: document.getElementById('metric-saved'),
  metricFollowups: document.getElementById('metric-followups'),
  optimizedOutput: document.getElementById('optimized-output'),
  auditIntent: document.getElementById('audit-intent'),
  auditDeliverables: document.getElementById('audit-deliverables'),
  auditConstraints: document.getElementById('audit-constraints'),
  auditTech: document.getElementById('audit-tech'),
  auditNoise: document.getElementById('audit-noise'),
};

let lastOptimizedText = '';
let copyResetTimer = null;

function estimateClientTokens(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return estimateTokens(trimmed);
}

function updateRawTokenEstimate() {
  const tokens = estimateClientTokens(els.rawPrompt.value);
  els.rawTokenEstimate.textContent = `~${tokens} ${tokens === 1 ? 'token' : 'tokens'}`;
}

function setStatus(message, tone = 'neutral') {
  els.statusLive.textContent = message;
  els.statusLive.className = 'status-live';
  if (tone === 'error') els.statusLive.classList.add('is-error');
  if (tone === 'success') els.statusLive.classList.add('is-success');
}

function syncAgentBadges(targetValue) {
  for (const badge of els.agentBadges) {
    const isActive = badge.dataset.target === targetValue;
    badge.classList.toggle('is-active', isActive);
    badge.setAttribute('aria-pressed', String(isActive));
  }
}

function renderChipList(container, items, chipClass, emptyLabel) {
  container.replaceChildren();
  if (!Array.isArray(items) || items.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'chip chip-muted';
    empty.textContent = emptyLabel;
    container.appendChild(empty);
    return;
  }

  for (const item of items) {
    const chip = document.createElement('span');
    chip.className = `chip ${chipClass}`;
    chip.textContent = String(item);
    container.appendChild(chip);
  }
}

function renderResult(data) {
  lastOptimizedText = data.optimizedPrompt || '';
  document.getElementById('guard-candidate').value = data.proposedPrompt || lastOptimizedText;
  runGuard();

  els.optimizedOutput.textContent = lastOptimizedText || 'No output generated.';
  els.optimizedOutput.classList.toggle('is-empty', !lastOptimizedText);
  els.copyBtn.disabled = !lastOptimizedText;

  if (data.persona?.title) {
    els.detectedPersona.textContent = data.persona.title;
    els.detectedPersona.hidden = false;
  } else {
    els.detectedPersona.hidden = true;
  }

  const metrics = data.metrics || {};
  els.metricRaw.textContent = metrics.rawTokens ?? '—';
  els.metricOptimized.textContent = metrics.optimizedTokens ?? '—';

  const savedPct = Number(metrics.savingsPercent ?? 0);
  els.metricSaved.classList.remove('metric-accent', 'metric-expanded');
  if (Number.isFinite(savedPct)) {
    if (savedPct >= 0) {
      els.metricSaved.textContent = `${savedPct}%`;
      els.metricSaved.classList.add('metric-accent');
    } else {
      els.metricSaved.textContent = `+${Math.abs(savedPct)}%`;
      els.metricSaved.classList.add('metric-expanded');
    }
  } else {
    els.metricSaved.textContent = '—';
  }

  const followups = metrics.estimatedFollowupsSaved;
  els.metricFollowups.textContent = followups != null ? `~${followups}` : '—';

  const extracted = data.extracted || {};
  if (extracted.intent) {
    els.auditIntent.textContent = extracted.intent;
    els.auditIntent.classList.remove('is-empty');
  } else {
    els.auditIntent.textContent = 'No primary intent extracted.';
    els.auditIntent.classList.add('is-empty');
  }

  renderChipList(els.auditDeliverables, extracted.deliverables, 'chip-deliverable', 'None extracted');
  renderChipList(els.auditConstraints, extracted.constraints, 'chip-constraint', 'None extracted');
  renderChipList(els.auditTech, extracted.techStack, 'chip-tech', 'None detected');
  renderChipList(els.auditNoise, extracted.noiseRemoved, 'chip-noise', 'No filler stripped');
}

function resetOutput() {
  lastOptimizedText = '';
  document.getElementById('guard-candidate').value = '';
  document.getElementById('guard-results').replaceChildren();
  document.getElementById('guard-status').textContent = 'No comparison yet.';
  els.optimizedOutput.textContent = 'Your token-efficient, expert-framed prompt will appear here.';
  els.optimizedOutput.classList.add('is-empty');
  els.copyBtn.disabled = true;
  els.copyBtnLabel.textContent = 'Copy';
  els.detectedPersona.hidden = true;

  els.metricRaw.textContent = '—';
  els.metricOptimized.textContent = '—';
  els.metricSaved.textContent = '—';
  els.metricSaved.classList.remove('metric-expanded');
  els.metricSaved.classList.add('metric-accent');
  els.metricFollowups.textContent = '—';

  els.auditIntent.textContent = 'Waiting for prompt optimization...';
  els.auditIntent.classList.add('is-empty');
  renderChipList(els.auditDeliverables, [], 'chip-deliverable', 'None extracted yet');
  renderChipList(els.auditConstraints, [], 'chip-constraint', 'None extracted yet');
  renderChipList(els.auditTech, [], 'chip-tech', 'None detected');
  renderChipList(els.auditNoise, [], 'chip-noise', 'None stripped yet');
}

async function runOptimize() {
  const prompt = els.rawPrompt.value.trim();
  if (!prompt) {
    setStatus('Enter a prompt or choose a sample preset first.', 'error');
    els.rawPrompt.focus();
    return;
  }

  els.optimizeBtn.disabled = true;
  setStatus('Optimizing prompt...');

  try {
    const optimizer = document.getElementById('guarded-toggle').checked ? optimizeGuardedPrompt : optimizePrompt;
    const data = await optimizer(prompt, {
      target: els.targetSelect.value,
      persona: els.personaSelect.value || undefined,
      compression: els.compressionSelect.value,
      useLlm: false,
    });

    renderResult(data);
    const personaName = data.persona?.title || 'Expert';
    setStatus(data.gate?.decision === 'original' ? `Guarded fallback: original kept. ${data.gate.reasons.join(' ')}` : `Compiled for ${data.target} using ${personaName}.`, 'success');
  } catch (err) {
    setStatus(err.message || 'Failed to optimize prompt.', 'error');
  } finally {
    els.optimizeBtn.disabled = false;
  }
}

async function copyOutput() {
  if (!lastOptimizedText) return;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(lastOptimizedText);
    } else {
      const helper = document.createElement('textarea');
      helper.value = lastOptimizedText;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }

    els.copyBtnLabel.textContent = 'Copied!';
    setStatus('Optimized prompt copied to clipboard.', 'success');

    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      els.copyBtnLabel.textContent = 'Copy';
    }, 1800);
  } catch {
    setStatus('Could not copy automatically. Select the output text to copy.', 'error');
  }
}

async function loadPersonas() {
  try {
    const personas = listPersonas();

    for (const persona of personas) {
      const option = document.createElement('option');
      option.value = persona.id;
      option.textContent = persona.title;
      els.personaSelect.appendChild(option);
    }
  } catch {
    setStatus('Could not load persona list; using Auto-Detect.', 'error');
  }
}

function initEvents() {
  els.rawPrompt.addEventListener('input', updateRawTokenEstimate);

  els.rawPrompt.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      runOptimize();
    }
  });

  els.optimizeBtn.addEventListener('click', runOptimize);

  els.clearBtn.addEventListener('click', () => {
    els.rawPrompt.value = '';
    updateRawTokenEstimate();
    resetOutput();
    setStatus('Cleared.');
    els.rawPrompt.focus();
  });

  els.copyBtn.addEventListener('click', copyOutput);

  els.targetSelect.addEventListener('change', () => {
    syncAgentBadges(els.targetSelect.value);
    if (els.rawPrompt.value.trim() && lastOptimizedText) {
      runOptimize();
    }
  });

  for (const selector of [els.personaSelect, els.compressionSelect]) {
    selector.addEventListener('change', () => {
      if (els.rawPrompt.value.trim() && lastOptimizedText) {
        runOptimize();
      }
    });
  }

  for (const badge of els.agentBadges) {
    badge.addEventListener('click', () => {
      const target = badge.dataset.target;
      if (!target) return;
      els.targetSelect.value = target;
      syncAgentBadges(target);
      if (els.rawPrompt.value.trim() && lastOptimizedText) {
        runOptimize();
      }
    });
  }

  for (const btn of els.presetButtons) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      const sample = PRESETS[key];
      if (!sample) return;
      els.rawPrompt.value = sample;
      updateRawTokenEstimate();
      runOptimize();
    });
  }
}

syncAgentBadges(els.targetSelect.value);
updateRawTokenEstimate();
initEvents();
loadPersonas();


const $ = id => document.getElementById(id);
function addResult(container, tag, title, detail, good = false) {
  const box = document.createElement('article'); box.className = 'result-card';
  const badge = document.createElement('span'); badge.className = `result-tag${good ? ' good' : ''}`; badge.textContent = tag;
  const heading = document.createElement('strong'); heading.textContent = title;
  const caption = document.createElement('p'); caption.textContent = detail;
  box.append(badge, heading, caption); container.append(box);
}
function runGuard() {
  const out = $('guard-results'); out.replaceChildren();
  try {
    const original = els.rawPrompt.value.trim(); const candidate = $('guard-candidate').value.trim();
    if (!original || !candidate) throw new Error('Enter the original and a candidate prompt first.');
    const report = guardPrompt(original, candidate);
    $('guard-status').textContent = `${report.verdict.toUpperCase()} · ${report.summary.preserved} preserved / ${report.summary.total} checks. ${report.limitations[0] || ''}`;
    for (const check of report.checks) {
      addResult(out, check.status, check.original || check.candidate || check.kind, [check.reason, check.candidate && check.original && check.candidate !== check.original ? `Candidate: ${check.candidate}` : ''].filter(Boolean).join(' · '), check.status === 'preserved');
    }
  } catch (error) { $('guard-status').textContent = error.message; }
}
$('guard-btn').addEventListener('click', runGuard);
els.rawPrompt.addEventListener('input', () => { $('guard-results').replaceChildren(); $('guard-status').textContent = 'Original changed; compare again.'; });
$('guard-candidate').addEventListener('input', () => { $('guard-results').replaceChildren(); $('guard-status').textContent = 'Candidate changed; compare again.'; });
const lines = id => $(id).value.split('\n').map(s=>s.trim()).filter(Boolean);
let lastRelay = '';
$('relay-use').addEventListener('click', () => { $('relay-goal').value = els.rawPrompt.value.trim(); $('relay-goal').focus(); });
$('relay-btn').addEventListener('click', () => {
  lastRelay = ''; $('relay-copy').disabled = true; $('relay-output').hidden = true; $('relay-output').textContent = ''; $('relay-json').textContent = 'No valid handoff yet.';
  try {
    const capsule = createRelayCapsule({ goal: $('relay-goal').value.trim(), constraints: lines('relay-constraints'), decisions: lines('relay-decisions'), completed: lines('relay-completed'), pending: lines('relay-pending'), evidence: lines('relay-evidence') });
    lastRelay = renderRelayCapsule(capsule, { target: $('relay-target').value });
    $('relay-output').textContent = lastRelay; $('relay-output').hidden = false;
    $('relay-json').textContent = JSON.stringify(capsule, null, 2); $('relay-copy').disabled = false;
    $('relay-status').textContent = 'Handoff created locally. Verify its contents before sharing with another agent.';
  } catch (error) { $('relay-status').textContent = error.message; }
});
$('relay-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(lastRelay); $('relay-status').textContent = 'Handoff copied.'; }
  catch { $('relay-status').textContent = 'Select the handoff text to copy it manually.'; }
});
$('bench-btn').addEventListener('click', async () => {
  const out = $('bench-results'); out.replaceChildren(); $('bench-json').textContent = 'Running…'; $('bench-btn').disabled = true;
  try {
    const report = await benchmarkPrompts(undefined, {target: els.targetSelect.value, compression: els.compressionSelect.value});
    const s = report.summary;
    $('bench-status').textContent = `${s.cases} fixture cases · ${s.originalEstimatedTokens} → ${s.optimizedEstimatedTokens} estimated tokens · ${s.preserved}/${s.requiredChecks} literal requirements preserved. Guarded: ${s.guardedEstimatedTokens} estimated tokens; ${s.guardedPreserved}/${s.requiredChecks} preserved; ${s.guardedFallbacks} original fallbacks.`;
    for (const row of report.cases) {
      const problems = row.criteria.filter(c=>['missing','added','invalid-baseline'].includes(c.status));
      addResult(out, problems.length ? 'review' : 'no literal misses', row.id, `${row.originalEstimatedTokens} → ${row.optimizedEstimatedTokens} estimated tokens${problems.length ? ' · ' + problems.map(c=>`${c.status}: ${c.literal}`).join('; ') : ''}`, problems.length===0);
    }
    $('bench-json').textContent = JSON.stringify(report,null,2);
  } catch(error) { $('bench-status').textContent = error.message; $('bench-json').textContent = 'No benchmark report.'; }
  finally { $('bench-btn').disabled = false; }
});
