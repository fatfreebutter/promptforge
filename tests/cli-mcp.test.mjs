import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

describe('PromptForge CLI & MCP Server', () => {
  it('CLI `optimize` returns valid JSON with optimizedPrompt, metrics, and persona', () => {
    const res = spawnSync(
      process.execPath,
      [
        './bin/promptforge.mjs',
        'optimize',
        'Hey please build a Node.js REST API with PostgreSQL and unit tests',
        '--target',
        'claude',
        '--json',
      ],
      { cwd: ROOT_DIR, encoding: 'utf8' }
    );

    assert.equal(res.status, 0, `CLI exited with ${res.status}: ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);

    assert.equal(parsed.target, 'claude');
    assert.equal(typeof parsed.optimizedPrompt, 'string');
    assert.ok(parsed.optimizedPrompt.length > 0);

    assert.ok(parsed.metrics && typeof parsed.metrics === 'object');
    assert.equal(typeof parsed.metrics.rawTokens, 'number');
    assert.equal(typeof parsed.metrics.optimizedTokens, 'number');
    assert.equal(typeof parsed.metrics.tokensSaved, 'number');
    assert.equal(typeof parsed.metrics.savingsPercent, 'number');

    assert.ok(parsed.persona && typeof parsed.persona === 'object');
    assert.equal(typeof parsed.persona.id, 'string');
    assert.equal(typeof parsed.persona.title, 'string');
    assert.equal(typeof parsed.persona.roleDescription, 'string');
  });

  it('CLI `personas` exits with code 0 and lists personas', () => {
    const res = spawnSync(process.execPath, ['./bin/promptforge.mjs', 'personas'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });

    assert.equal(res.status, 0, `CLI exited with ${res.status}: ${res.stderr}`);
    assert.ok(res.stdout.includes('software_engineering'));
    assert.ok(res.stdout.includes('general_expert'));
  });

  it('MCP server handles initialize, tools/list, and tools/call over stdio JSON-RPC', async () => {
    const child = spawn(process.execPath, ['./src/mcp/server.mjs'], {
      cwd: ROOT_DIR,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const closePromise = new Promise((resolve, reject) => {
      child.once('close', resolve);
      child.once('error', reject);
    });
    const responses = [];
    let buffer = '';
    let stderr = '';

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    const allReceived = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Timed out waiting for MCP responses. Received ${responses.length}. Stderr: ${stderr}`));
      }, 5000);

      child.stdout.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            responses.push(JSON.parse(trimmed));
            if (responses.length >= 4) {
              clearTimeout(timeout);
              resolve();
            }
          } catch (err) {
            clearTimeout(timeout);
            reject(new Error(`Invalid JSON line from MCP server: ${trimmed} (${err.message})`));
          }
        }
      });

      child.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    const requests = [
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'promptforge-test', version: '1.0.0' },
        },
      },
      {
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list',
        params: {},
      },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'optimize_prompt',
          arguments: {
            prompt: 'Tbh just fix this annoying 500 crash in our Node API',
            target: 'cursor',
            compression: 'compact',
          },
        },
      },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'list_personas',
          arguments: {},
        },
      },
    ];

    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();

    await allReceived;

    const exitCode = await closePromise;
    assert.equal(exitCode, 0, `MCP server exited with ${exitCode}. Stderr: ${stderr}`);

    const byId = new Map(responses.map((r) => [r.id, r]));

    // 1. initialize
    const initRes = byId.get(1);
    assert.ok(initRes, 'Missing initialize response');
    assert.equal(initRes.jsonrpc, '2.0');
    assert.equal(initRes.result.serverInfo.name, 'promptforge');
    assert.ok(initRes.result.capabilities.tools);

    // 2. tools/list
    const listRes = byId.get(2);
    assert.ok(listRes, 'Missing tools/list response');
    assert.equal(listRes.jsonrpc, '2.0');
    const toolNames = listRes.result.tools.map((t) => t.name);
    assert.ok(toolNames.includes('optimize_prompt'));
    assert.ok(toolNames.includes('analyze_prompt'));
    assert.ok(toolNames.includes('list_personas'));

    // 3. tools/call -> optimize_prompt
    const optRes = byId.get(3);
    assert.ok(optRes, 'Missing optimize_prompt response');
    assert.equal(optRes.jsonrpc, '2.0');
    assert.notEqual(optRes.result.isError, true);
    const optPayload = JSON.parse(optRes.result.content[0].text);
    assert.equal(optPayload.target, 'cursor');
    assert.equal(optPayload.compression, 'compact');
    assert.ok(typeof optPayload.optimizedPrompt === 'string' && optPayload.optimizedPrompt.length > 0);
    assert.ok(optPayload.metrics && typeof optPayload.metrics.optimizedTokens === 'number');

    // 4. tools/call -> list_personas
    const personasRes = byId.get(4);
    assert.ok(personasRes, 'Missing list_personas response');
    assert.equal(personasRes.jsonrpc, '2.0');
    assert.notEqual(personasRes.result.isError, true);
    const personasPayload = JSON.parse(personasRes.result.content[0].text);
    assert.equal(Array.isArray(personasPayload), true);
    assert.equal(personasPayload.length, 8);
  });
});
