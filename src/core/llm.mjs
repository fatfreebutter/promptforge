/**
 * Optional LLM enhancement layer using native fetch.
 * Gracefully returns null on missing credentials, network errors, or non-2xx responses
 * so PromptForge always falls back cleanly to deterministic mode.
 */

const SYSTEM_INSTRUCTION =
  'You are PromptForge. Refine the provided structured prompt for maximum clarity, zero filler, and strict adherence to its target format. Preserve all technical requirements, constraints, and verification steps. Output ONLY the refined prompt.';

async function callOpenAI(apiKey, userContent) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.PROMPTFORGE_OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.choices?.[0]?.message?.content?.trim() || null;
}

async function callAnthropic(apiKey, userContent) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.PROMPTFORGE_ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
      max_tokens: 1024,
      temperature: 0.2,
      system: SYSTEM_INSTRUCTION,
      messages: [{ role: 'user', content: userContent }],
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.content?.[0]?.text?.trim() || null;
}

async function callGemini(apiKey, userContent) {
  const model = process.env.PROMPTFORGE_GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: userContent }] }],
      generationConfig: { temperature: 0.2 },
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

/**
 * Optionally enhance a deterministically formatted prompt using an available LLM provider.
 * @param {{ rawPrompt: string, draftPrompt: string, target: string, compression: string, personaTitle: string }} params
 * @returns {Promise<{ text: string, provider: string } | null>}
 */
export async function enhanceWithLlm({ rawPrompt, draftPrompt, target, compression, personaTitle }) {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!openaiKey && !anthropicKey && !geminiKey) {
    return null;
  }

  const userContent = [
    `Target dialect: ${target}`,
    `Compression level: ${compression}`,
    `Persona: ${personaTitle}`,
    '',
    'Original raw prompt (for context only, do NOT copy filler):',
    rawPrompt,
    '',
    'Deterministic draft to refine:',
    draftPrompt,
  ].join('\n');

  try {
    if (openaiKey) {
      const text = await callOpenAI(openaiKey, userContent);
      if (text) return { text, provider: 'openai' };
    }
    if (anthropicKey) {
      const text = await callAnthropic(anthropicKey, userContent);
      if (text) return { text, provider: 'anthropic' };
    }
    if (geminiKey) {
      const text = await callGemini(geminiKey, userContent);
      if (text) return { text, provider: 'gemini' };
    }
  } catch {
    return null;
  }

  return null;
}
