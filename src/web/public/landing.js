(() => {
  'use strict';

  const PRESETS = {
    messy_app: {
      raw:
        "Hey um basically I really need you to like build a super fast personal finance dashboard web app in React and TypeScript with Tailwind CSS, please don't use any heavy charting libraries, make sure it's accessible and dark mode first, needs a CSV bank transaction importer, spending breakdown by category, and unit tests for the parser, thanks so much!",
      rawTokens: 71,
      targets: {
        claude: {
          persona: 'Design Engineer',
          savingsPercent: 41,
          followupsSaved: 3,
          output: `<role>Principal Design Engineer (React, TypeScript, Tailwind CSS)</role>
<task>Build a dark-mode-first personal finance dashboard.</task>
<deliverables>
  - CSV bank transaction importer with deterministic parser
  - Category spending breakdown using lightweight SVG/CSS visuals
  - Unit tests covering CSV parser edge cases
</deliverables>
<constraints>
  - Stack: React, TypeScript, Tailwind CSS
  - Zero heavy charting libraries
  - WCAG-compliant keyboard & screen-reader accessibility
</constraints>`,
        },
        codex: {
          persona: 'Design Engineer',
          savingsPercent: 44,
          followupsSaved: 3,
          output: `Role: Principal Design Engineer
Goal: Implement a fast, dark-mode-first personal finance dashboard.

Stack: React, TypeScript, Tailwind CSS
Deliverables:
1. CSV bank transaction importer & parser
2. Category spending breakdown (lightweight SVG/CSS only)
3. Unit test suite for CSV parser

Constraints:
- No heavy third-party charting libraries
- Accessible contrast, semantics, and keyboard navigation`,
        },
        antigravity: {
          persona: 'Design Engineer',
          savingsPercent: 42,
          followupsSaved: 3,
          output: `## Objective
Build a dark-mode-first personal finance dashboard in React + TypeScript + Tailwind CSS.

## Deliverables
- CSV bank transaction importer
- Category spending breakdown (native SVG/CSS; no heavy chart libs)
- Unit tests for CSV parser

## Quality Bar
- WCAG AA contrast, semantic landmarks, full keyboard support`,
        },
        cursor: {
          persona: 'Design Engineer',
          savingsPercent: 45,
          followupsSaved: 3,
          output: `# Spec: Personal Finance Dashboard
Persona: Principal Design Engineer
Stack: React, TypeScript, Tailwind CSS

Rules:
- Dark-mode-first, accessible UI (semantic HTML + focus-visible)
- No heavy charting libraries; use minimal inline SVG/CSS
- Implement CSV transaction importer + category breakdown
- Add unit tests for the CSV parser`,
        },
      },
    },
    vague_bug: {
      raw:
        "uhh so our Node.js Express API keeps randomly crashing with 500 errors when users upload big JSON payloads to /api/import, I think maybe PostgreSQL connection pool is timing out or something?? Can you please debug why it's failing, fix the memory leak / pool issue, and add an integration test so it doesn't happen again. Don't break existing auth middleware.",
      rawTokens: 73,
      targets: {
        claude: {
          persona: 'Staff Debugger',
          savingsPercent: 38,
          followupsSaved: 4,
          output: `<role>Staff Backend Debugger (Node.js, Express, PostgreSQL)</role>
<task>Diagnose and fix intermittent 500 crashes on large JSON uploads to POST /api/import.</task>
<deliverables>
  - Root-cause analysis (payload memory pressure vs. PG pool exhaustion)
  - Fix for connection pool / stream handling leak
  - Regression integration test for large /api/import payloads
</deliverables>
<constraints>
  - Preserve existing authentication middleware behavior
</constraints>`,
        },
        codex: {
          persona: 'Staff Debugger',
          savingsPercent: 41,
          followupsSaved: 4,
          output: `Role: Staff Backend Debugger
Target: POST /api/import (Node.js, Express, PostgreSQL)

Problem: Intermittent 500 errors on large JSON payload uploads.
Deliverables:
1. Isolate root cause (memory pressure / PG pool timeout)
2. Patch connection release & payload handling
3. Add integration test covering large-payload /api/import

Constraint: Do not alter existing auth middleware.`,
        },
        antigravity: {
          persona: 'Staff Debugger',
          savingsPercent: 39,
          followupsSaved: 4,
          output: `## Investigation Goal
Resolve intermittent 500 crashes on large JSON uploads to \`/api/import\`.

## Plan
- Audit Express body limits, streaming/memory retention, and PostgreSQL pool checkout/release
- Implement bounded payload & guaranteed pool release fix
- Add integration test verifying large payload stability without breaking auth middleware`,
        },
        cursor: {
          persona: 'Staff Debugger',
          savingsPercent: 43,
          followupsSaved: 4,
          output: `# Fix: /api/import 500 Crash (Node.js + Express + PostgreSQL)
Persona: Staff Debugger

Steps:
- Trace PG pool exhaustion & memory retention on large JSON payloads
- Patch leak and ensure deterministic connection release
- Add integration test for large /api/import uploads
- Keep existing auth middleware untouched`,
        },
      },
    },
    brand_copy: {
      raw:
        "okay so we're launching a new privacy-first local AI note-taking app called VaultNote and we kinda need like a punchy landing page hero headline, 3 value prop bullets, and a short Product Hunt launch blurb. Keep the tone sharp and developer-friendly, no cheesy buzzwords like revolutionary or game-changing please!",
      rawTokens: 64,
      targets: {
        claude: {
          persona: 'Creative Director',
          savingsPercent: 36,
          followupsSaved: 2,
          output: `<role>Principal Product Copywriter & Creative Director</role>
<task>Write launch copy for VaultNote, a privacy-first local AI note-taking app.</task>
<deliverables>
  - Hero headline (concise, developer-focused)
  - 3 crisp value-proposition bullets
  - Short Product Hunt launch blurb
</deliverables>
<constraints>
  - Tone: sharp, technical, understated
  - Ban hype buzzwords ("revolutionary", "game-changing", etc.)
</constraints>`,
        },
        codex: {
          persona: 'Creative Director',
          savingsPercent: 39,
          followupsSaved: 2,
          output: `Role: Creative Director
Product: VaultNote (privacy-first, local AI note-taking app)

Deliverables:
1. Hero headline
2. 3 value-proposition bullets
3. Short Product Hunt launch blurb

Tone: Sharp, developer-friendly. Zero hype or buzzwords ("revolutionary", "game-changing").`,
        },
        antigravity: {
          persona: 'Creative Director',
          savingsPercent: 37,
          followupsSaved: 2,
          output: `## Creative Brief: VaultNote Launch
Produce developer-grade launch copy for VaultNote (local, privacy-first AI notes).

## Deliverables
- Punchy hero headline
- 3 concise value-prop bullets
- Product Hunt launch blurb

## Voice Guardrails
- Sharp, technical, direct; zero clichés or hype buzzwords`,
        },
        cursor: {
          persona: 'Creative Director',
          savingsPercent: 40,
          followupsSaved: 2,
          output: `# Copy Brief: VaultNote Launch
Persona: Creative Director

Outputs:
- Hero headline + 3 value-prop bullets + Product Hunt blurb
- Audience: developers; privacy-first local AI notes
- Exclude buzzwords ("revolutionary", "game-changing")`,
        },
      },
    },
  };

  const els = {
    tabs: Array.from(document.querySelectorAll('.dialect-tab')),
    presets: Array.from(document.querySelectorAll('.preset-pill')),
    tryLiveBtn: document.getElementById('try-live-btn'),
    tryLiveLabel: document.getElementById('try-live-label'),
    rawTokens: document.getElementById('demo-raw-tokens'),
    rawText: document.getElementById('demo-raw-text'),
    personaBadge: document.getElementById('demo-persona-badge'),
    savingsBadge: document.getElementById('demo-savings-badge'),
    followupsBadge: document.getElementById('demo-followups-badge'),
    optimizedText: document.getElementById('demo-optimized-text'),
    demoStatus: document.getElementById('demo-status'),
    copyInstallBtn: document.getElementById('copy-install-btn'),
    copyInstallLabel: document.getElementById('copy-install-label'),
    installCommandText: document.getElementById('install-command-text'),
    revealNodes: Array.from(document.querySelectorAll('.reveal')),
  };

  const state = {
    target: 'claude',
    preset: 'messy_app',
    copyTimer: null,
  };

  function formatSavings(pct) {
    const num = Number(pct);
    if (!Number.isFinite(num)) return '—';
    if (num >= 0) return `${num}% fewer tokens`;
    return `+${Math.abs(num)}% spec detail`;
  }

  function setStatus(message, isLive = false) {
    if (!els.demoStatus) return;
    els.demoStatus.textContent = message;
    els.demoStatus.classList.toggle('is-live', isLive);
  }

  function renderPrecomputed() {
    const presetData = PRESETS[state.preset] || PRESETS.messy_app;
    const compiled = presetData.targets[state.target] || presetData.targets.claude;

    els.rawText.textContent = presetData.raw;
    els.rawTokens.textContent = `~${presetData.rawTokens} tokens`;
    els.personaBadge.textContent = compiled.persona;
    els.savingsBadge.textContent = formatSavings(compiled.savingsPercent);
    els.followupsBadge.textContent = `~${compiled.followupsSaved} follow-ups saved`;
    els.optimizedText.textContent = compiled.output;

    setStatus('Showing precomputed compilation · Click Try Live to run on local /api/optimize', false);
  }

  function selectTarget(target) {
    state.target = target;
    for (const tab of els.tabs) {
      const active = tab.dataset.target === target;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.setAttribute('tabindex', active ? '0' : '-1');
    }
    renderPrecomputed();
  }

  function selectPreset(preset) {
    state.preset = preset;
    for (const btn of els.presets) {
      const active = btn.dataset.preset === preset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    renderPrecomputed();
  }

  async function runTryLive() {
    const presetData = PRESETS[state.preset] || PRESETS.messy_app;
    els.tryLiveBtn.disabled = true;
    els.tryLiveLabel.textContent = 'Running...';
    setStatus('Calling local POST /api/optimize...', false);

    try {
      const response = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: presetData.raw,
          target: state.target,
          compression: 'balanced',
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const metrics = data.metrics || {};

      els.rawTokens.textContent =
        metrics.rawTokens != null ? `~${metrics.rawTokens} tokens` : `~${presetData.rawTokens} tokens`;
      els.personaBadge.textContent = data.persona?.title || 'Expert';
      els.savingsBadge.textContent = formatSavings(metrics.savingsPercent ?? 0);
      els.followupsBadge.textContent =
        metrics.estimatedFollowupsSaved != null
          ? `~${metrics.estimatedFollowupsSaved} follow-ups saved`
          : '~2 follow-ups saved';
      els.optimizedText.textContent = data.optimizedPrompt || '';

      setStatus(`Live response from local /api/optimize (${data.target || state.target})`, true);
    } catch {
      renderPrecomputed();
      setStatus('Local /api/optimize unavailable — displaying precomputed fallback', false);
    } finally {
      els.tryLiveBtn.disabled = false;
      els.tryLiveLabel.textContent = 'Try Live';
    }
  }

  async function copyInstallCommand() {
    const commandText = els.installCommandText?.textContent?.trim();
    if (!commandText) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(commandText);
      } else {
        const helper = document.createElement('textarea');
        helper.value = commandText;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        helper.remove();
      }

      els.copyInstallLabel.textContent = 'Copied';
      els.copyInstallBtn.classList.add('is-copied');

      if (state.copyTimer) clearTimeout(state.copyTimer);
      state.copyTimer = setTimeout(() => {
        els.copyInstallLabel.textContent = 'Copy';
        els.copyInstallBtn.classList.remove('is-copied');
      }, 1800);
    } catch {
      els.copyInstallLabel.textContent = 'Select text';
    }
  }

  function initRevealObserver() {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !('IntersectionObserver' in window)) {
      for (const node of els.revealNodes) {
        node.classList.add('is-visible');
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );

    for (const node of els.revealNodes) {
      observer.observe(node);
    }
  }

  function initEvents() {
    els.tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        if (tab.dataset.target) selectTarget(tab.dataset.target);
      });

      tab.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (index + delta + els.tabs.length) % els.tabs.length;
        const nextTab = els.tabs[nextIndex];
        if (nextTab?.dataset.target) {
          selectTarget(nextTab.dataset.target);
          nextTab.focus();
        }
      });
    });

    for (const btn of els.presets) {
      btn.addEventListener('click', () => {
        if (btn.dataset.preset) selectPreset(btn.dataset.preset);
      });
    }

    if (els.tryLiveBtn) {
      els.tryLiveBtn.addEventListener('click', runTryLive);
    }

    if (els.copyInstallBtn) {
      els.copyInstallBtn.addEventListener('click', copyInstallCommand);
    }
  }

  selectTarget(state.target);
  selectPreset(state.preset);
  initEvents();
  initRevealObserver();
})();
