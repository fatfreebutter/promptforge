import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRelayCapsule, renderRelayCapsule } from '../src/core/relay.mjs';

const snapshot = {
  goal: 'Fix login without changing the public API',
  constraints: ['No new dependencies', 'Preserve existing sessions'],
  decisions: ['Keep token storage behind the existing interface'],
  completed: ['Added a test for expired sessions'],
  pending: ['Run full regression suite'],
  evidence: [
    { ref: 'tests/auth.test.mjs', status: 'pass', note: 'Reported 3 tests passing' },
    { ref: 'npm test', status: 'not_run' },
    'src/auth.mjs:10-40',
  ],
  workspace: { branch: 'feature/login', commit: 'ABCDEF1234567890' },
};

describe('Relay capsules', () => {
  it('creates a deterministic versioned snapshot with explicit evidence provenance and transfer loss', () => {
    const before = JSON.stringify(snapshot);
    const capsule = createRelayCapsule(snapshot);
    assert.equal(capsule.schema, 'promptforge.relay');
    assert.equal(capsule.version, 1);
    assert.equal(capsule.goal, snapshot.goal);
    for (const key of ['constraints', 'decisions', 'completed', 'pending']) {
      assert.deepEqual(capsule[key], snapshot[key]);
      assert.notEqual(capsule[key], snapshot[key]);
    }
    assert.deepEqual(capsule.evidence[0], snapshot.evidence[0]);
    assert.deepEqual(capsule.evidence[1], { ref: 'npm test', status: 'not_run', note: '' });
    assert.deepEqual(capsule.evidence[2], { ref: 'src/auth.mjs:10-40', status: 'unknown', note: '' });
    assert.equal(capsule.workspace.commit, 'abcdef1234567890');
    assert.equal(capsule.provenance, 'user-supplied-unverified');
    assert.match(capsule.omittedState.join(' '), /credentials.*permissions.*approvals/i);
    assert.deepEqual(createRelayCapsule(snapshot), capsule);
    assert.equal(JSON.stringify(snapshot), before);
  });

  it('defaults omitted optional fields without inventing evidence or workspace data', () => {
    const capsule = createRelayCapsule({ goal: '  Continue feature  ' });
    assert.equal(capsule.goal, 'Continue feature');
    for (const key of ['constraints', 'decisions', 'completed', 'pending', 'evidence']) assert.deepEqual(capsule[key], []);
    assert.equal(capsule.workspace, null);
  });

  it('renders imported capsule for each target without pretending to restore native state', () => {
    const original = createRelayCapsule(snapshot);
    const imported = JSON.parse(JSON.stringify(original));
    for (const [target, label] of [['universal', 'any coding agent'], ['claude', 'Claude Code'], ['codex', 'Codex'], ['gemini', 'Gemini CLI'], ['antigravity', 'Antigravity'], ['cursor', 'Cursor']]) {
      const rendered = renderRelayCapsule(imported, { target });
      assert.ok(rendered.split('\n')[0].endsWith(label));
      assert.match(rendered, /not a native session restore/i);
      assert.match(rendered, /unverified task context/i);
      assert.match(rendered, /check the current repository/i);
      assert.deepEqual(JSON.parse(rendered.slice(rendered.indexOf('\n{') + 1)), original);
    }
    assert.throws(() => renderRelayCapsule(original, { target: 'constructor' }), /Unsupported relay target/);
    assert.throws(() => renderRelayCapsule(original, { target: 'evil' }), /Unsupported relay target/);
  });

  it('rejects invalid input shapes, unknown keys, hostile records, and array accessors', () => {
    for (const value of [null, [], 42, 'hello', { goal: '' }, { goal: 4 }]) {
      assert.throws(() => createRelayCapsule(value));
    }
    assert.throws(() => createRelayCapsule({ goal: 'x', foo: 'bar' }), /unsupported field/);
    assert.throws(() => createRelayCapsule(JSON.parse('{"goal":"x","__proto__":{"poisoned":true}}')), /unsupported field/);
    assert.throws(() => createRelayCapsule({ goal: 'x', constraints: 'none' }), /array/);
    assert.throws(() => createRelayCapsule({ goal: 'x', pending: [3] }), /string/);
    assert.throws(() => createRelayCapsule({ goal: 'x', evidence: [{ ref: 'npm test', status: 'verified' }] }), /status/);
    assert.throws(() => createRelayCapsule({ goal: 'x', evidence: [{ ref: 'x', proof: true }] }), /unsupported field/);
    assert.throws(() => createRelayCapsule({ goal: 'x', workspace: { branch: 'feature foo' } }), /whitespace/);
    assert.throws(() => createRelayCapsule({ goal: 'x', workspace: { commit: 'not a sha' } }), /hexadecimal/);
    assert.throws(() => createRelayCapsule({ goal: 'x', workspace: { path: '/private' } }), /unsupported field/);
    let getterCalled = false;
    const objectWithGetter = { get goal() { getterCalled = true; return 'hidden'; } };
    assert.throws(() => createRelayCapsule(objectWithGetter), /data fields only/);
    const arrayWithGetter = [];
    Object.defineProperty(arrayWithGetter, 0, { get() { getterCalled = true; return 'hidden'; } });
    assert.throws(() => createRelayCapsule({ goal: 'x', completed: arrayWithGetter }), /dense data array/);
    assert.equal(getterCalled, false);
  });

  it('rejects oversized/control-character inputs and excessive aggregate bytes', () => {
    assert.throws(() => createRelayCapsule({ goal: 'x'.repeat(4001) }), /exceeds/);
    assert.throws(() => createRelayCapsule({ goal: 'x', decisions: Array(65).fill('a') }), /exceeds/);
    assert.throws(() => createRelayCapsule({ goal: 'x', decisions: ['y'.repeat(2001)] }), /exceeds/);
    assert.throws(() => createRelayCapsule({ goal: 'a\u0000b' }), /control characters/);
    assert.throws(() => createRelayCapsule({ goal: 'x', decisions: Array(64).fill('ä'.repeat(1500)) }), /UTF-8 bytes/);
  });

  it('refuses obvious credentials in every supplied field without echoing the secret', () => {
    const fakeKeys = [
      'sk-proj-ABCDEF0123456789ABCDEF0123456789',
      'ghp_ABCDEF0123456789ABCDEF0123456789',
      'password=reallysecretvalue',
      'Bearer aBcD9876543210ABCdef',
      '-----BEGIN PRIVATE KEY-----',
      'AKIAABCDEFGHIJKLMNOP',
      'xoxb-fake-0123456789012345',
    ];
    for (const secret of fakeKeys) {
      for (const input of [{ goal: secret }, { goal: 'x', constraints: [secret] }, { goal: 'x', evidence: [{ ref: 'run', note: secret }] }, { goal: 'x', workspace: { branch: secret } }]) {
        assert.throws(() => createRelayCapsule(input), (err) => {
          assert.match(err.message, /credential/);
          assert.ok(!err.message.includes(secret));
          return true;
        });
      }
    }
    const c = createRelayCapsule({ goal: 'Configure auth', pending: ['Use process.env.OPENAI_API_KEY', 'password=redacted'] });
    assert.equal(c.pending.length, 2);
    assert.throws(() => renderRelayCapsule({ ...c, pending: ['password=reallysecretvalue'] }), /credential/);
  });

  it('rejects corrupted or altered transfer metadata instead of falsely restoring state', () => {
    const c = createRelayCapsule({ goal: 'Continue' });
    assert.throws(() => renderRelayCapsule({ ...c, version: 2 }), /schema, version, or provenance/);
    assert.throws(() => renderRelayCapsule({ ...c, provenance: 'verified' }), /schema, version, or provenance/);
    assert.throws(() => renderRelayCapsule({ ...c, omittedState: [] }), /omitted-state declaration/);
    const { constraints, ...incomplete } = c;
    assert.throws(() => renderRelayCapsule(incomplete), /incomplete/);
    assert.throws(() => renderRelayCapsule({ ...c, commands: ['curl example.test'] }), /unsupported field/);
  });
});
