import { analyzePrompt, estimateTokens } from './analyzer.mjs';
import { COMPRESSION_LEVELS, TARGETS, formatPrompt } from './formatters.mjs';
import { enhanceWithLlm } from './llm.mjs';
import { detectPersona, listPersonas } from './personas.mjs';

export { TARGETS, COMPRESSION_LEVELS, analyzePrompt, listPersonas };

function estimateFollowupsSaved(analysis) {
  let saved = 1;
  if (analysis.noiseRemoved.length >= 2) saved += 1;
  if (analysis.deliverables.length >= 2 || analysis.constraints.length >= 1) saved += 1;
  if (analysis.techStack.length >= 1 && analysis.persona.id !== 'general_expert') saved += 1;
  return Math.min(4, saved);
}

/**
 * Analyze, structure, and format a raw prompt into a token-efficient, expert-framed prompt.
 * @param {string} rawPrompt
 * @param {{ target?: string, persona?: string, compression?: string, useLlm?: boolean }} [options]
 */
export async function optimizePrompt(rawPrompt, options = {}) {
  const target = TARGETS.includes(options.target) ? options.target : 'universal';
  const compression = COMPRESSION_LEVELS.includes(options.compression)
    ? options.compression
    : 'balanced';

  const analysis = analyzePrompt(rawPrompt);

  if (options.persona) {
    const overridden = detectPersona(analysis.cleanedText || analysis.rawPrompt, options.persona);
    analysis.persona = overridden;
    analysis.domain = overridden.id;
  }

  let optimizedPrompt = formatPrompt(analysis, { target, compression });
  let mode = 'deterministic';

  if (options.useLlm) {
    const llmResult = await enhanceWithLlm({
      rawPrompt: analysis.rawPrompt,
      draftPrompt: optimizedPrompt,
      target,
      compression,
      personaTitle: analysis.persona.title,
    });
    if (llmResult?.text) {
      optimizedPrompt = llmResult.text;
      mode = `llm:${llmResult.provider}`;
    }
  }

  const rawTokens = analysis.rawTokens;
  const optimizedTokens = estimateTokens(optimizedPrompt);
  const tokensSaved = rawTokens - optimizedTokens;
  const savingsPercent = rawTokens > 0 ? Math.round((tokensSaved / rawTokens) * 100) : 0;

  return {
    rawPrompt: analysis.rawPrompt,
    optimizedPrompt,
    target,
    domain: analysis.domain,
    persona: {
      id: analysis.persona.id,
      title: analysis.persona.title,
      roleDescription: analysis.persona.roleDescription,
    },
    compression,
    metrics: {
      rawTokens,
      optimizedTokens,
      tokensSaved,
      savingsPercent,
      estimatedFollowupsSaved: estimateFollowupsSaved(analysis),
    },
    extracted: {
      intent: analysis.intent,
      deliverables: analysis.deliverables,
      constraints: analysis.constraints,
      techStack: analysis.techStack,
      noiseRemoved: analysis.noiseRemoved,
    },
    mode,
  };
}
