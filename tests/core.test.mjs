import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COMPRESSION_LEVELS,
  TARGETS,
  analyzePrompt,
  listPersonas,
  optimizePrompt,
} from '../src/core/index.mjs';
import { detectPersona } from '../src/core/personas.mjs';

describe('PromptForge Core', () => {
  it('listPersonas() returns all 8 personas with required fields', () => {
    const personas = listPersonas();
    assert.equal(Array.isArray(personas), true);
    assert.equal(personas.length, 8);

    const expectedIds = [
      'software_engineering',
      'frontend_design',
      'creative_writing',
      'debugging_diagnosis',
      'devops_infra',
      'data_ai',
      'code_review_audit',
      'general_expert',
    ];

    const actualIds = personas.map((p) => p.id);
    for (const id of expectedIds) {
      assert.ok(actualIds.includes(id), `Expected persona ${id} to be present`);
    }

    for (const persona of personas) {
      assert.equal(typeof persona.id, 'string');
      assert.ok(persona.id.length > 0);
      assert.equal(typeof persona.title, 'string');
      assert.ok(persona.title.length > 0);
      assert.equal(typeof persona.roleDescription, 'string');
      assert.ok(persona.roleDescription.length > 0);
      assert.equal(Array.isArray(persona.keywords), true);
      assert.equal(Array.isArray(persona.domainRules), true);
      assert.ok(persona.domainRules.length > 0, `${persona.id} should have domainRules`);
    }
  });

  describe('detectPersona() and optimizePrompt() auto-detection', () => {
    it('detects software_engineering for architecture/API prompts', async () => {
      const prompt =
        'Design a clean microservice architecture with a REST API, database schema, and caching layer in Node.js.';
      assert.equal(detectPersona(prompt).id, 'software_engineering');

      const result = await optimizePrompt(prompt);
      assert.equal(result.persona.id, 'software_engineering');
      assert.equal(result.domain, 'software_engineering');
    });

    it('detects frontend_design for UI/CSS/design prompts', async () => {
      const prompt =
        'Build a responsive React dashboard component with Tailwind CSS, dark mode theme, and WCAG accessibility.';
      assert.equal(detectPersona(prompt).id, 'frontend_design');

      const result = await optimizePrompt(prompt);
      assert.equal(result.persona.id, 'frontend_design');
      assert.equal(result.domain, 'frontend_design');
    });

    it('detects creative_writing for copywriting and brand storytelling prompts', async () => {
      const prompt =
        'Write a compelling brand story, landing page headline, and email newsletter copy with a clear call to action.';
      assert.equal(detectPersona(prompt).id, 'creative_writing');

      const result = await optimizePrompt(prompt);
      assert.equal(result.persona.id, 'creative_writing');
      assert.equal(result.domain, 'creative_writing');
    });

    it('detects debugging_diagnosis for bug/crash/500 error prompts', async () => {
      const prompt =
        'Debug a production crash throwing a 500 error with an unhandled exception and stack trace after a race condition.';
      assert.equal(detectPersona(prompt).id, 'debugging_diagnosis');

      const result = await optimizePrompt(prompt);
      assert.equal(result.persona.id, 'debugging_diagnosis');
      assert.equal(result.domain, 'debugging_diagnosis');
    });
  });

  it('optimizes messy prompt, removes filler/profanity, and formats all 5 targets & 3 compression levels', async () => {
    const messyPrompt =
      'Hey tbh I really need you to like build a universal prompt optimizer for Claude, Codex, Antigravity, and Cursor because this shit is broken as hell and driving me crazy. Honestly please just make a clean Node.js CLI and MCP server without bloated dependencies, thanks in advance!';

    const analysis = analyzePrompt(messyPrompt);
    assert.ok(analysis.noiseRemoved.length > 0, 'Expected filler/profanity to be stripped');
    assert.ok(analysis.cleanedText.length > 0);

    assert.deepEqual(TARGETS, ['universal', 'claude', 'codex', 'antigravity', 'cursor']);
    assert.deepEqual(COMPRESSION_LEVELS, ['compact', 'balanced', 'detailed']);

    for (const target of TARGETS) {
      for (const compression of COMPRESSION_LEVELS) {
        const res = await optimizePrompt(messyPrompt, { target, compression });
        assert.equal(res.target, target);
        assert.equal(res.compression, compression);
        assert.equal(typeof res.optimizedPrompt, 'string');
        assert.ok(
          res.optimizedPrompt.trim().length > 0,
          `Expected non-empty optimizedPrompt for ${target}/${compression}`
        );
        assert.ok(
          res.extracted.noiseRemoved.length > 0,
          `Expected noiseRemoved > 0 for ${target}/${compression}`
        );
        assert.equal(typeof res.metrics.rawTokens, 'number');
        assert.equal(typeof res.metrics.optimizedTokens, 'number');
        assert.ok(res.metrics.optimizedTokens > 0);
      }
    }
  });

  it('compact compression produces fewer or equal tokens compared to detailed', async () => {
    const prompt =
      'Build a TypeScript REST API service with PostgreSQL schema, Redis caching, unit tests, and strict error handling without external ORMs.';

    for (const target of TARGETS) {
      const compactRes = await optimizePrompt(prompt, { target, compression: 'compact' });
      const detailedRes = await optimizePrompt(prompt, { target, compression: 'detailed' });

      assert.ok(
        compactRes.metrics.optimizedTokens <= detailedRes.metrics.optimizedTokens,
        `Expected compact (${compactRes.metrics.optimizedTokens}) <= detailed (${detailedRes.metrics.optimizedTokens}) for target ${target}`
      );
    }
  });

  it('handles invalid and empty prompts gracefully without throwing', async () => {
    const emptyInputs = ['', '   ', '\n\t', null, undefined];

    for (const input of emptyInputs) {
      const analysis = analyzePrompt(input);
      assert.equal(analysis.rawTokens, 0);
      assert.equal(analysis.domain, 'general_expert');
      assert.ok(Array.isArray(analysis.deliverables));
      assert.ok(Array.isArray(analysis.noiseRemoved));

      const optimized = await optimizePrompt(input);
      assert.equal(optimized.metrics.rawTokens, 0);
      assert.equal(optimized.persona.id, 'general_expert');
      assert.equal(typeof optimized.optimizedPrompt, 'string');
      assert.ok(optimized.optimizedPrompt.length > 0);
    }

    const numericOptimized = await optimizePrompt(123);
    assert.equal(numericOptimized.persona.id, 'general_expert');
    assert.ok(numericOptimized.optimizedPrompt.length > 0);
  });
});
