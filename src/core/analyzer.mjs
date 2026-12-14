import { detectPersona } from './personas.mjs';

/**
 * Lightweight BPE-like token estimator.
 * Approximates subword tokenization using word count (~1.3x), code/punctuation density,
 * camelCase/snake_case splits, and line breaks. Never returns 0 for non-empty text.
 * @param {string} text
 * @returns {number}
 */
export function estimateTokens(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;

  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordTokens = words.length * 1.3;

  // Extra subword overhead for code symbols, brackets, operators, and long identifiers
  const codeSymbols = (trimmed.match(/[{}[\]()<>.,;:=/\\|+\-*&^%$#@!~`"']/g) || []).length;
  const camelOrSnakeSplits = (trimmed.match(/[a-z][A-Z]|_[a-zA-Z0-9]/g) || []).length;
  const newlines = (trimmed.match(/\n/g) || []).length;

  const estimate = Math.round(wordTokens + codeSymbols * 0.35 + camelOrSnakeSplits * 0.3 + newlines * 0.25);
  return Math.max(1, estimate);
}

/**
 * Ordered list of conversational filler, venting, profanity, and meta-hedging patterns.
 * Longer/more specific phrases come first so they are stripped cleanly as whole units.
 */
const NOISE_PATTERNS = [
  // Rambling meta-statements & venting
  /\bthe problem is that everyone\b[^.!?\n,;]*(?:,|;|\.|!|\?|$)/gi,
  /\bthe problem is that\b/gi,
  /\bthe thing is that\b/gi,
  /\bthe thing is\b/gi,
  /\bat the end of the day\b/gi,
  /\bmake no mistake\b/gi,
  /\bfor the love of god\b/gi,
  /\bto be completely honest\b/gi,
  /\bto be honest\b/gi,
  /\bif i'?m being honest\b/gi,
  /\bdriving me crazy\b/gi,
  /\bbroken as hell\b/gi,
  /\bthanks in advance\b/gi,
  /\bthank you so much\b/gi,
  /\bsorry to bother(?: you)?\b/gi,
  /\bapologies for\b[^.!?\n]*?(?:,|;|\.|!|\?|$)/gi,
  /\bhope you'?re doing well\b/gi,

  // First-person meta-requests & hedging
  /\bi was wondering if you could\b/gi,
  /\bwould you mind\b/gi,
  /\bcould you please\b/gi,
  /\bcan you please\b/gi,
  /\bi really need you to\b/gi,
  /\bi need you to\b/gi,
  /\bi want you to\b/gi,
  /\bplease help me\b/gi,
  /\bplease like\b/gi,
  /\bi'?m trying to\b/gi,
  /\bi'?m not sure if\b/gi,
  /\bi don'?t know why\b/gi,
  /\bi guess\b/gi,
  /\bi mean\b/gi,
  /\byou know\b/gi,
  /\bkind of\b/gi,
  /\bsort of\b/gi,
  /\bso yeah\b/gi,

  // Profanity & emotional venting
  /\bthis shit\b/gi,
  /\bthis crap\b/gi,
  /\bthis bullshit\b/gi,
  /\bfucking\b/gi,
  /\bfuck\b/gi,
  /\bshit\b/gi,
  /\bbullshit\b/gi,
  /\bcrap\b/gi,
  /\bdamn\b/gi,
  /\bsucks\b/gi,

  // Greetings & conversational fillers
  /^(?:hey|hi there|hi|hello|yo|ok|okay|so|well|anyway|alright)\b[\s,!.]*/gim,
  /\bbasically\b/gi,
  /\bhonestly\b/gi,
  /\bliterally\b/gi,
  /\bactually\b/gi,
  /\btbh\b/gi,
  /\bimo\b/gi,
  /\bimho\b/gi,
  /\bplease\b/gi,
  /\bjust\b(?=\s+(?:make|build|fix|create|write|add|update|help|do|tell|give|show))/gi,
  /\blike\b(?=\s+(?:a|an|the|make|build|fix|create|this|that|really|super))/gi,
  /\breally\b(?=\s+(?:need|want|bad|good|fast|clean|annoying|broken))/gi,
];

/**
 * Strip conversational filler, apologies, profanity, and rambling from a raw prompt.
 * Records every unique stripped phrase in `noiseRemoved`.
 * @param {string} rawPrompt
 * @returns {{ cleanedText: string, noiseRemoved: string[] }}
 */
export function stripNoise(rawPrompt) {
  const input = String(rawPrompt || '').trim();
  if (!input) {
    return { cleanedText: '', noiseRemoved: [] };
  }

  let working = input;
  const noiseRemoved = [];
  const seen = new Set();

  for (const pattern of NOISE_PATTERNS) {
    working = working.replace(pattern, (match) => {
      const normalized = match.trim().replace(/^[,;.\s]+|[,;.\s]+$/g, '');
      if (normalized && !seen.has(normalized.toLowerCase())) {
        seen.add(normalized.toLowerCase());
        noiseRemoved.push(normalized);
      }
      return ' ';
    });
  }

  // Clean orphaned punctuation and normalize whitespace while preserving line breaks
  const cleanedText = working
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,;])\s*([,.;!?])/g, '$2')
    .replace(/^[\s,.;!?-]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanedText, noiseRemoved };
}

const TECH_STACK_PATTERNS = [
  { name: 'Node.js', pattern: /\bnode(?:\.?js)?\b/i },
  { name: 'ESM', pattern: /\b(?:esm|ecmascript modules?|\.mjs)\b/i },
  { name: 'JavaScript', pattern: /\b(?:javascript|js)\b/i },
  { name: 'TypeScript', pattern: /\b(?:typescript|ts)\b/i },
  { name: 'Python', pattern: /\bpython\b/i },
  { name: 'Go', pattern: /\b(?:golang|\bgo\b)\b/i },
  { name: 'Rust', pattern: /\brust\b/i },
  { name: 'React', pattern: /\breact(?:\.?js)?\b/i },
  { name: 'Next.js', pattern: /\bnext(?:\.?js)?\b/i },
  { name: 'Vue', pattern: /\bvue(?:\.?js)?\b/i },
  { name: 'Svelte', pattern: /\bsvelte\b/i },
  { name: 'Tailwind CSS', pattern: /\btailwind(?:\s*css)?\b/i },
  { name: 'HTML', pattern: /\bhtml5?\b/i },
  { name: 'CSS', pattern: /\bcss3?\b/i },
  { name: 'SQL', pattern: /\bsql\b/i },
  { name: 'PostgreSQL', pattern: /\bpostgres(?:ql)?\b/i },
  { name: 'SQLite', pattern: /\bsqlite\b/i },
  { name: 'DuckDB', pattern: /\bduckdb\b/i },
  { name: 'Redis', pattern: /\bredis\b/i },
  { name: 'Docker', pattern: /\bdocker(?:file)?\b/i },
  { name: 'Kubernetes', pattern: /\b(?:kubernetes|k8s)\b/i },
  { name: 'Terraform', pattern: /\bterraform\b/i },
  { name: 'GitHub Actions', pattern: /\bgithub actions\b/i },
  { name: 'REST API', pattern: /\brest(?:\s*api)?\b/i },
  { name: 'GraphQL', pattern: /\bgraphql\b/i },
  { name: 'WebSocket', pattern: /\bwebsockets?\b/i },
  { name: 'MCP', pattern: /\bmcp\b/i },
  { name: 'OpenAI', pattern: /\bopenai\b/i },
  { name: 'Anthropic', pattern: /\banthropic\b/i },
  { name: 'Gemini', pattern: /\bgemini\b/i },
  { name: 'Claude Code', pattern: /\bclaude(?:\s*code)?\b/i },
  { name: 'Codex', pattern: /\bcodex\b/i },
  { name: 'Antigravity', pattern: /\bantigravity\b/i },
  { name: 'Cursor', pattern: /\bcursor\b/i },
];

const DELIVERABLE_PATTERNS = [
  { label: 'CLI tool', pattern: /\b(?:cli|command[- ]line(?:\s+tool|\s+interface)?)\b/i },
  { label: 'Web application', pattern: /\bweb\s*app(?:lication)?\b/i },
  { label: 'REST API', pattern: /\b(?:rest\s*api|api\s*endpoints?|backend\s*api)\b/i },
  { label: 'MCP server', pattern: /\bmcp\s*server\b/i },
  { label: 'UI component(s)', pattern: /\b(?:ui\s*)?components?\b/i },
  { label: 'Design system', pattern: /\bdesign\s*system\b/i },
  { label: 'Landing page', pattern: /\blanding\s*page\b/i },
  { label: 'Dashboard', pattern: /\bdashboard\b/i },
  { label: 'Database schema / migration', pattern: /\b(?:schema|migration|data\s*model)\b/i },
  { label: 'Unit & integration tests', pattern: /\b(?:unit\s*tests?|integration\s*tests?|test\s*suite|tests?)\b/i },
  { label: 'Regression test', pattern: /\bregression\s*test\b/i },
  { label: 'Root-cause fix', pattern: /\b(?:root[- ]cause|fix|patch)\b/i },
  { label: 'Refactored module(s)', pattern: /\brefactor(?:ing|ed)?\b/i },
  { label: 'CI/CD pipeline', pattern: /\b(?:ci\/cd|cicd|github\s*actions?|pipeline)\b/i },
  { label: 'Dockerfile / container config', pattern: /\b(?:dockerfile|container\s*config|docker\s*compose)\b/i },
  { label: 'Security / code audit report', pattern: /\b(?:security\s*audit|code\s*review|audit\s*report)\b/i },
  { label: 'Adapters / integrations', pattern: /\badapters?\b/i },
  { label: 'Documentation / README', pattern: /\b(?:documentation|readme|docs)\b/i },
];

const CONSTRAINT_PATTERNS = [
  { label: 'Zero external dependencies', pattern: /\b(?:zero\s+(?:external\s+)?dependenc(?:y|ies)|zero-dependenc(?:y|ies)|no\s+(?:external\s+)?dependencies|dependency[- ]free)\b/i },
  { label: 'Offline-first / deterministic execution', pattern: /\b(?:offline[- ]first|offline|deterministic)\b/i },
  { label: 'Token-efficient output', pattern: /\b(?:token[- ]efficien(?:t|cy)|save\s+tokens|minimal\s+tokens|concise)\b/i },
  { label: 'ESM (.mjs) for Node >= 20', pattern: /\b(?:esm|\.mjs|node\s*(?:>=|20))\b/i },
  { label: 'Backward-compatible (no breaking changes)', pattern: /\b(?:no\s+breaking\s+changes|backward[- ]compatible)\b/i },
  { label: 'Accessible (WCAG / keyboard navigation)', pattern: /\b(?:accessible|accessibility|wcag|a11y|aria)\b/i },
  { label: 'Responsive across viewports', pattern: /\bresponsive\b/i },
  { label: 'Type-safe / strict validation', pattern: /\b(?:type[- ]safe|strict\s+types?|input\s+validation)\b/i },
  { label: 'No hardcoded secrets', pattern: /\b(?:no\s+(?:hardcoded\s+)?secrets|env\s*vars?)\b/i },
  { label: 'High performance / low latency', pattern: /\b(?:low\s+latency|high\s+performance|fast|sub-second)\b/i },
];

/**
 * Extract structured intent, deliverables, constraints, and tech stack from cleaned text.
 * @param {string} cleanedText
 * @param {string} [rawPrompt]
 * @returns {{ intent: string, deliverables: string[], constraints: string[], techStack: string[] }}
 */
export function extractStructure(cleanedText, rawPrompt = '') {
  const source = (cleanedText && cleanedText.trim()) || String(rawPrompt || '').trim();
  const combined = `${cleanedText || ''} ${rawPrompt || ''}`;

  // 1. Extract crisp 1-sentence core intent
  let intent = 'Execute the requested technical task with clear, verifiable output.';
  if (source) {
    const firstSentence = source
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .find((s) => s.length > 2) || source;

    let normalized = firstSentence
      .replace(/^(?:i\s+(?:want|need|would\s+like)\s+to\s+|we\s+need\s+to\s+|need\s+to\s+|trying\s+to\s+|help\s+(?:me\s+)?(?:to\s+)?)/i, '')
      .replace(/^(?:can\s+you\s+|could\s+you\s+|would\s+you\s+)/i, '')
      .replace(/^(fix|debug|resolve)\s+(in|with|on)\b/i, '$1 the issue $2')
      .replace(/[.!?]+$/, '')
      .replace(/\s+(?:and|or|but|with|that|for|to|in|on|at)$/i, '')
      .trim();

    if (normalized) {
      normalized = normalized.charAt(0).toUpperCase() + normalized.slice(1);
      if (normalized.length > 220) {
        normalized = `${normalized.slice(0, 217).replace(/\s+\S*$/, '')}...`;
      }
      intent = `${normalized}.`;
    }
  }

  // 2. Extract deliverables
  const deliverables = [];
  const seenDeliverables = new Set();
  for (const { label, pattern } of DELIVERABLE_PATTERNS) {
    if (pattern.test(combined) && !seenDeliverables.has(label.toLowerCase())) {
      seenDeliverables.add(label.toLowerCase());
      deliverables.push(label);
    }
  }

  // Capture explicit verb + object phrases if few deliverables matched
  if (deliverables.length === 0 && source) {
    const actionMatch = source.match(
      /\b(?:build|create|implement|design|write|develop|fix|refactor|audit|optimize)\s+([a-z0-9][a-z0-9\s/-]{2,48})/i
    );
    if (actionMatch && actionMatch[1]) {
      const item = actionMatch[1].split(/[,.;!?\n]/)[0].trim();
      if (item) {
        deliverables.push(item.charAt(0).toUpperCase() + item.slice(1));
      }
    }
  }

  if (deliverables.length === 0) {
    deliverables.push('Complete, production-ready solution matching the stated objective');
  }

  // 3. Extract constraints
  const constraints = [];
  const seenConstraints = new Set();
  for (const { label, pattern } of CONSTRAINT_PATTERNS) {
    if (pattern.test(combined) && !seenConstraints.has(label.toLowerCase())) {
      seenConstraints.add(label.toLowerCase());
      constraints.push(label);
    }
  }

  // Extract explicit negative/mandatory clauses ("without X", "must X", "never X")
  const explicitClauseRegex = /\b(?:without|must(?:\s+not)?|never|do\s+not|don't|only\s+use)\s+([^.,;!\n]{3,60})/gi;
  let match;
  while ((match = explicitClauseRegex.exec(source)) !== null) {
    const clause = match[0].trim();
    const key = clause.toLowerCase();
    if (!seenConstraints.has(key) && constraints.length < 8) {
      seenConstraints.add(key);
      constraints.push(clause.charAt(0).toUpperCase() + clause.slice(1));
    }
  }

  // 4. Extract tech stack
  const techStack = [];
  for (const { name, pattern } of TECH_STACK_PATTERNS) {
    if (pattern.test(combined)) {
      techStack.push(name);
    }
  }

  return { intent, deliverables, constraints, techStack };
}

/**
 * Run full prompt analysis: noise stripping, persona detection, structure extraction, and token estimation.
 * @param {string} rawPrompt
 */
export function analyzePrompt(rawPrompt) {
  const raw = String(rawPrompt || '');
  const { cleanedText, noiseRemoved } = stripNoise(raw);
  const persona = detectPersona(cleanedText || raw);
  const structure = extractStructure(cleanedText, raw);
  const rawTokens = estimateTokens(raw);

  return {
    rawPrompt: raw,
    cleanedText,
    rawTokens,
    domain: persona.id,
    persona,
    intent: structure.intent,
    deliverables: structure.deliverables,
    constraints: structure.constraints,
    techStack: structure.techStack,
    noiseRemoved,
  };
}
