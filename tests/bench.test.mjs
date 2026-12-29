import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { benchmarkPrompts, defaultBenchCases } from '../src/core/bench.mjs';
import { optimizePrompt } from '../src/core/index.mjs';

const oneCase = (prompt, expected) => [{ id: 'example', prompt, expected }];

function checkCounts(result) {
  const { summary, cases } = result;
  assert.equal(summary.cases, cases.length);
  assert.equal(summary.totalChecks, cases.flatMap((c) => c.criteria).length);
  assert.equal(summary.requiredChecks, summary.preserved + summary.missing);
  assert.equal(summary.forbiddenChecks, summary.forbiddenAbsent + summary.forbiddenAdded);
  assert.equal(summary.totalChecks,
    summary.requiredChecks + summary.forbiddenChecks + summary.invalidBaselineChecks);
  assert.equal(summary.originalEstimatedTokens,
    cases.reduce((sum, item) => sum + item.originalEstimatedTokens, 0));
  assert.equal(summary.optimizedEstimatedTokens,
    cases.reduce((sum, item) => sum + item.optimizedEstimatedTokens, 0));
  assert.equal(summary.estimatedTokensSaved,
    summary.originalEstimatedTokens - summary.optimizedEstimatedTokens);
  assert.equal(summary.estimatedSavingsPercent,
    Math.round(summary.estimatedTokensSaved * 100 / summary.originalEstimatedTokens));
  if (summary.requiredChecks > 0) {
    assert.equal(summary.retentionPercent, Math.round(100 * summary.preserved / summary.requiredChecks));
  } else {
    assert.equal(summary.retentionPercent, null);
  }
}

describe('PromptForge offline Bench', () => {
  it('uses the same deterministic optimizer and heuristic counts, even when token size increases', async () => {
    const prompt = 'Fix typo in docs.';
    const cases = oneCase(prompt, ['Fix typo in docs']);
    const options = { target: 'codex', compression: 'balanced' };
    const result = await benchmarkPrompts(cases, options);
    const actual = await optimizePrompt(prompt, { ...options, useLlm: false });
    const item = result.cases[0];
    assert.equal(result.method, 'deterministic-offline');
    assert.equal(result.tokenCountType, 'heuristic-estimate');
    assert.equal(result.criteriaMethod, 'literal-text-match');
    assert.equal(result.target, options.target);
    assert.equal(result.compression, options.compression);
    assert.equal(item.prompt, prompt);
    assert.equal(item.optimizedPrompt, actual.optimizedPrompt);
    assert.equal(item.originalEstimatedTokens, actual.metrics.rawTokens);
    assert.equal(item.optimizedEstimatedTokens, actual.metrics.optimizedTokens);
    // Existing structured formatter expands minimal prompts. Show the negative
    // saving instead of clamping it to zero or marketing it as reduced cost.
    assert.ok(item.estimatedTokensSaved < 0);
    assert.ok(item.estimatedSavingsPercent < 0);
    assert.ok(result.summary.estimatedSavingsPercent < 0);
    assert.ok(result.limitations.some((note) => /not.*provider tokenizer/i.test(note)));
    assert.ok(result.limitations.some((note) => /no model calls/i.test(note)));
    checkCounts(result);
  });

  it('distinguishes preserved required, missing required, and absent or added forbidden phrases', async () => {
    const result = await benchmarkPrompts(oneCase(
      'Fix login bug. Preserve existing sessions. Do not change the API.',
      [
        'Fix login bug',
        'Preserve existing sessions',
        'Do not change the API',
        { literal: 'Run relevant tests/checks and verify zero regressions', kind: 'forbidden' },
        { literal: 'Delete all user accounts', kind: 'forbidden' },
      ],
    ));
    const statuses = result.cases[0].criteria.map(({ status }) => status);
    assert.deepEqual(statuses, ['preserved', 'missing', 'preserved', 'added', 'absent']);
    assert.equal(result.summary.requiredChecks, 3);
    assert.equal(result.summary.preserved, 2);
    assert.equal(result.summary.missing, 1);
    assert.equal(result.summary.forbiddenAdded, 1);
    assert.equal(result.summary.forbiddenAbsent, 1);
    assert.equal(result.summary.retentionPercent, 67);
    checkCounts(result);
  });

  it('flags contradictory or invented benchmark expectations as invalid baselines, not passed or lost constraints', async () => {
    const result = await benchmarkPrompts(oneCase('Fix login bug.', [
      { literal: 'login bug', kind: 'forbidden' },
      'login bug', // opposite of the preceding criterion; original contains it
      'invented requirement never in source',
      'Run relevant tests/checks and verify zero regressions', // optimizer inserts this, source did not request it
    ]));
    assert.deepEqual(result.cases[0].criteria.map(({ status }) => status), [
      'invalid-baseline', 'preserved', 'invalid-baseline', 'invalid-baseline',
    ]);
    assert.equal(result.summary.invalidBaselineChecks, 3);
    assert.equal(result.summary.requiredChecks, 1);
    assert.equal(result.summary.forbiddenChecks, 0);
    assert.equal(result.cases[0].criteria[3].optimizedPresent, true);
    checkCounts(result);
  });

  it('normalizes whitespace, defaults to case-insensitive matching, honors case-sensitive literals and word boundaries', async () => {
    const result = await benchmarkPrompts(oneCase('Fix   Login\ttypo in APIClient and /users.', [
      'fix login typo',
      { literal: 'Login', caseSensitive: true },
      { literal: 'login', caseSensitive: true },
      'API',
      '/user',
    ]));
    const matches = result.cases[0].criteria.map(({ status, originalPresent }) => [status, originalPresent]);
    assert.deepEqual(matches, [
      ['preserved', true], ['preserved', true], ['invalid-baseline', false],
      ['invalid-baseline', false], ['invalid-baseline', false],
    ]);
    checkCounts(result);
  });

  it('does not count missing-baseline criteria as retention failures or fabricate a retention score', async () => {
    const result = await benchmarkPrompts(oneCase('Build parser.', ['Unrequested literal']));
    assert.equal(result.summary.requiredChecks, 0);
    assert.equal(result.summary.missing, 0);
    assert.equal(result.summary.retentionPercent, null);
    checkCounts(result);
  });

  it('provides frozen synthetic fixtures and stable reproducible results', async () => {
    assert.ok(defaultBenchCases.length >= 5);
    assert.ok(Object.isFrozen(defaultBenchCases));
    assert.ok(Object.isFrozen(defaultBenchCases[0]));
    assert.ok(Object.isFrozen(defaultBenchCases[0].expected));
    assert.ok(Object.isFrozen(defaultBenchCases[0].expected[0]));
    const a = await benchmarkPrompts();
    const b = await benchmarkPrompts();
    assert.deepEqual(a, b);
    assert.equal(a.summary.invalidBaselineChecks, 0);
    assert.equal(a.summary.cases, defaultBenchCases.length);
    checkCounts(a);
  });

  it('never accesses remote models even when an API key happens to be configured', async () => {
    const originalFetch = globalThis.fetch;
    const originalEnv = process.env.OPENAI_API_KEY;
    let fetchCalls = 0;
    try {
      process.env.OPENAI_API_KEY = 'test-key-not-real';
      globalThis.fetch = () => { fetchCalls += 1; throw new Error('network is not allowed in benchmark'); };
      const result = await benchmarkPrompts(oneCase('Fix CLI bug.', ['CLI bug']));
      assert.equal(result.method, 'deterministic-offline');
      assert.equal(fetchCalls, 0);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalEnv === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = originalEnv;
    }
  });

  it('rejects invalid, duplicate, sparse, and oversized inputs before optimizing', async () => {
    await assert.rejects(benchmarkPrompts([]), /1 to 100/);
    await assert.rejects(benchmarkPrompts(new Array(2)), /must be an object/);
    await assert.rejects(benchmarkPrompts(oneCase('', ['x'])), /prompt must be non-empty/);
    await assert.rejects(benchmarkPrompts(oneCase('x'.repeat(24001), ['x'])), /max 24000/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', [])), /expected literal criteria/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', new Array(1))), /must be text or an object/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', ['   '])), /literal text/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', [{ literal: 'bug', kind: 'maybe' }])), /kind must be/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', [{ literal: 'bug', caseSensitive: 'yes' }])), /must be boolean/);
    await assert.rejects(benchmarkPrompts(oneCase('Fix bug.', ['fix bug', 'FIX   bug'])), /duplicate criterion/);
    await assert.rejects(benchmarkPrompts([...oneCase('Fix bug.', ['bug']), ...oneCase('Other.', ['Other'])]), /Duplicate benchmark case id/);
    const oversized = Array.from({ length: 22 }, (_, i) => ({ id: `c-${i}`, prompt: 'x'.repeat(24000), expected: ['x'] }));
    await assert.rejects(benchmarkPrompts(oversized), /total characters/);
    await assert.rejects(benchmarkPrompts(undefined, { useLlm: true }), /offline only/);
    await assert.rejects(benchmarkPrompts(undefined, { target: 'unknown' }), /Unsupported benchmark target/);
    await assert.rejects(benchmarkPrompts(undefined, { compression: 'unknown' }), /Unsupported compression/);
  });
});
