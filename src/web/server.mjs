import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizePrompt, analyzePrompt, listPersonas, TARGETS } from '../core/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const CORE_DIR = path.join(__dirname, '../core');

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const STATIC_ROUTES = new Map([
  ['/', { file: 'landing.html', contentType: 'text/html; charset=utf-8' }],
  ['/landing', { file: 'landing.html', contentType: 'text/html; charset=utf-8' }],
  ['/landing.html', { file: 'landing.html', contentType: 'text/html; charset=utf-8' }],
  ['/studio', { file: 'index.html', contentType: 'text/html; charset=utf-8' }],
  ['/studio.html', { file: 'index.html', contentType: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', contentType: 'text/html; charset=utf-8' }],
  ['/landing.css', { file: 'landing.css', contentType: 'text/css; charset=utf-8' }],
  ['/landing.js', { file: 'landing.js', contentType: 'application/javascript; charset=utf-8' }],
  ['/styles.css', { file: 'styles.css', contentType: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', contentType: 'application/javascript; charset=utf-8' }],
  ...['index', 'analyzer', 'formatters', 'personas', 'llm', 'guard', 'relay', 'bench', 'guarded'].map(name => [
    `/core/${name}.mjs`, { file: `${name}.mjs`, root: CORE_DIR, contentType: 'application/javascript; charset=utf-8' },
  ]),
]);

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function sendStatic(res, routeInfo) {
  const filePath = path.join(routeInfo.root || PUBLIC_DIR, routeInfo.file);
  const content = await fs.readFile(filePath);
  res.writeHead(200, {
    'Content-Type': routeInfo.contentType,
    'Content-Length': content.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(content);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        req.destroy(err);
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        if (!raw) {
          resolve({});
          return;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('JSON body must be an object');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Invalid JSON request body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

async function handleRequest(req, res) {
  const method = req.method || 'GET';
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  try {
    if (method === 'GET' && STATIC_ROUTES.has(pathname)) {
      await sendStatic(res, STATIC_ROUTES.get(pathname));
      return;
    }

    if (method === 'GET' && pathname === '/api/personas') {
      sendJson(res, 200, {
        personas: listPersonas(),
        targets: TARGETS,
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/optimize') {
      const body = await readJsonBody(req);
      const { prompt, target, persona, compression } = body;

      if (typeof prompt !== 'string' || !prompt.trim()) {
        sendJson(res, 400, { error: 'Field "prompt" must be a non-empty string.' });
        return;
      }

      const result = await optimizePrompt(prompt, {
        target: typeof target === 'string' ? target : undefined,
        persona: typeof persona === 'string' && persona.trim() ? persona.trim() : undefined,
        compression: typeof compression === 'string' ? compression : undefined,
      });

      sendJson(res, 200, result);
      return;
    }

    if (method === 'POST' && pathname === '/api/analyze') {
      const body = await readJsonBody(req);
      const { prompt } = body;

      if (typeof prompt !== 'string' || !prompt.trim()) {
        sendJson(res, 400, { error: 'Field "prompt" must be a non-empty string.' });
        return;
      }

      const analysis = analyzePrompt(prompt);
      sendJson(res, 200, analysis);
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
    const message = statusCode >= 500 ? 'Internal Server Error' : err.message;
    if (!res.headersSent) {
      sendJson(res, statusCode, { error: message });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}

/**
 * Start the PromptForge local Web Studio HTTP server.
 * @param {{ port?: number, host?: string }} [options]
 * @returns {Promise<{ server: http.Server, url: string }>}
 */
export function startWebServer({ port = 4173, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      handleRequest(req, res);
    });

    server.once('error', (err) => {
      reject(err);
    });

    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      const actualHost = typeof addr === 'object' && addr && addr.address !== '::' ? addr.address : host;
      const url = `http://${actualHost}:${actualPort}`;
      resolve({ server, url });
    });
  });
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isDirectRun) {
  const port = process.env.PORT ? Number(process.env.PORT) : 4173;
  const host = process.env.HOST || '127.0.0.1';

  startWebServer({ port, host })
    .then(({ url }) => {
      console.log(`PromptForge Studio running at ${url}`);
    })
    .catch((err) => {
      console.error('Failed to start PromptForge Studio:', err);
      process.exitCode = 1;
    });
}
