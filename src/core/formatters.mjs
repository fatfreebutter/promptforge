/**
 * Target-specific prompt dialect formatters for Claude Code, Codex, Antigravity, Cursor, and Universal.
 */

export const TARGETS = ['universal', 'claude', 'codex', 'antigravity', 'cursor'];
export const COMPRESSION_LEVELS = ['compact', 'balanced', 'detailed'];

function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const val = String(item || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

function formatBullets(items) {
  return items.map((item) => `- ${item}`).join('\n');
}

function buildContext(analysis, compression) {
  const {
    persona,
    intent,
    deliverables = [],
    constraints = [],
    techStack = [],
    nonGoals = [],
    verification: extractedVerification = [],
  } = analysis;
  const domainRules = persona.domainRules || [];
  const verificationRules = persona.verificationRules || [];

  const stackLine = techStack.length > 0 ? `Stack: ${techStack.join(', ')}` : null;

  if (compression === 'compact') {
    const compactConstraints = dedupe([
      ...(stackLine ? [stackLine] : []),
      ...constraints.slice(0, 3),
      ...(constraints.length === 0 ? domainRules.slice(0, 1) : []),
    ]);

    return {
      role: persona.title,
      objective: intent,
      deliverables: deliverables.slice(0, 3),
      constraints: compactConstraints,
      nonGoals: [],
      verification: [],
    };
  }

  if (compression === 'detailed') {
    const detailedConstraints = dedupe([
      ...(stackLine ? [stackLine] : []),
      ...constraints,
      ...domainRules,
    ]);

    const detailedNonGoals = dedupe([
      ...nonGoals,
      'Do not refactor unrelated modules or introduce unrequested dependencies.',
    ]);

    const detailedVerification = dedupe([
      ...extractedVerification,
      ...verificationRules,
      'Check boundary inputs, empty/null states, and failure paths.',
      'Confirm zero regressions and clean diff with no dead code.',
    ]);

    return {
      role: persona.roleDescription,
      objective: intent,
      deliverables,
      constraints: detailedConstraints,
      nonGoals: detailedNonGoals,
      verification: detailedVerification,
    };
  }

  // balanced (default)
  const balancedConstraints = dedupe([
    ...(stackLine ? [stackLine] : []),
    ...constraints,
    ...domainRules.slice(0, 2),
  ]);

  const balancedNonGoals = dedupe(nonGoals).slice(0, 2);
  const balancedVerification = dedupe([
    ...extractedVerification,
    ...verificationRules.slice(0, 2),
  ]).slice(0, 3);

  return {
    role: persona.roleDescription,
    objective: intent,
    deliverables,
    constraints: balancedConstraints,
    nonGoals: balancedNonGoals,
    verification: balancedVerification,
  };
}

function formatClaude(ctx, compression) {
  const scopeLines = [formatBullets(ctx.deliverables)];
  if (compression !== 'compact' && ctx.nonGoals.length > 0) {
    scopeLines.push(`\nNon-Goals:\n${formatBullets(ctx.nonGoals)}`);
  }

  const parts = [
    `<role>${ctx.role}</role>`,
    `<objective>${ctx.objective}</objective>`,
    `<scope>\n${scopeLines.join('\n')}\n</scope>`,
  ];

  if (ctx.constraints.length > 0) {
    parts.push(`<constraints>\n${formatBullets(ctx.constraints)}\n</constraints>`);
  }

  if (compression !== 'compact' && ctx.verification.length > 0) {
    parts.push(`<verification>\n${formatBullets(ctx.verification)}\n</verification>`);
  }

  return parts.join('\n\n');
}

function formatCodex(ctx, compression) {
  const parts = [
    `## Role\n${ctx.role}`,
    `## Objective\n${ctx.objective}`,
    `## Specification & Deliverables\n${formatBullets(ctx.deliverables)}`,
  ];

  if (ctx.constraints.length > 0) {
    parts.push(`## Constraints\n${formatBullets(ctx.constraints)}`);
  }

  if (compression !== 'compact' && ctx.nonGoals.length > 0) {
    parts.push(`## Non-Goals\n${formatBullets(ctx.nonGoals)}`);
  }

  if (compression !== 'compact' && ctx.verification.length > 0) {
    parts.push(`## Verification Loop\n${formatBullets(ctx.verification)}`);
  }

  return parts.join('\n\n');
}

function formatAntigravity(ctx, compression) {
  const parts = [
    `## Goal\n${ctx.objective}`,
    `## Persona\n${ctx.role}`,
    `## Deliverables\n${formatBullets(ctx.deliverables)}`,
  ];

  const guardrails = compression === 'compact'
    ? ctx.constraints
    : dedupe([...ctx.constraints, ...ctx.nonGoals]);

  if (guardrails.length > 0) {
    parts.push(`## Guardrails\n${formatBullets(guardrails)}`);
  }

  if (compression !== 'compact' && ctx.verification.length > 0) {
    parts.push(`## Verification\n${formatBullets(ctx.verification)}`);
  }

  return parts.join('\n\n');
}

function formatCursor(ctx, compression) {
  const parts = [
    `## Role\n${ctx.role}`,
    `## Task\n${ctx.objective}\n\nDeliverables:\n${formatBullets(ctx.deliverables)}`,
  ];

  if (compression !== 'compact' && ctx.nonGoals.length > 0) {
    parts.push(`## Scope & Diff Boundaries\n${formatBullets(ctx.nonGoals)}`);
  }

  if (ctx.constraints.length > 0) {
    parts.push(`## Rules\n${formatBullets(ctx.constraints)}`);
  }

  if (compression !== 'compact' && ctx.verification.length > 0) {
    parts.push(`## Done Criteria\n${formatBullets(ctx.verification)}`);
  }

  return parts.join('\n\n');
}

function formatUniversal(ctx, compression) {
  if (compression === 'compact') {
    const lines = [
      `**Role:** ${ctx.role}`,
      `**Objective:** ${ctx.objective}`,
      `**Deliverables:** ${ctx.deliverables.join('; ')}`,
    ];
    if (ctx.constraints.length > 0) {
      lines.push(`**Constraints:** ${ctx.constraints.join('; ')}`);
    }
    return lines.join('\n');
  }

  const parts = [
    `**Role:** ${ctx.role}`,
    `**Objective:** ${ctx.objective}`,
    `**Deliverables:**\n${formatBullets(ctx.deliverables)}`,
  ];

  if (ctx.constraints.length > 0) {
    parts.push(`**Constraints:**\n${formatBullets(ctx.constraints)}`);
  }

  if (ctx.nonGoals.length > 0) {
    parts.push(`**Non-Goals:**\n${formatBullets(ctx.nonGoals)}`);
  }

  if (ctx.verification.length > 0) {
    parts.push(`**Verification:**\n${formatBullets(ctx.verification)}`);
  }

  return parts.join('\n\n');
}

const TARGET_FORMATTERS = {
  claude: formatClaude,
  codex: formatCodex,
  antigravity: formatAntigravity,
  cursor: formatCursor,
  universal: formatUniversal,
};

/**
 * Format an analyzed prompt into the requested target dialect and compression level.
 * @param {ReturnType<import('./analyzer.mjs').analyzePrompt>} analysis
 * @param {{ target?: string, compression?: string }} [options]
 * @returns {string}
 */
export function formatPrompt(analysis, options = {}) {
  const target = TARGETS.includes(options.target) ? options.target : 'universal';
  const compression = COMPRESSION_LEVELS.includes(options.compression)
    ? options.compression
    : 'balanced';

  const ctx = buildContext(analysis, compression);
  const formatter = TARGET_FORMATTERS[target] || formatUniversal;
  return formatter(ctx, compression).trim();
}
