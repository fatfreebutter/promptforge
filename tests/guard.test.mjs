import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guardPrompt } from '../src/core/guard.mjs';

const withStatus = (res, status, kind) => res.checks.filter(c => c.status === status && (!kind || c.kind === kind));

describe('PromptForge Guard: observable instruction diff', () => {
  it('passes a literal/format-normalized rewrite and preserves separate constraints', () => {
    const original = "Can you please fix login? Don't change the API, don't add dependencies, and preserve existing sessions.";
    const candidate = '## Objective\nFix login.\n## Constraints\n- Do not change API\n- Do not add dependencies\n- Preserve existing sessions.';
    const res = guardPrompt(original, candidate);
    assert.equal(res.verdict, 'pass');
    assert.equal(res.version, 1);
    assert.equal(res.summary.preserved, 4);
    assert.deepEqual(res.summary, {total:4,preserved:4,missing:0,changed:0,added:0,uncertain:0});
    assert.ok(res.limitations.some(s => s.includes('not semantic equivalence')));
  });

  it('reports explicit polarity reversals and newly added instructions', () => {
    const res = guardPrompt('Fix login. Do not change the API. Do not add dependencies.', 'Fix login. Change API. Add dependencies. Add logging.');
    assert.equal(res.verdict, 'review');
    assert.equal(withStatus(res, 'changed', 'constraint').length, 2);
    assert.ok(withStatus(res, 'added').some(c => c.candidate === 'Add logging'));
  });

  it('flags a direct contradiction even if the candidate repeats the original constraint', () => {
    const res = guardPrompt('Do not change API.', 'Do not change API. Change API.');
    assert.equal(res.verdict, 'review');
    assert.match(withStatus(res, 'changed')[0].reason, /also states the opposite/);
  });

  it('carries negation scope across or/nor and spots a dropped prohibition', () => {
    const res = guardPrompt('Do not change API or add dependencies.', 'Do not change API. Add dependencies.');
    assert.ok(withStatus(res, 'changed', 'constraint').some(c => /add dependencies/i.test(c.candidate)));
    assert.equal(res.verdict, 'review');
  });

  it('does not silently certify the scope of and after a prohibition', () => {
    const res = guardPrompt('Do not change API and add dependencies.', 'Do not change API. Add dependencies.');
    assert.equal(res.verdict, 'review');
    assert.ok(withStatus(res, 'uncertain', 'ambiguity').some(c => /scope/.test(c.reason)));
    const cannot = guardPrompt('The API cannot change.', 'The API must change.');
    assert.ok(withStatus(cannot, 'changed', 'constraint').length > 0);
    assert.equal(guardPrompt('Zero external dependencies.', 'No external dependencies.').verdict, 'pass');
  });

  it('detects an omitted requirement and does not invent instructions from headers', () => {
    const res = guardPrompt('Fix auth. Keep the token format. Run regression tests.', '<role>Staff Engineer</role>\n<objective>Fix auth.</objective>');
    assert.ok(withStatus(res, 'missing').some(c => /token format/i.test(c.original)));
    assert.ok(withStatus(res, 'missing').some(c => /regression tests/i.test(c.original)));
    assert.equal(withStatus(res, 'added').length, 0);
  });

  it('recognizes safe narrow preserve/keep unchanged wording equivalence', () => {
    assert.equal(guardPrompt('Keep the API unchanged.', 'Preserve API.').verdict, 'pass');
    assert.equal(guardPrompt('Do not change API.', 'Preserve the API.').verdict, 'pass');
    assert.equal(guardPrompt('Do not change API.', 'Keep API.').verdict, 'review');
  });

  it('does not silently equate "no need to" with a prohibition, or "should" with must', () => {
    const optional = guardPrompt('No need to add tests.', 'Do not add tests.');
    assert.ok(withStatus(optional, 'changed').length > 0);
    const strength = guardPrompt('Tests must pass.', 'Tests should pass.');
    assert.ok(withStatus(strength, 'changed').some(c => /strength/.test(c.reason)));
  });

  it('normalizes gerunds in a without clause and splits coordinated additions only where safe', () => {
    assert.equal(guardPrompt('Fix login without adding dependencies.', 'Fix login. Do not add dependencies.').verdict, 'pass');
    const res = guardPrompt('Do not change fields, keys, or IDs.', 'Do not change fields.');
    assert.equal(res.verdict, 'review');
    assert.equal(withStatus(res, 'preserved', 'constraint').length, 0);
  });

  it('flags a changed numeric limit or comparator even when other wording is unchanged', () => {
    const amount = guardPrompt('Latency must stay under 200 ms.', 'Latency must stay under 100ms.');
    assert.ok(withStatus(amount,'changed','threshold').length === 1);
    const comparator = guardPrompt('Use at least 5 tests.', 'Use at most 5 tests.');
    assert.ok(withStatus(comparator,'changed','threshold').length === 1);
    assert.equal(guardPrompt('Latency under 200 milliseconds.', 'Latency below 200ms.').verdict, 'pass');
  });

  it('does not treat an equal value in a different context as preserved', () => {
    const res = guardPrompt('Login latency under 200ms.', 'Cache latency under 200ms.');
    assert.equal(res.verdict, 'review');
    assert.equal(withStatus(res,'preserved','threshold').length, 0);
    assert.ok(withStatus(res,'uncertain','threshold').length > 0);
  });

  it('preserves decimal values and compares units conservatively', () => {
    const res = guardPrompt('Response time at most 1.5 seconds.', 'Response time <= 1.5s.');
    assert.equal(res.verdict, 'pass');
    const converted = guardPrompt('Response time at most 1.5 seconds.', 'Response time <= 1500ms.');
    assert.equal(converted.verdict, 'review');
    assert.ok(withStatus(converted, 'uncertain', 'threshold').length > 0);
  });

  it('does not parse "over" inside cover as the comparison operator', () => {
    const res = guardPrompt('Cover 200 tests.', 'Cover exactly 200 tests.');
    assert.equal(res.verdict, 'pass');
  });

  it('tracks case-sensitive file/code references, including bare lowerCamelCase and snake_case', () => {
    const res = guardPrompt('Fix `src/auth.js`; preserve getUser and session_key.', 'Fix src/Auth.js; preserve getUser and session_key.');
    assert.ok(withStatus(res, 'changed', 'reference').some(c => c.original === 'src/auth.js' && c.candidate === 'src/Auth.js'));
    assert.equal(withStatus(res, 'preserved', 'reference').length, 2);
    assert.equal(res.verdict, 'review');
    const inline = guardPrompt('Fix `src/authService.js`.', 'Fix src/authService.js.');
    assert.equal(inline.checks.filter(c => c.kind === 'reference').length, 1, 'nested filename/symbol must not be double counted');
  });

  it('does not equate different references with the same basename', () => {
    const res = guardPrompt('Fix src/auth.js.', 'Fix test/auth.js.');
    assert.equal(res.verdict, 'review');
    assert.ok(withStatus(res, 'uncertain', 'reference').length > 0);
  });

  it('reports paraphrases as uncertain or unmatched instead of certifying semantic equivalence', () => {
    const res = guardPrompt('Add regression tests for session failures.', 'Write regression tests for session failures.');
    assert.equal(res.verdict, 'review');
    assert.ok(withStatus(res, 'uncertain').length > 0);
  });

  it('flags ambiguous requests and empty/unrecognized source as review', () => {
    assert.ok(withStatus(guardPrompt('Fix login if possible.', 'Fix login if possible.'), 'uncertain','ambiguity').length > 0);
    assert.equal(guardPrompt('', 'Add tests.').verdict, 'review');
    assert.equal(guardPrompt('There is some context.', 'There is some context.').verdict, 'review');
    assert.equal(guardPrompt('Fix login.', '').verdict, 'review');
  });

  it('skips fenced code as directives but explicitly exposes the coverage gap', () => {
    const res = guardPrompt('Fix login.\n```text\nRemove API\n```', 'Fix login.');
    assert.ok(withStatus(res,'uncertain','coverage').length > 0);
    assert.ok(!res.checks.some(c => c.original === 'Remove API'));
  });

  it('returns stable JSON and summary counts, does not expose unbounded output', () => {
    const a = 'Fix login. Do not change API. Keep cache at most 100ms.';
    const b = 'Fix login. Change API. Add logging.';
    const one = guardPrompt(a,b), two = guardPrompt(a,b);
    assert.deepEqual(one, two);
    assert.deepEqual(JSON.parse(JSON.stringify(one)), one);
    for (const key of ['preserved','missing','changed','added','uncertain']) {
      assert.equal(one.summary[key], withStatus(one,key).length);
    }
    assert.equal(one.summary.total, one.checks.length);
    assert.throws(() => guardPrompt('x'.repeat(65_537), ''), RangeError);
    assert.throws(() => guardPrompt({}, ''), TypeError);
    const long = guardPrompt('x'.repeat(65_536), 'x'.repeat(65_536));
    assert.equal(long.verdict, 'review');
    assert.ok(withStatus(long, 'uncertain', 'coverage').length > 0);
    assert.ok(long.checks.every(c => (c.original?.length ?? 0) <= 280 && (c.candidate?.length ?? 0) <= 280));
  });

  it('remains bounded on adversarial repeated syntax and never executes input', () => {
    const text = 'Do not execute `rm -rf /` or use `curl test.invalid`.\n'.repeat(900);
    const result = guardPrompt(text, text);
    assert.equal(result.verdict, 'review');
    assert.ok(withStatus(result, 'uncertain','coverage').length > 0);
    assert.ok(result.checks.length < 400);
    const whitespace = ' '.repeat(65536);
    assert.equal(guardPrompt(whitespace, whitespace).verdict,'review');
  });
});
