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
  return Math.max(1, Math.ceil(trimmed.length / 4));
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
    const response = await fetch('/api/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        target: els.targetSelect.value,
        persona: els.personaSelect.value || undefined,
        compression: els.compressionSelect.value,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || `Request failed (${response.status})`);
    }

    renderResult(data);
    const personaName = data.persona?.title || 'Expert';
    setStatus(`Optimized for ${data.target} using ${personaName}.`, 'success');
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
    const response = await fetch('/api/personas');
    if (!response.ok) return;
    const data = await response.json();
    const personas = Array.isArray(data.personas) ? data.personas : [];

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
