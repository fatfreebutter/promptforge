#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import {
  COMPRESSION_LEVELS,
  TARGETS,
  analyzePrompt,
  listPersonas,
  optimizePrompt,
} from '../src/core/index.mjs';

function printHelp() {
  console.log(`PromptForge — Universal token-saving prompt optimizer

Usage:
  promptforge optimize "<prompt>" [options]
  promptforge analyze "<prompt>" [--json]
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

    const result = await optimizePrompt(prompt, {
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
      console.log('');
      console.log(
        `--- [PromptForge: ${result.target} | ${result.persona.title} | ${result.metrics.rawTokens} -> ${result.metrics.optimizedTokens} tokens (${result.metrics.savingsPercent}% saved) | mode: ${result.mode}] ---`
      );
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
