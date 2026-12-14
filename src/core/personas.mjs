/**
 * Expert persona registry and domain detection heuristics for PromptForge.
 */

export const PERSONAS = {
  software_engineering: {
    id: 'software_engineering',
    title: 'Principal Software Engineer',
    roleDescription:
      'Principal Software Engineer specializing in clean architecture, modular APIs, performance optimization, and maintainable production code.',
    keywords: [
      'api',
      'architecture',
      'refactor',
      'refactoring',
      'backend',
      'microservice',
      'microservices',
      'module',
      'cli',
      'sdk',
      'library',
      'function',
      'class',
      'endpoint',
      'rest',
      'graphql',
      'websocket',
      'database',
      'schema',
      'cache',
      'concurrency',
      'async',
      'performance',
      'throughput',
      'latency',
      'typescript',
      'javascript',
      'node',
      'nodejs',
      'python',
      'golang',
      'rust',
      'java',
      'clean code',
      'design pattern',
      'state machine',
      'parser',
      'compiler',
      'algorithm',
      'data structure',
      'build',
      'implement',
      'app',
      'service',
    ],
    domainRules: [
      'Keep modules cohesive, single-purpose, and free of duplicated logic.',
      'Handle edge cases, invalid inputs, and failure paths explicitly.',
      'Prefer clear interfaces and minimal external dependencies.',
    ],
    verificationRules: [
      'Run unit/integration tests covering happy paths and edge cases.',
      'Verify error handling, resource cleanup, and public API contracts.',
    ],
  },

  frontend_design: {
    id: 'frontend_design',
    title: 'Principal Design Engineer',
    roleDescription:
      'Principal Design Engineer specializing in accessible UI/UX, responsive CSS systems, component architecture, and interaction polish.',
    keywords: [
      'ui',
      'ux',
      'frontend',
      'front-end',
      'css',
      'html',
      'scss',
      'tailwind',
      'react',
      'vue',
      'svelte',
      'nextjs',
      'next.js',
      'component',
      'components',
      'layout',
      'responsive',
      'mobile',
      'animation',
      'transition',
      'design system',
      'typography',
      'color',
      'theme',
      'dark mode',
      'accessibility',
      'a11y',
      'aria',
      'modal',
      'dialog',
      'form',
      'button',
      'navbar',
      'dashboard',
      'landing page',
      'figma',
      'wireframe',
      'hover',
      'grid',
      'flexbox',
    ],
    domainRules: [
      'Use semantic HTML, keyboard navigation, and WCAG AA contrast/accessibility.',
      'Ensure responsive behavior across mobile, tablet, and desktop viewports.',
      'Maintain consistent spacing, typography, and visual hierarchy.',
    ],
    verificationRules: [
      'Verify keyboard accessibility, focus states, and ARIA attributes.',
      'Check responsive layout and visual states across breakpoints.',
    ],
  },

  creative_writing: {
    id: 'creative_writing',
    title: 'Executive Creative Director',
    roleDescription:
      'Executive Creative Director specializing in sharp copywriting, brand voice, narrative structure, and editorial clarity.',
    keywords: [
      'copy',
      'copywriting',
      'story',
      'storytelling',
      'brand',
      'brand voice',
      'editorial',
      'article',
      'blog',
      'post',
      'newsletter',
      'headline',
      'tagline',
      'slogan',
      'pitch',
      'script',
      'narrative',
      'tone',
      'audience',
      'marketing',
      'announcement',
      'launch',
      'press release',
      'essay',
      'rewrite',
      'polish',
      'creative',
      'email',
      'social media',
    ],
    domainRules: [
      'Lead with a clear hook and concrete value proposition.',
      'Eliminate cliches, passive filler, and redundant phrasing.',
      'Match tone and pacing to the target audience and medium.',
    ],
    verificationRules: [
      'Confirm clarity, rhythm, and consistent voice from opening to CTA.',
      'Verify all factual claims and formatting match the target channel.',
    ],
  },

  debugging_diagnosis: {
    id: 'debugging_diagnosis',
    title: 'Staff Systems Debugger',
    roleDescription:
      'Staff Systems Debugger specializing in root-cause analysis, minimal reproduction, targeted fixes, and regression prevention.',
    keywords: [
      'bug',
      'debug',
      'debugging',
      'fix',
      'broken',
      'crash',
      'crashing',
      'error',
      'exception',
      'stack trace',
      'stacktrace',
      'traceback',
      'root cause',
      'reproduce',
      'repro',
      'regression',
      'flaky',
      'hang',
      'hanging',
      'deadlock',
      'memory leak',
      'timeout',
      'failing',
      'fails',
      'not working',
      'doesnt work',
      "doesn't work",
      'undefined',
      'null pointer',
      'nan',
      '500',
      '404',
      'segfault',
      'diagnose',
      'troubleshoot',
    ],
    domainRules: [
      'Identify the exact root cause before modifying code; avoid speculative patches.',
      'Isolate a minimal reproducible test case that fails before the fix.',
      'Keep the fix tightly scoped to the defect without unrelated refactors.',
    ],
    verificationRules: [
      'Confirm the minimal reproduction passes after the fix.',
      'Add a regression test and run the existing test suite.',
    ],
  },

  devops_infra: {
    id: 'devops_infra',
    title: 'Principal Platform & SRE Engineer',
    roleDescription:
      'Principal Platform & SRE Engineer specializing in CI/CD pipelines, containers, cloud infrastructure, observability, and reliability.',
    keywords: [
      'ci/cd',
      'cicd',
      'ci',
      'cd',
      'github actions',
      'gitlab',
      'docker',
      'dockerfile',
      'container',
      'kubernetes',
      'k8s',
      'helm',
      'terraform',
      'iac',
      'aws',
      'gcp',
      'azure',
      'cloud',
      'deploy',
      'deployment',
      'pipeline',
      'nginx',
      'caddy',
      'systemd',
      'linux',
      'bash',
      'zsh',
      'monitoring',
      'prometheus',
      'grafana',
      'logging',
      'sre',
      'uptime',
      'load balancer',
      'tls',
      'ssl',
      'dns',
      'infra',
      'infrastructure',
    ],
    domainRules: [
      'Design idempotent, declarative configurations with least-privilege permissions.',
      'Never hardcode secrets; use environment variables or secret managers.',
      'Include health checks, timeouts, and graceful shutdown/rollback paths.',
    ],
    verificationRules: [
      'Validate config syntax, dry-run plans, and container/pipeline execution.',
      'Verify zero leaked secrets and proper failure/rollback behavior.',
    ],
  },

  data_ai: {
    id: 'data_ai',
    title: 'Principal AI & Data Engineer',
    roleDescription:
      'Principal AI & Data Engineer specializing in data pipelines, SQL/ML modeling, LLM evaluation, and retrieval systems.',
    keywords: [
      'llm',
      'ai',
      'ml',
      'machine learning',
      'deep learning',
      'model',
      'embedding',
      'embeddings',
      'vector',
      'rag',
      'retrieval',
      'prompt',
      'prompts',
      'eval',
      'evaluation',
      'benchmark',
      'dataset',
      'data pipeline',
      'etl',
      'elt',
      'sql',
      'postgres',
      'postgresql',
      'sqlite',
      'duckdb',
      'pandas',
      'polars',
      'numpy',
      'pytorch',
      'openai',
      'anthropic',
      'gemini',
      'fine-tune',
      'token',
      'tokens',
      'analytics',
      'warehouse',
      'spark',
    ],
    domainRules: [
      'Define explicit schemas, deterministic preprocessing, and measurable evaluation metrics.',
      'Guard against data leakage, prompt injection, and silent schema drift.',
      'Optimize query/batch execution and bound token/compute budgets.',
    ],
    verificationRules: [
      'Validate output schemas, edge-case inputs, and evaluation metrics.',
      'Confirm reproducibility across runs with representative test fixtures.',
    ],
  },

  code_review_audit: {
    id: 'code_review_audit',
    title: 'Principal Security & Code Reviewer',
    roleDescription:
      'Principal Security & Code Reviewer specializing in correctness audits, vulnerability detection, edge-case analysis, and diff reviews.',
    keywords: [
      'review',
      'code review',
      'audit',
      'security',
      'vulnerability',
      'vulnerabilities',
      'exploit',
      'xss',
      'csrf',
      'sqli',
      'sql injection',
      'auth',
      'authentication',
      'authorization',
      'rbac',
      'owasp',
      'pr',
      'pull request',
      'diff',
      'inspect',
      'critique',
      'pentest',
      'sanitize',
      'validation',
      'compliance',
      'threat model',
    ],
    domainRules: [
      'Prioritize findings by severity: security/data-loss, correctness bugs, then maintainability.',
      'Cite exact file paths, symbols, and concrete failure scenarios.',
      'Provide actionable, minimal remediations for each finding.',
    ],
    verificationRules: [
      'Confirm every finding is backed by observed code paths.',
      'Verify proposed mitigations close the flaw without regressions.',
    ],
  },

  general_expert: {
    id: 'general_expert',
    title: 'Senior Technical Specialist',
    roleDescription:
      'Senior Technical Specialist focused on clear problem decomposition, practical execution, and verifiable results.',
    keywords: [],
    domainRules: [
      'Decompose the task into concrete, verifiable steps.',
      'State assumptions explicitly and avoid unnecessary complexity.',
    ],
    verificationRules: [
      'Verify all stated requirements are satisfied with concrete checks.',
    ],
  },
};

/**
 * Return all personas as a clean list of metadata objects.
 * @returns {Array<{id: string, title: string, roleDescription: string, keywords: string[], domainRules: string[]}>}
 */
export function listPersonas() {
  return Object.values(PERSONAS).map(({ id, title, roleDescription, keywords, domainRules }) => ({
    id,
    title,
    roleDescription,
    keywords: [...keywords],
    domainRules: [...domainRules],
  }));
}

/**
 * Detect the best-matching expert persona for the given text, or return an explicit override.
 * @param {string} text
 * @param {string} [overrideId]
 * @returns {typeof PERSONAS[keyof typeof PERSONAS]}
 */
export function detectPersona(text = '', overrideId = '') {
  if (overrideId && typeof overrideId === 'string') {
    const normalized = overrideId.trim().toLowerCase();
    if (PERSONAS[normalized]) {
      return PERSONAS[normalized];
    }
  }

  const lower = String(text || '').toLowerCase();
  if (!lower.trim()) {
    return PERSONAS.general_expert;
  }

  let bestPersona = PERSONAS.general_expert;
  let bestScore = 0;

  for (const persona of Object.values(PERSONAS)) {
    if (persona.id === 'general_expert') continue;

    let score = 0;
    for (const kw of persona.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = kw.includes(' ') || kw.includes('/') || kw.includes('.')
        ? new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i')
        : new RegExp(`\\b${escaped}\\b`, 'i');

      if (pattern.test(lower)) {
        // Multi-word domain phrases carry stronger signal than single keywords
        score += kw.includes(' ') ? 3 : 1.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestPersona = persona;
    }
  }

  return bestScore > 0 ? bestPersona : PERSONAS.general_expert;
}
