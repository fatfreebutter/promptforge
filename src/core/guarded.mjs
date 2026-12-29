import { optimizePrompt } from './index.mjs';
import { guardPrompt } from './guard.mjs';
import { estimateTokens } from './analyzer.mjs';

/**
 * Conservative opt-in gate. Never silently deliver an expanded candidate or a
 * candidate flagged for review. A heuristic pass cannot prove intent fidelity.
 */
export function selectGuardedCandidate(original, result) {
  if (typeof original !== 'string' || typeof result?.optimizedPrompt !== 'string') {
    throw new TypeError('An original prompt and optimized candidate are required.');
  }
  const proposedPrompt = result.optimizedPrompt;
  const guard = guardPrompt(original, proposedPrompt);
  const originalEstimate = estimateTokens(original);
  const proposedEstimate = estimateTokens(proposedPrompt);
  const reasons = [];
  if (guard.verdict !== 'pass') reasons.push('Guard requested review of the proposed rewrite.');
  if (proposedEstimate > originalEstimate) reasons.push('The proposed rewrite expands the estimated token count.');
  const fallback = reasons.length > 0;
  const optimizedPrompt = fallback ? original : proposedPrompt;
  const optimizedTokens = estimateTokens(optimizedPrompt);
  return {
    ...result,
    optimizedPrompt,
    metrics: {
      ...result.metrics,
      rawTokens: originalEstimate,
      optimizedTokens,
      tokensSaved: originalEstimate - optimizedTokens,
      savingsPercent: originalEstimate ? Math.round((originalEstimate - optimizedTokens) / originalEstimate * 100) : 0,
      estimatedFollowupsSaved: fallback ? null : result.metrics?.estimatedFollowupsSaved,
    },
    proposedPrompt,
    gate: { decision: fallback ? 'original' : 'candidate', reasons, guard, limitations: ['Guard uses lexical heuristics; acceptance is not semantic proof. The original is returned verbatim when the gate flags review or estimated expansion.'] },
  };
}

export async function optimizeGuardedPrompt(original, options = {}) {
  if (typeof original !== 'string') throw new TypeError('Original prompt must be a string.');
  const result = await optimizePrompt(original, { ...options, useLlm: false });
  return selectGuardedCandidate(original, result);
}
