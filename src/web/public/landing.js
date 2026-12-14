(() => {
  'use strict';

  const PRESETS = {
    messy_feature: {
      raw:
        "Hey um basically I really need you to like build a super fast personal finance dashboard web app in React and TypeScript with Tailwind CSS, please don't use any heavy charting libraries, make sure it's accessible and dark mode first, needs a CSV bank transaction importer, spending breakdown by category, and unit tests for the parser, thanks so much!",
      beforeScore: 34,
      afterScore: 94,
      risksFlagged: ['Exploration Tax', 'Missing Boundaries', 'Vague Verification'],
      targets: {
        claude: {
          persona: 'Design Engineer',
          savingsPercent: 41,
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

    vague_crash: {
      raw:
        "uhh so our Node.js Express API keeps randomly crashing with 500 errors when users upload big JSON payloads to /api/import, I think maybe PostgreSQL connection pool is timing out or something?? Can you please debug why it's failing, fix the memory leak / pool issue, and add an integration test so it doesn't happen again. Don't break existing auth middleware.",
      beforeScore: 28,
      afterScore: 93,
      risksFlagged: ['Exploration Tax', 'Hallucination Risk', 'Context Rot Loop'],
      targets: {
        claude: {
          persona: 'Staff Debugger',
          savingsPercent: 38,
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
          output: `## Investigation Goal
Resolve intermittent 500 crashes on large JSON uploads to \`/api/import\`.

## Plan
- Audit Express body limits, streaming/memory retention, and PostgreSQL pool checkout/release
- Implement bounded payload & guaranteed pool release fix
- Add integration test verifying large payload stability without breaking auth middleware`,
        },
        cursor: {
          persona: 'Staff Debugger',
          savingsPercent: 42,
          output: `# Debug Spec: POST /api/import 500 Crashes
Persona: Staff Backend Debugger
Stack: Node.js, Express, PostgreSQL

Steps:
- Profile memory/stream pressure and PG pool release paths on large JSON uploads
- Apply minimal diff fixing the leak / pool exhaustion
- Add regression integration test
- Do not modify existing auth middleware`,
        },
      },
    },

    creative_launch: {
      raw:
        "hey! we're launching our new developer CLI tool next Tuesday and I need a killer product launch announcement post plus a short README quickstart section, make it sound crisp and technical not salesy, highlight zero dependencies and sub-10ms startup, target senior backend engineers.",
      beforeScore: 41,
      afterScore: 95,
      risksFlagged: ['Missing Boundaries', 'Tone Drift Risk'],
      targets: {
        claude: {
          persona: 'Product Architect',
          savingsPercent: 43,
          output: `<role>Technical Product Architect</role>
<task>Write a developer CLI launch announcement and README quickstart for senior backend engineers.</task>
<deliverables>
  - Launch post (crisp, technical, zero marketing fluff)
  - Concise README quickstart section
</deliverables>
<constraints>
  - Highlight zero dependencies and sub-10ms startup
  - Tone: engineering-first, verifiable, non-promotional
</constraints>`,
        },
        codex: {
          persona: 'Product Architect',
          savingsPercent: 46,
          output: `Role: Technical Product Architect
Audience: Senior Backend Engineers

Deliverables:
1. Launch announcement post (technical, concise, non-promotional)
2. README quickstart section

Key Facts:
- Zero external dependencies
- Sub-10ms cold startup`,
        },
        antigravity: {
          persona: 'Product Architect',
          savingsPercent: 44,
          output: `## Objective
Draft a launch announcement and README quickstart for a developer CLI targeting senior backend engineers.

## Requirements
- Emphasize zero dependencies and <10ms startup
- Keep tone technical, direct, and free of marketing hype`,
        },
        cursor: {
          persona: 'Product Architect',
          savingsPercent: 45,
          output: `# Spec: CLI Launch Docs
Persona: Technical Product Architect
Audience: Senior Backend Engineers

Rules:
- Zero hype; lead with architecture and benchmarks (<10ms startup, 0 dependencies)
- Output: 1) Launch announcement post, 2) README quickstart`,
        },
      },
    },
  };

  const INSTALL_COMMANDS = {
    universal: 'git clone https://github.com/promptforge/promptforge.git && cd promptforge && npm start',
    claude: 'claude mcp add promptforge -- node /path/to/promptforge/src/mcp/server.mjs',
    codex: 'codex mcp add promptforge -- node /path/to/promptforge/src/mcp/server.mjs',
    antigravity: 'node /path/to/promptforge/src/cli/index.mjs --target antigravity --compile',
    cursor: 'node /path/to/promptforge/src/mcp/server.mjs --target cursor',
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    preset: 'messy_feature',
    target: 'claude',
    installTarget: 'universal',
    customEdited: false,
    currentBeforeScore: 34,
    currentAfterScore: 94,
    isCompiling: false,
  };

  const elements = {
    rawPromptInput: document.getElementById('rawPromptInput'),
    rawTokenCount: document.getElementById('rawTokenCount'),
    compileBtn: document.getElementById('compileBtn'),
    compilerStatus: document.getElementById('compilerStatus'),
    compilerStatusText: document.getElementById('compilerStatusText'),
    agentTabs: document.getElementById('agentTabs'),
    agentTabPill: document.getElementById('agentTabPill'),
    beforeScore: document.getElementById('beforeScore'),
    afterScore: document.getElementById('afterScore'),
    savingsPercent: document.getElementById('savingsPercent'),
    savingsBarFill: document.getElementById('savingsBarFill'),
    personaBadge: document.getElementById('personaBadge'),
    riskChips: document.getElementById('riskChips'),
    outputStage: document.getElementById('outputStage'),
    compiledOutput: document.getElementById('compiledOutput'),
    copyOutputBtn: document.getElementById('copyOutputBtn'),
    copyOutputLabel: document.getElementById('copyOutputLabel'),
    installTabs: document.getElementById('installTabs'),
    installTabPill: document.getElementById('installTabPill'),
    installCommandText: document.getElementById('installCommandText'),
    copyInstallBtn: document.getElementById('copyInstallBtn'),
    copyInstallLabel: document.getElementById('copyInstallLabel'),
    bentoGrid: document.getElementById('bentoGrid'),
  };

  function estimateTokensClient(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return 0;
    return Math.max(1, Math.ceil(trimmed.length / 4));
  }

  function setStatus(message, isLive) {
    if (!elements.compilerStatus || !elements.compilerStatusText) return;
    elements.compilerStatusText.textContent = message;
    elements.compilerStatus.classList.toggle('is-live', Boolean(isLive));
  }

  function animateNumber(el, fromValue, toValue, durationMs) {
    if (!el) return;
    if (prefersReducedMotion || fromValue === toValue) {
      el.textContent = String(toValue);
      return;
    }

    const startTime = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(fromValue + (toValue - fromValue) * eased);
      el.textContent = String(current);
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }
    requestAnimationFrame(step);
  }

  function renderRiskChips(risks) {
    if (!elements.riskChips) return;
    const list = Array.isArray(risks) && risks.length > 0 ? risks : ['Low Risk · Scoped Spec'];
    const isClear = list.length === 1 && list[0].startsWith('Low Risk');

    const nodes = list.map((risk) => {
      const chip = document.createElement('span');
      chip.className = isClear ? 'risk-chip is-clear' : 'risk-chip';
      chip.textContent = String(risk);
      return chip;
    });

    elements.riskChips.replaceChildren(...nodes);
  }

  function triggerOutputTransition() {
    if (!elements.outputStage || prefersReducedMotion) return;
    elements.outputStage.classList.remove('is-updating');
    void elements.outputStage.offsetWidth;
    elements.outputStage.classList.add('is-updating');
  }

  function deriveDiagnosticsFromResponse(data, rawPrompt) {
    if (data && data.diagnostic && Array.isArray(data.diagnostic.risksFlagged)) {
      return {
        beforeScore: Number(data.diagnostic.beforeScore) || 38,
        afterScore: Number(data.diagnostic.afterScore) || 92,
        risksFlagged: data.diagnostic.risksFlagged,
      };
    }

    const extracted = (data && data.extracted) || {};
    const noiseCount = Array.isArray(extracted.noiseRemoved) ? extracted.noiseRemoved.length : 0;
    const deliverablesCount = Array.isArray(extracted.deliverables) ? extracted.deliverables.length : 0;
    const constraintsCount = Array.isArray(extracted.constraints) ? extracted.constraints.length : 0;
    const techCount = Array.isArray(extracted.techStack) ? extracted.techStack.length : 0;

    const risks = [];
    if (techCount === 0) risks.push('Exploration Tax');
    if (constraintsCount === 0) risks.push('Missing Boundaries');
    if (deliverablesCount < 2) risks.push('Vague Verification');
    if (noiseCount >= 2 || rawPrompt.length > 180) risks.push('Context Bloat');
    if (risks.length === 0) risks.push('Hallucination Risk');

    const beforeScore = Math.max(24, Math.min(62, 54 - noiseCount * 6 - (constraintsCount === 0 ? 10 : 0)));
    const afterScore = Math.min(97, 86 + Math.min(6, deliverablesCount * 2) + Math.min(5, constraintsCount * 2));

    return {
      beforeScore,
      afterScore,
      risksFlagged: risks.slice(0, 3),
    };
  }

  function applyCompilationView({ output, persona, savingsPercent, beforeScore, afterScore, risksFlagged }) {
    const clampedSavings = Math.max(0, Math.min(95, Math.round(Number(savingsPercent) || 0)));

    triggerOutputTransition();
    elements.compiledOutput.textContent = output;
    elements.personaBadge.textContent = persona;
    elements.savingsPercent.textContent = `${clampedSavings}%`;
    elements.savingsBarFill.style.width = `${Math.max(8, clampedSavings)}%`;

    animateNumber(elements.beforeScore, state.currentBeforeScore, beforeScore, 340);
    animateNumber(elements.afterScore, state.currentAfterScore, afterScore, 420);
    state.currentBeforeScore = beforeScore;
    state.currentAfterScore = afterScore;

    renderRiskChips(risksFlagged);
  }

  function renderPresetFallback() {
    const presetData = PRESETS[state.preset] || PRESETS.messy_feature;
    const targetData = presetData.targets[state.target] || presetData.targets.claude;

    if (!state.customEdited) {
      elements.rawPromptInput.value = presetData.raw;
    }

    const rawText = elements.rawPromptInput.value;
    elements.rawTokenCount.textContent = `${estimateTokensClient(rawText)} tokens`;

    applyCompilationView({
      output: targetData.output,
      persona: targetData.persona,
      savingsPercent: targetData.savingsPercent,
      beforeScore: presetData.beforeScore,
      afterScore: presetData.afterScore,
      risksFlagged: presetData.risksFlagged,
    });
  }

  function buildLocalFallbackSpec(rawPrompt, target) {
    const cleaned = rawPrompt.trim().replace(/\s+/g, ' ');
    if (target === 'claude') {
      return `<role>Staff Software Engineer</role>\n<task>${cleaned}</task>\n<constraints>\n  - Keep changes minimal and verifiable\n  - Add regression tests for modified behavior\n</constraints>`;
    }
    if (target === 'codex') {
      return `Role: Staff Software Engineer\nGoal: ${cleaned}\n\nConstraints:\n- Minimal, deterministic diff\n- Include verification tests`;
    }
    if (target === 'antigravity') {
      return `## Objective\n${cleaned}\n\n## Verification\n- Confirm edge cases and run automated checks`;
    }
    return `# Spec\nPersona: Staff Software Engineer\nTask: ${cleaned}\n\nRules:\n- Minimal diff, zero unrelated edits\n- Verify with tests`;
  }

  async function runLiveCompile() {
    if (state.isCompiling) return;
    const rawPrompt = elements.rawPromptInput.value.trim();
    if (!rawPrompt) {
      elements.rawPromptInput.focus();
      return;
    }

    state.isCompiling = true;
    elements.compileBtn.disabled = true;
    setStatus('Compiling via local POST /api/optimize...', false);

    try {
      const response = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: rawPrompt,
          target: state.target,
          compression: 'balanced',
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const diag = deriveDiagnosticsFromResponse(data, rawPrompt);
      const rawTokens = data?.metrics?.rawTokens ?? estimateTokensClient(rawPrompt);
      const savingsPercent = data?.metrics?.savingsPercent ?? 38;
      const personaTitle = data?.persona?.title || 'Staff Engineer';

      elements.rawTokenCount.textContent = `${rawTokens} tokens`;

      applyCompilationView({
        output: data.optimizedPrompt || buildLocalFallbackSpec(rawPrompt, state.target),
        persona: personaTitle,
        savingsPercent,
        beforeScore: diag.beforeScore,
        afterScore: diag.afterScore,
        risksFlagged: diag.risksFlagged,
      });

      setStatus(`Live · /api/optimize (${data.target || state.target})`, true);
    } catch (_err) {
      if (!state.customEdited && PRESETS[state.preset]) {
        renderPresetFallback();
      } else {
        const rawTokens = estimateTokensClient(rawPrompt);
        elements.rawTokenCount.textContent = `${rawTokens} tokens`;
        applyCompilationView({
          output: buildLocalFallbackSpec(rawPrompt, state.target),
          persona: 'Staff Engineer',
          savingsPercent: 39,
          beforeScore: 36,
          afterScore: 91,
          risksFlagged: ['Exploration Tax', 'Missing Boundaries'],
        });
      }
      setStatus('Offline fallback · Deterministic preview active', false);
    } finally {
      state.isCompiling = false;
      elements.compileBtn.disabled = false;
    }
  }

  /* Sliding Segmented Control Helper */
  function initSegmentedControl(container, pillEl, onSelect) {
    if (!container || !pillEl) return () => {};
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));

    function positionPill(activeTab) {
      if (!activeTab) return;
      const left = activeTab.offsetLeft;
      const width = activeTab.offsetWidth;
      pillEl.style.width = `${width}px`;
      pillEl.style.transform = `translateX(${left}px)`;
    }

    function activateTab(tab, triggerCallback = true) {
      tabs.forEach((t) => {
        const selected = t === tab;
        t.classList.toggle('is-active', selected);
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
        t.setAttribute('tabindex', selected ? '0' : '-1');
      });
      positionPill(tab);
      if (triggerCallback) {
        onSelect(tab);
      }
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activateTab(tab, true));
      tab.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (index + delta + tabs.length) % tabs.length;
        const nextTab = tabs[nextIndex];
        nextTab.focus();
        activateTab(nextTab, true);
      });
    });

    const initial = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
    activateTab(initial, false);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        const current = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
        positionPill(current);
      });
      ro.observe(container);
    } else {
      window.addEventListener('resize', () => {
        const current = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
        positionPill(current);
      });
    }

    return () => {
      const current = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
      positionPill(current);
    };
  }

  /* Copy Helper */
  async function copyText(text, buttonEl, labelEl) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_err) {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }

    const original = labelEl.textContent;
    labelEl.textContent = 'Copied';
    buttonEl.classList.add('is-copied');
    window.setTimeout(() => {
      labelEl.textContent = original;
      buttonEl.classList.remove('is-copied');
    }, 1500);
  }

  /* Mouse-Tracking Spotlight on Bento Grid */
  function initSpotlightGrid() {
    if (!elements.bentoGrid || prefersReducedMotion) return;
    const cards = Array.from(elements.bentoGrid.querySelectorAll('.spotlight-card'));
    if (cards.length === 0) return;

    elements.bentoGrid.addEventListener('pointermove', (event) => {
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
      }
    });
  }

  /* Scroll-Reveal Choreography */
  function initScrollReveal() {
    const revealEls = Array.from(document.querySelectorAll('.reveal'));
    if (revealEls.length === 0) return;

    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      revealEls.forEach((el) => el.classList.add('is-visible'));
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
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );

    revealEls.forEach((el) => observer.observe(el));
  }

  /* Wire Preset Chips */
  function initPresets() {
    const chips = Array.from(document.querySelectorAll('.preset-chip'));
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const presetKey = chip.dataset.preset;
        if (!presetKey || !PRESETS[presetKey]) return;
        state.preset = presetKey;
        state.customEdited = false;

        chips.forEach((c) => c.classList.toggle('is-active', c === chip));
        renderPresetFallback();
        setStatus('Preset loaded · Click Compile Prompt for live API', false);
      });
    });
  }

  function init() {
    initPresets();

    initSegmentedControl(elements.agentTabs, elements.agentTabPill, (tab) => {
      const target = tab.dataset.target;
      if (!target) return;
      state.target = target;
      if (elements.outputStage && tab.id) {
        elements.outputStage.setAttribute('aria-labelledby', tab.id);
      }
      if (state.customEdited) {
        runLiveCompile();
      } else {
        renderPresetFallback();
      }
    });

    initSegmentedControl(elements.installTabs, elements.installTabPill, (tab) => {
      const installKey = tab.dataset.install || 'universal';
      state.installTarget = installKey;
      elements.installCommandText.textContent =
        INSTALL_COMMANDS[installKey] || INSTALL_COMMANDS.universal;
    });

    elements.installCommandText.textContent = INSTALL_COMMANDS.universal;

    elements.rawPromptInput.addEventListener('input', () => {
      state.customEdited = true;
      const tokens = estimateTokensClient(elements.rawPromptInput.value);
      elements.rawTokenCount.textContent = `${tokens} tokens`;
    });

    elements.compileBtn.addEventListener('click', runLiveCompile);

    elements.copyOutputBtn.addEventListener('click', () => {
      copyText(elements.compiledOutput.textContent, elements.copyOutputBtn, elements.copyOutputLabel);
    });

    elements.copyInstallBtn.addEventListener('click', () => {
      copyText(
        elements.installCommandText.textContent,
        elements.copyInstallBtn,
        elements.copyInstallLabel
      );
    });

    renderPresetFallback();
    initSpotlightGrid();
    initScrollReveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
