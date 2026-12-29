#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import {
  COMPRESSION_LEVELS,
  TARGETS,
  analyzePrompt,
  listPersonas,
  optimizePrompt,
} from '../src/core/index.mjs';
import { guardPrompt } from '../src/core/guard.mjs';
import { optimizeGuardedPrompt } from '../src/core/guarded.mjs';
import { createRelayCapsule, renderRelayCapsule } from '../src/core/relay.mjs';
import { benchmarkPrompts } from '../src/core/bench.mjs';

function printHelp() {
  console.log(`PromptForge — Local-first coding-agent toolkit

Usage:
  promptforge optimize "<prompt>" [options]
  promptforge analyze "<prompt>" [--json]
  promptforge guard "<original>" [--against "<candidate>"] [--json] [--strict]
  promptforge relay "<JSON handoff>" [--target codex] [--json]
  promptforge bench [--target codex] [--compression balanced] [--json]
  promptforge personas [--json]
  promptforge serve [--port 4173] [--host 127.0.0.1]
  promptforge mcp
  promptforge --help

Options for optimize:
  --target <name>       Target dialect: ${TARGETS.join(' | ')} (default: universal)
  --persona <id>        Override auto-detected persona ID
  --compression <lvl>   Compression level: ${COMPRESSION_LEVELS.join(' | ')} (default: balanced)
  --llm                 Optional LLM refinement (requires API key env var)
  --json                Output full structured JSON result
  --copy                Copy optimized prompt to system clipboard
  --guarded             Local conservative gate; retain original if review/expansion

Guard: without --against, compare against this tool's deterministic optimization.
--strict exits 2 when Guard requests review.
Relay: pass JSON as an argument or use - to read it from stdin.
Bench: run built-in cases; pass - to read custom case JSON from stdin.
Guard and Bench report heuristics, not semantic proof or measured model results.

Stdin:
  Pass "-" as the prompt or pipe text via stdin:
    echo "hey can you like fix this bug" | promptforge optimize --target claude`);
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--json') {
      flags.json = true;
    } else if (arg === '--copy') {
      flags.copy = true;
    } else if (arg === '--guarded') {
      flags.guarded = true;
    } else if (arg === '--strict') {
      flags.strict = true;
    } else if (arg === '--llm') {
      flags.llm = true;
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(arg);
    }
  }

  return { positionals, flags };
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8').trim();
}

function copyToClipboard(text) {
  const commands =
    process.platform === 'darwin'
      ? [['pbcopy', []]]
      : [
          ['xclip', ['-selection', 'clipboard']],
          ['xsel', ['--clipboard', '--input']],
        ];

  for (const [cmd, args] of commands) {
    const res = spawnSync(cmd, args, { input: text, encoding: 'utf8' });
    if (res.status === 0) return true;
  }
  return false;
}

async function resolvePromptText(promptArg) {
  if (promptArg && promptArg !== '-') {
    return promptArg;
  }
  const stdinText = await readStdin();
  return stdinText;
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (!command || flags.help) {
    printHelp();
    process.exit(0);
  }

  if (command === 'personas') {
    const personas = listPersonas();
    if (flags.json) {
      console.log(JSON.stringify(personas, null, 2));
    } else {
      for (const p of personas) {
        console.log(`${p.id.padEnd(22)} ${p.title}`);
        console.log(`  ${p.roleDescription}`);
      }
    }
    return;
  }

  if (command === 'analyze') {
    const prompt = await resolvePromptText(positionals.slice(1).join(' '));
    if (!prompt) {
      console.error('Error: Provide a prompt string or pipe input via stdin.');
      process.exit(1);
    }
    const result = analyzePrompt(prompt);
    if (flags.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Persona:      ${result.persona.title} (${result.domain})`);
      console.log(`Raw Tokens:   ${result.rawTokens}`);
      console.log(`Intent:       ${result.intent}`);
      console.log(`Deliverables: ${result.deliverables.join('; ')}`);
      console.log(`Constraints:  ${result.constraints.join('; ') || 'None'}`);
      console.log(`Tech Stack:   ${result.techStack.join(', ') || 'None'}`);
      console.log(`Noise Stripped (${result.noiseRemoved.length}): ${result.noiseRemoved.join(', ') || 'None'}`);
    }
    return;
  }

  if (command === 'optimize') {
    const prompt = await resolvePromptText(positionals.slice(1).join(' '));
    if (!prompt) {
      console.error('Error: Provide a prompt string or pipe input via stdin.');
      process.exit(1);
    }

    if (flags.guarded && flags.llm) throw new Error('--guarded is local-only; do not combine it with --llm.');
    const optimizer = flags.guarded ? optimizeGuardedPrompt : optimizePrompt;
    const result = await optimizer(prompt, {
      target: typeof flags.target === 'string' ? flags.target : 'universal',
      persona: typeof flags.persona === 'string' ? flags.persona : undefined,
      compression: typeof flags.compression === 'string' ? flags.compression : 'balanced',
      useLlm: Boolean(flags.llm),
    });

    if (flags.copy) {
      const copied = copyToClipboard(result.optimizedPrompt);
      if (!flags.json && !copied) {
        console.error('Warning: Could not copy to clipboard.');
      }
    }

    if (flags.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(result.optimizedPrompt);
      if (result.gate?.decision === 'original') console.error('Guarded fallback: kept the original. ' + result.gate.reasons.join(' '));
      console.log('');
      console.log(
        `--- [PromptForge: ${result.target} | ${result.persona.title} | ${result.metrics.rawTokens} -> ${result.metrics.optimizedTokens} tokens (${result.metrics.savingsPercent}% saved) | mode: ${result.mode}] ---`
      );
    }
    return;
  }

  if (command === 'guard') {
    const original = await resolvePromptText(positionals.slice(1).join(' '));
    if (!original) throw new Error('Provide the original prompt or pipe stdin.');
    if (flags.against === true) throw new Error('--against requires candidate text.');
    const candidate = typeof flags.against === 'string'
      ? flags.against
      : (await optimizePrompt(original, { target: flags.target, compression: flags.compression })).optimizedPrompt;
    const report = guardPrompt(original, candidate);
    if (flags.json) console.log(JSON.stringify({ ...report, candidate }, null, 2));
    else {
      console.log(`Guard: ${report.verdict.toUpperCase()} (heuristic review, not proof)`);
      for (const check of report.checks) {
        console.log(`[${check.status.toUpperCase()}] ${check.original || check.candidate || check.kind} — ${check.reason}`);
      }
      for (const limitation of report.limitations) console.log(`Note: ${limitation}`);
    }
    if (flags.strict && report.verdict === 'review') process.exitCode = 2;
    return;
  }

  if (command === 'relay') {
    const input = await resolvePromptText(positionals.slice(1).join(' '));
    if (!input) throw new Error('Provide a JSON handoff or pipe stdin.');
    const capsule = createRelayCapsule(JSON.parse(input));
    if (flags.json) console.log(JSON.stringify(capsule, null, 2));
    else console.log(renderRelayCapsule(capsule, { target: flags.target || 'universal' }));
    return;
  }

  if (command === 'bench') {
    const custom = positionals.slice(1).join(' ');
    const cases = custom ? JSON.parse(await resolvePromptText(custom)) : undefined;
    const report = await benchmarkPrompts(cases, { target: flags.target, compression: flags.compression });
    if (flags.json) console.log(JSON.stringify(report, null, 2));
    else {
      console.log('Bench: offline estimates and literal retention checks (not agent task success)');
      console.log(JSON.stringify(report.summary, null, 2));
      for (const row of report.cases) console.log(`${row.id}: ${row.originalEstimatedTokens} → ${row.optimizedEstimatedTokens} estimated tokens`);
      for (const limitation of report.limitations) console.log(`Note: ${limitation}`);
    }
    return;
  }

  if (command === 'serve') {
    const port = flags.port ? Number(flags.port) : 4173;
    const host = typeof flags.host === 'string' ? flags.host : '127.0.0.1';
    const { startWebServer } = await import('../src/web/server.mjs');
    await startWebServer({ port, host });
    return;
  }

  if (command === 'mcp') {
    const mod = await import('../src/mcp/server.mjs');
    if (typeof mod.startMcpServer === 'function') {
      await mod.startMcpServer();
    }
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error(`PromptForge error: ${err?.message || err}`);
  process.exit(1);
});
