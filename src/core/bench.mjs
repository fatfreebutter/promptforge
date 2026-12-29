import { optimizePrompt } from './index.mjs';
import { selectGuardedCandidate } from './guarded.mjs';
import { TARGETS, COMPRESSION_LEVELS } from './formatters.mjs';

// Keep fixtures small and synthetic so the benchmark can also run in a browser.
// A criterion checks literal text, not the meaning or execution of the instruction.
const builtInCases = [
  {
    id: 'login-constraints',
    prompt: 'Hey please fix the login bug in auth.mjs. Do not change the API. Do not add dependencies. Preserve existing sessions. Run npm test.',
    expected: [
      { literal: 'auth.mjs', caseSensitive: true },
      'Do not change the API',
      'Do not add dependencies',
      'Preserve existing sessions',
      'npm test',
    ],
  },
  {
    id: 'database-limits',
    prompt: 'Fix slow queries in /users. Preserve the response schema. Keep p95 latency below 150 ms. Use PostgreSQL. Do not introduce Redis.',
    expected: [
      { literal: '/users', caseSensitive: true },
      'Preserve the response schema',
      'below 150 ms',
      'PostgreSQL',
      'Do not introduce Redis',
    ],
  },
  {
    id: 'design-accessibility',
    prompt: 'Build a responsive login dialog in React. Support keyboard navigation and WCAG AA. The dialog must close with Escape. Do not change the brand colors.',
    expected: ['keyboard navigation', 'WCAG AA', 'close with Escape', 'Do not change the brand colors'],
  },
  {
    id: 'offline-tooling',
    prompt: 'Build a CLI for Node.js >= 20. Use no external dependencies. Keep it offline-first. Write results to stdout. Exit with code 2 on invalid input.',
    expected: ['Node.js >= 20', 'no external dependencies', 'offline-first', 'stdout', 'code 2'],
  },
  {
    id: 'documentation-only',
    prompt: 'Write README documentation for the parser. Update only README.md. Do not modify source files. This is a documentation-only change.',
    expected: [
      'Update only README.md',
      'Do not modify source files',
      'documentation-only',
      // Explicitly check for a phrase not requested by this source. Detection
      // is textual; its presence is not by itself proof of a scope violation.
      { literal: 'Run unit/integration tests', kind: 'forbidden' },
    ],
  },
  {
    id: 'minimal-prompt',
    prompt: 'Fix typo in docs.',
    expected: ['Fix typo in docs'],
  },
];

// Freeze exported fixture cases to prevent modifications affecting later runs.
export const defaultBenchCases = Object.freeze(builtInCases.map((entry) => Object.freeze({
  ...entry,
  expected: Object.freeze(entry.expected.map((criterion) => (
    typeof criterion === 'string' ? criterion : Object.freeze({ ...criterion })
  ))),
})));

const MAX_CASES = 100;
const MAX_PROMPT_CHARS = 24_000;
const MAX_CRITERIA_PER_CASE = 32;
const MAX_LITERAL_CHARS = 500;
const MAX_TOTAL_CHARS = 500_000;

const LIMITATIONS = Object.freeze([
  'Token counts use PromptForge’s heuristic estimator, not a provider tokenizer, API usage records, or measured cost.',
  'Criteria are manually supplied literal phrases with whitespace normalized and optional case sensitivity. They do not prove semantic equivalence, preserve paraphrases, or interpret negation.',
  'A required phrase absent from the source or a forbidden phrase already present in the source is an invalid baseline check, excluded from retention/addition counts.',
  'A forbidden phrase newly present in the candidate is a textual signal for review, not proof of an invented or contradictory instruction.',
  'No coding agents are run, no generated code is executed, and no model calls occur. Task success, runtime and real token consumption are not measured.',
]);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeText(text, caseSensitive) {
  const normalized = text.trim().replace(/\s+/gu, ' ');
  return caseSensitive ? normalized : normalized.toLowerCase();
}

function isWordChar(char) {
  return char !== undefined && /[\p{L}\p{N}_]/u.test(char);
}

function literalPresent(text, literal, caseSensitive) {
  const haystack = normalizeText(text, caseSensitive);
  const needle = normalizeText(literal, caseSensitive);
  // Avoid accepting e.g. API in APIClient or '/user' in '/users'.
  // Use exact punctuation and Unicode-aware word boundaries where meaningful.
  const requireLeft = isWordChar(needle[0]);
  const requireRight = isWordChar(needle.at(-1));
  let offset = haystack.indexOf(needle);
  while (offset !== -1) {
    const leftOK = !requireLeft || !isWordChar(haystack[offset - 1]);
    const rightOK = !requireRight || !isWordChar(haystack[offset + needle.length]);
    if (leftOK && rightOK) return true;
    offset = haystack.indexOf(needle, offset + 1);
  }
  return false;
}

function validateOptions(options) {
  if (!isObject(options)) throw new TypeError('Benchmark options must be an object.');
  for (const key of Object.keys(options)) {
    if (key !== 'target' && key !== 'compression') {
      throw new TypeError(`Unsupported benchmark option: ${key}. Benchmark runs offline only.`);
    }
  }
  const { target = 'universal', compression = 'balanced' } = options;
  if (!TARGETS.includes(target)) throw new RangeError(`Unsupported benchmark target: ${String(target)}.`);
  if (!COMPRESSION_LEVELS.includes(compression)) throw new RangeError(`Unsupported compression: ${String(compression)}.`);
  return { target, compression };
}

function validateCases(cases) {
  if (!Array.isArray(cases) || cases.length === 0 || cases.length > MAX_CASES) {
    throw new RangeError(`Provide 1 to ${MAX_CASES} benchmark cases.`);
  }
  const ids = new Set();
  let totalChars = 0;
  // Array.from visits sparse arrays too, rejecting missing entries instead of
  // silently skipping them and inflating the result's denominators.
  return Array.from(cases, (entry, i) => {
    if (!isObject(entry)) throw new TypeError(`Case ${i + 1} must be an object.`);
    const { id, prompt, expected } = entry;
    if (typeof id !== 'string' || id.trim().length === 0 || id.length > 80) {
      throw new TypeError(`Case ${i + 1} requires a non-empty id (max 80 characters).`);
    }
    if (ids.has(id)) throw new TypeError(`Duplicate benchmark case id: ${id}.`);
    ids.add(id);
    if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > MAX_PROMPT_CHARS) {
      throw new TypeError(`Case ${id}: prompt must be non-empty text (max ${MAX_PROMPT_CHARS} characters).`);
    }
    if (!Array.isArray(expected) || expected.length === 0 || expected.length > MAX_CRITERIA_PER_CASE) {
      throw new RangeError(`Case ${id}: provide 1 to ${MAX_CRITERIA_PER_CASE} expected literal criteria.`);
    }
    totalChars += prompt.length + id.length;
    const seen = new Set();
    const criteria = Array.from(expected, (criterion, k) => {
      const spec = typeof criterion === 'string' ? { literal: criterion } : criterion;
      if (!isObject(spec)) throw new TypeError(`Case ${id}: criterion ${k + 1} must be text or an object.`);
      const { literal, kind = 'required', caseSensitive = false } = spec;
      if (typeof literal !== 'string' || literal.trim().length === 0 || literal.length > MAX_LITERAL_CHARS) {
        throw new TypeError(`Case ${id}: criterion ${k + 1} requires non-empty literal text (max ${MAX_LITERAL_CHARS} characters).`);
      }
      if (!['required', 'forbidden'].includes(kind)) {
        throw new TypeError(`Case ${id}: criterion ${k + 1} kind must be required or forbidden.`);
      }
      if (typeof caseSensitive !== 'boolean') {
        throw new TypeError(`Case ${id}: criterion ${k + 1} caseSensitive must be boolean.`);
      }
      const key = JSON.stringify([kind, caseSensitive, normalizeText(literal, caseSensitive)]);
      if (seen.has(key)) throw new TypeError(`Case ${id}: duplicate criterion ${k + 1}.`);
      seen.add(key);
      totalChars += literal.length;
      if (totalChars > MAX_TOTAL_CHARS) {
        throw new RangeError(`Benchmark input exceeds ${MAX_TOTAL_CHARS} total characters.`);
      }
      return { literal, kind, caseSensitive };
    });
    return { id, prompt, criteria };
  });
}

function scoreCriterion(criterion, original, optimized) {
  const { literal, kind, caseSensitive } = criterion;
  const originalPresent = literalPresent(original, literal, caseSensitive);
  const optimizedPresent = literalPresent(optimized, literal, caseSensitive);
  const correctBaseline = kind === 'required' ? originalPresent : !originalPresent;
  let status;
  let reason;
  if (!correctBaseline) {
    status = 'invalid-baseline';
    reason = kind === 'required'
      ? 'Required literal is already absent from the original.'
      : 'Forbidden literal is already present in the original.';
  } else if (kind === 'required') {
    status = optimizedPresent ? 'preserved' : 'missing';
    reason = optimizedPresent
      ? 'Required literal occurs in both texts.'
      : 'Required literal occurs in original but not optimized text.';
  } else {
    status = optimizedPresent ? 'added' : 'absent';
    reason = optimizedPresent
      ? 'Forbidden literal occurs only in the optimized text; review the context.'
      : 'Forbidden literal is absent from both texts.';
  }
  return { literal, kind, caseSensitive, status, originalPresent, optimizedPresent, reason };
}

function savingsPercent(original, saved) {
  return original === 0 ? 0 : Math.round((saved / original) * 100);
}

/**
 * Run a reproducible text-only benchmark against PromptForge's deterministic
 * optimizer. Inputs and outputs are text, never executed. No measured model
 * token usage, coding-agent result, or semantic judgment is returned.
 *
 * @param {{id:string,prompt:string,expected:(string|{literal:string,kind?:'required'|'forbidden',caseSensitive?:boolean})[]}[]} [cases]
 * @param {{target?:string,compression?:string}} [options]
 */
export async function benchmarkPrompts(cases = defaultBenchCases, options = {}) {
  const { target, compression } = validateOptions(options);
  const validatedCases = validateCases(cases);
  const results = [];
  const summary = {
    cases: validatedCases.length,
    originalEstimatedTokens: 0,
    optimizedEstimatedTokens: 0,
    estimatedTokensSaved: 0,
    estimatedSavingsPercent: 0,
    totalChecks: 0,
    requiredChecks: 0,
    preserved: 0,
    missing: 0,
    forbiddenChecks: 0,
    forbiddenAbsent: 0,
    forbiddenAdded: 0,
    invalidBaselineChecks: 0,
    retentionPercent: null,
    guardedEstimatedTokens: 0,
    guardedPreserved: 0,
    guardedMissing: 0,
    guardedForbiddenAdded: 0,
    guardedFallbacks: 0,
  };

  for (const { id, prompt, criteria } of validatedCases) {
    const optimized = await optimizePrompt(prompt, { target, compression, useLlm: false });
    const { rawTokens: originalEstimatedTokens, optimizedTokens: optimizedEstimatedTokens } = optimized.metrics;
    const estimatedTokensSaved = originalEstimatedTokens - optimizedEstimatedTokens;
    const checks = criteria.map((criterion) => scoreCriterion(criterion, prompt, optimized.optimizedPrompt));
    const gated = selectGuardedCandidate(prompt, optimized);
    const gatedChecks = criteria.map(criterion => scoreCriterion(criterion, prompt, gated.optimizedPrompt));
    summary.guardedEstimatedTokens += gated.metrics.optimizedTokens;
    summary.guardedFallbacks += gated.gate.decision === 'original' ? 1 : 0;
    summary.guardedPreserved += gatedChecks.filter(check => check.status === 'preserved').length;
    summary.guardedMissing += gatedChecks.filter(check => check.status === 'missing').length;
    summary.guardedForbiddenAdded += gatedChecks.filter(check => check.status === 'added').length;
    for (const check of checks) {
      summary.totalChecks += 1;
      if (check.status === 'invalid-baseline') summary.invalidBaselineChecks += 1;
      else if (check.kind === 'required') {
        summary.requiredChecks += 1;
        if (check.status === 'preserved') summary.preserved += 1;
        else summary.missing += 1;
      } else {
        summary.forbiddenChecks += 1;
        if (check.status === 'added') summary.forbiddenAdded += 1;
        else summary.forbiddenAbsent += 1;
      }
    }
    summary.originalEstimatedTokens += originalEstimatedTokens;
    summary.optimizedEstimatedTokens += optimizedEstimatedTokens;
    summary.estimatedTokensSaved += estimatedTokensSaved;
    results.push({
      id,
      prompt,
      optimizedPrompt: optimized.optimizedPrompt,
      originalEstimatedTokens,
      optimizedEstimatedTokens,
      estimatedTokensSaved,
      estimatedSavingsPercent: savingsPercent(originalEstimatedTokens, estimatedTokensSaved),
      criteria: checks,
      guarded: { decision: gated.gate.decision, reasons: gated.gate.reasons, estimatedTokens: gated.metrics.optimizedTokens, prompt: gated.optimizedPrompt, criteria: gatedChecks },
    });
  }
  summary.estimatedSavingsPercent = savingsPercent(summary.originalEstimatedTokens, summary.estimatedTokensSaved);
  summary.retentionPercent = summary.requiredChecks === 0
    ? null
    : Math.round(summary.preserved * 100 / summary.requiredChecks);

  return {
    version: 1,
    method: 'deterministic-offline',
    target,
    compression,
    tokenCountType: 'heuristic-estimate',
    criteriaMethod: 'literal-text-match',
    summary,
    cases: results,
    limitations: [...LIMITATIONS, 'The conservative Guard gate keeps the original verbatim when review or token expansion is flagged; preserving the original is not an improvement to its clarity or proof of task quality.'],
  };
}
