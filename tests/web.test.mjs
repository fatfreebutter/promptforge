import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { startWebServer } from '../src/web/server.mjs';

describe('PromptForge Web Server', () => {
  let server = null;
  let baseUrl = '';
  let bindError = null;

  before(async () => {
    try {
      const started = await startWebServer({ port: 0, host: '127.0.0.1' });
      server = started.server;
      baseUrl = started.url;
      await fetch(`${baseUrl}/api/personas`);
    } catch (err) {
      const code = err?.code || err?.cause?.code;
      if (code === 'EPERM' || code === 'EACCES') {
        bindError = err?.cause || err;
      } else {
        throw err;
      }
    }
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  function skipIfSandboxBlocked(t) {
    if (bindError) {
      t.skip(`Skipping live socket test due to sandbox ${bindError.code}: ${bindError.message}`);
      return true;
    }
    return false;
  }

  it('GET / serves index.html', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.ok(html.includes('<html') || html.includes('<!DOCTYPE html'), 'Expected HTML document');
  });

  it('GET /styles.css serves CSS', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/styles.css`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/css/);
    const css = await res.text();
    assert.ok(css.length > 0);
  });

  it('GET /app.js serves JavaScript', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/app.js`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/javascript/);
    const js = await res.text();
    assert.ok(js.length > 0);
  });

  it('GET /api/personas returns 8 personas and targets', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/api/personas`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(Array.isArray(data.personas), true);
    assert.equal(data.personas.length, 8);
    assert.equal(Array.isArray(data.targets), true);
    assert.deepEqual(data.targets, ['universal', 'claude', 'codex', 'antigravity', 'cursor']);
  });

  it('POST /api/optimize optimizes a prompt', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Hey please build a responsive React dashboard with Tailwind CSS',
        target: 'claude',
        compression: 'balanced',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.target, 'claude');
    assert.equal(data.compression, 'balanced');
    assert.equal(data.persona.id, 'frontend_design');
    assert.ok(typeof data.optimizedPrompt === 'string' && data.optimizedPrompt.length > 0);
    assert.ok(data.metrics && typeof data.metrics.optimizedTokens === 'number');
  });

  it('POST /api/analyze analyzes a prompt', async (t) => {
    if (skipIfSandboxBlocked(t)) return;
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Fix this 500 error crash in the backend API',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.domain, 'debugging_diagnosis');
    assert.ok(typeof data.intent === 'string' && data.intent.length > 0);
    assert.ok(typeof data.rawTokens === 'number' && data.rawTokens > 0);
  });

  it('POST /api/optimize and /api/analyze return 400 on invalid POST bodies', async (t) => {
    if (skipIfSandboxBlocked(t)) return;

    const emptyRes = await fetch(`${baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ' }),
    });
    assert.equal(emptyRes.status, 400);
    const emptyData = await emptyRes.json();
    assert.ok(typeof emptyData.error === 'string');

    const badJsonRes = await fetch(`${baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not valid json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonData = await badJsonRes.json();
    assert.ok(typeof badJsonData.error === 'string');
  });
});
