import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { optimizePrompt, analyzePrompt } from '../src/core/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

test('Security: DOM XSS sinks are absent in Web Studio client', async () => {
  const appJs = await fs.readFile(path.join(ROOT_DIR, 'src/web/public/app.js'), 'utf8');
  assert.doesNotMatch(appJs, /\binnerHTML\b|\bouterHTML\b|\binsertAdjacentHTML\b|\bdocument\.write\b|\beval\s*\(/);
  assert.match(appJs, /\.textContent\s*=/);
});

test('Security: Web server enforces static route allowlist, body cap, and nosniff', async () => {
  const serverJs = await fs.readFile(path.join(ROOT_DIR, 'src/web/server.mjs'), 'utf8');
  assert.match(serverJs, /STATIC_ROUTES\s*=\s*new Map/);
  assert.match(serverJs, /MAX_BODY_BYTES\s*=/);
  assert.match(serverJs, /'X-Content-Type-Options':\s*'nosniff'/);
  assert.match(serverJs, /host\s*=\s*'127\.0\.0\.1'/);
});

test('Security: Prototype pollution payloads cannot pollute Object.prototype', async () => {
  const payload = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
  await optimizePrompt('build a REST API', payload);
  assert.equal(({}).polluted, undefined);

  const analysis = analyzePrompt('__proto__ constructor.prototype');
  assert.ok(analysis);
  assert.equal(({}).polluted, undefined);
});

test('Security: ReDoS resistance on 50KB repetitive input', async () => {
  const adversarial = 'without '.repeat(3000) + 'a'.repeat(25000) + '!';
  const start = performance.now();
  const res = await optimizePrompt(adversarial, { target: 'claude', compression: 'compact' });
  const elapsedMs = performance.now() - start;

  assert.ok(res.optimizedPrompt.length > 0);
  assert.ok(elapsedMs < 500, `Expected < 500ms, took ${elapsedMs.toFixed(1)}ms`);
});

test('Security: CLI treats shell metacharacters as inert literal text', async () => {
  const maliciousPrompt = 'fix bug $(touch /tmp/pwned) `id` ; echo INJECTED && uname -a';
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [
      path.join(ROOT_DIR, 'bin/promptforge.mjs'),
      'optimize',
      maliciousPrompt,
      '--json',
    ]);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });

  assert.equal(result.code, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.ok(parsed.optimizedPrompt);
  assert.doesNotMatch(parsed.optimizedPrompt, /Darwin|Linux/);
});

test('Security: MCP server handles malformed JSON and unknown tools without crashing', async () => {
  const responses = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'src/mcp/server.mjs')]);
    const lines = [];
    let buffer = '';

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const line of parts) {
        if (line.trim()) lines.push(JSON.parse(line));
      }
      if (lines.length >= 3) {
        child.kill();
        resolve(lines);
      }
    });

    child.on('error', reject);
    child.stdin.write('{not valid json}\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'unknown/method' }) + '\n');
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} },
    }) + '\n');
  });

  assert.equal(responses[0].error.code, -32700);
  assert.equal(responses[1].error.code, -32601);
  assert.equal(responses[2].error.code, -32602);
});
