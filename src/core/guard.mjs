/**
 * Guard is an offline, conservative prompt-diff heuristic. It identifies
 * observable instruction changes, not semantic equivalence or code correctness.
 * No model, filesystem, network or process APIs are required (browser-safe).
 */
const MAX_INPUT = 65_536;
const MAX_CLAUSES = 192;
const MAX_ITEMS = 96;
const MAX_CLAUSE_LENGTH = 768;
const MAX_TOKEN = 100;
const MAX_EVIDENCE = 280;

const ACTION = '(?:fix|build|create|make|write|add|remove|delete|modify|change|update|keep|preserve|retain|maintain|use|implement|test|run|verify|ensure|check|confirm|refactor|replace|avoid|skip|include|exclude|support|allow|prevent|disable|enable|reduce|increase|return|render|validate|document|limit|require|provide|install|deploy|read|handle|export|import|optimize|improve|rename|move|leave|touch|introduce|alter|generate|send|log|store|save|strip|format|bind|set|stop|start|report|compare|ignore|override|bypass|expose|reveal|disclose|upload|ask|follow|collect|open|close|retry|break|pass|fail|inspect|never|must|shall|should|cannot|can[’\']t|without|zero|no|do\\s+not|don[’\']t)';
const ACTION_START = new RegExp(`^${ACTION}\\b`, 'i');
// Only split conjunctions before a recognisable directive. This keeps lists
// such as "fields, keys, and IDs" together rather than silently dropping them.
const COORDINATE = new RegExp(`^(?:,\\s*(?:(?:and|or|nor)\\s+)?|\\s+(?:and|or|nor)\\s+|\\s+)(?=(?:${ACTION})\\b)`, 'i');
const STOP = new Set(['a','an','the','to','of','for','with','on','in','by','at','from','and','or','is','be','are','as','it','its','our','your','this','that','please']);
const GERUNDS = new Map(Object.entries({changing:'change',adding:'add',removing:'remove',deleting:'delete',modifying:'modify',updating:'update',using:'use',installing:'install',introducing:'introduce',altering:'alter',replacing:'replace',refactoring:'refactor',touching:'touch',breaking:'break',renaming:'rename',moving:'move',logging:'log',sending:'send'}));
const HEADINGS = /^(?:\*\*)?(?:role|objective|goal|task|persona|constraints?|non[- ]goals?|guardrails?|rules?|specification(?:\s*&\s*deliverables)?|deliverables?|verification(?: loop)?|done criteria|scope(?:\s*&\s*diff boundaries)?|stack|context|requirements?|acceptance criteria)(?::|\*\*:?)?\s*/i;
const LIMITATIONS = Object.freeze([
  'Checks are deterministic lexical heuristics, not semantic equivalence, a test of code behavior, or a completeness guarantee.',
  'A pass means no discrepancy was found in the recognized evidence. Unrecognized or differently phrased instructions can still be lost.',
  'Added or uncertain language may be useful inferred guidance; review it instead of treating it as proven fabrication.',
  'Quoted prose, conditional statements, negation scope, units, and domain-specific terminology can be ambiguous. No commands are run.',
  'Inputs are capped at 65,536 characters; long clauses and large instruction lists trigger a review coverage warning.',
]);

function validate(value, name) {
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`);
  if (value.length > MAX_INPUT) throw new RangeError(`${name} exceeds ${MAX_INPUT} characters`);
  return value;
}
function excerpt(value) {
  if (value == null) return null;
  return value.length <= MAX_EVIDENCE ? value : `${value.slice(0, MAX_EVIDENCE - 1)}…`;
}
function makeCheck(kind, original, candidate, status, reason) {
  return { kind, original: excerpt(original), candidate: excerpt(candidate), status, reason };
}
// Skip fenced examples: they may contain code or sentences that aren't user directives.
// This is an intentional coverage gap, not an assertion that examples contain no intent.
function withoutFencedCode(text) {
  let fence = null;
  let skipped = false;
  const lines = text.split(/\r?\n/).map(line => {
    const m = line.match(/^\s*(`{3,}|~{3,})/);
    if (m && (!fence || (fence[0] === m[1][0] && m[1].length >= fence.length))) {
      fence = fence ? null : m[1];
      skipped = true;
      return '';
    }
    if (fence) { skipped = true; return ''; }
    return line;
  });
  return { text: lines.join('\n'), skipped };
}
function cleanClause(input) {
  let text = input.trim().replace(/^(?:[-*+]\s+|\d+[.)]\s+|#{1,6}\s+)/, '').trim();
  // Existing optimizer uses both Markdown and lightweight XML section tags.
  text = text.replace(/^<\/?(?:role|objective|scope|constraints|verification)>/i, '').replace(/<\/(?:role|objective|scope|constraints|verification)>$/i, '').trim();
  if (HEADINGS.test(text)) {
    const m = text.match(HEADINGS);
    // Avoid stripping prefixes from genuine instructions (e.g. "scope this fix").
    if (m[0].includes(':') || m[0].includes('**') || m[0].trim().length === text.length || /^#{1,6}\s/.test(input.trim())) {
      text = text.slice(m[0].length).trim().replace(/^\*\*\s*/, '');
    }
  }
  return text.replace(/^\*\*(.*)\*\*$/, '$1')
    .replace(/^(?:hey|hi|hello|okay|ok|so)[, ]+/i, '')
    .replace(/^(?:(?:can|could|would)\s+you\s+|i\s+(?:want|need)\s+you\s+to\s+)?(?:please\s+)?/i, '').trim();
}
function segment(text) {
  const out = [];
  let buffer = '';
  let hasContent = false;
  let quoted = false;
  let overflow = false;
  let lastJoin = '';
  const flush = join => {
    const cleaned = cleanClause(buffer);
    buffer = '';
    hasContent = false;
    if (cleaned) {
      if (out.length >= MAX_CLAUSES) overflow = true;
      else {
        if (cleaned.length > MAX_CLAUSE_LENGTH) overflow = true;
        out.push({ text: cleaned.slice(0, MAX_CLAUSE_LENGTH), join: lastJoin });
      }
      lastJoin = join || '';
    } else if (join) lastJoin = join;
  };
  for (let i = 0; i < text.length; i++) {
    if (out.length >= MAX_CLAUSES) { overflow = true; break; }
    const ch = text[i];
    if (ch === '`') {
      quoted = !quoted;
      hasContent = true;
      if (buffer.length <= MAX_CLAUSE_LENGTH) buffer += ch;
      else overflow = true;
      continue;
    }
    if (!quoted) {
      if (ch === '\n' || ch === ';' || ((ch === '.' || ch === '?' || ch === '!') && (i === text.length - 1 || /\s/.test(text[i + 1])))) {
        flush(''); continue;
      }
      if (hasContent && (ch === ',' || /\s/.test(ch))) {
        // Bounded lookahead keeps scanning linear with a small constant factor.
        const upcoming = text.slice(i, i + 80);
        const match = upcoming.match(COORDINATE);
        if (match) {
          const separator = match[0];
          // Plain whitespace before an imperative is only a split for "without";
          // otherwise "must add" would incorrectly become two instructions.
          if (separator.includes(',') || /\b(?:and|or|nor)\b/i.test(separator) || /^\s+without\b/i.test(upcoming)) {
            flush(/\b(?:or|nor)\b/i.test(separator) ? 'alternative' : /\band\b/i.test(separator) && !separator.includes(',') ? 'and' : 'coordinate');
            i += separator.length - 1;
            continue;
          }
        }
      }
    }
    // Ignore leading whitespace and cap the working buffer. Keep scanning the
    // bounded source for clause breaks and report any discarded content.
    if (!hasContent && /\s/.test(ch)) continue;
    hasContent = true;
    if (buffer.length <= MAX_CLAUSE_LENGTH) buffer += ch;
    else overflow = true;
  }
  flush('');
  if (quoted) overflow = true;
  return { clauses: out, overflow };
}
function canonical(s) {
  return s.toLowerCase().replace(/[’‘]/g, "'")
    .replace(/\bdo(?:\s+not|n't)\b/g, 'do not')
    .replace(/[`*]/g, '')
    .replace(/[,.!?;:](?=\s|$)/g, '')
    .replace(/\b(?:a|an|the)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function meaningful(s) {
  const words = canonical(s).match(/[\p{L}\p{N}_./+-]+/gu) || [];
  return new Set(words.slice(0, MAX_TOKEN).filter(w => !STOP.has(w)));
}
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const word of a) if (b.has(word)) common++;
  const union = a.size + b.size - common;
  return common / union;
}
function related(a, b) {
  const similarity = overlap(a.words, b.words);
  // A single shared word is weak evidence, unless it is the entire instruction.
  const shared = [...a.words].filter(w => b.words.has(w));
  return shared.length >= 2 && similarity >= 0.45 ? similarity : 0;
}
function baseVerb(body) {
  return body.replace(/^([a-z]+)\b/i, (word) => GERUNDS.get(word.toLowerCase()) || word);
}
function explicitDirective(segment, preceding) {
  let body = segment.text;
  let polarity = 'positive';
  let strength = 'required';
  let kind = 'instruction';
  let found = false;
  let ambiguousScope = false;
  // "No need to" relaxes a requirement; it does not prohibit the act.
  let m = body.match(/^no\s+need\s+to\s+(.+)/i);
  if (m) { body = m[1]; strength = 'optional'; kind = 'constraint'; found = true; }
  if (!found) {
    m = body.match(/^(?:do\s+not|don[’']t|never|must\s+not|shall\s+not|without)\s+(.+)/i);
    if (m) { body = m[1]; polarity = 'negative'; kind = 'constraint'; found = true; }
  }
  if (!found) {
    m = body.match(/^(?:avoid|should\s+not)\s+(.+)/i);
    if (m) { body = m[1]; polarity = 'negative'; strength = 'preferred'; kind = 'constraint'; found = true; }
  }
  if (!found) {
    m = body.match(/^(?:no|zero)\s+(?!more\s+than\b|fewer\s+than\b|less\s+than\b)(.+)/i);
    if (m) { body = m[1]; polarity = 'negative'; kind = 'constraint'; found = true; }
  }
  if (!found) {
    m = body.match(/^(must|shall|should|need\s+to|required\s+to)\s+(.+)/i);
    if (m) { body = m[2]; strength = /^should$/i.test(m[1]) ? 'preferred' : 'required'; kind = 'constraint'; found = true; }
  }
  if (!found) {
    // Subjects such as "the API must not change" are common in specs.
    m = body.match(/^(.{1,160}?)\s+(must|shall|should|cannot|can[’']t)\s+(not\s+)?(.+)$/i);
    if (m) {
      body = `${m[1]} ${m[4]}`;
      polarity = m[3] || /^(?:cannot|can[’']t)$/i.test(m[2]) ? 'negative' : 'positive';
      strength = /^should$/i.test(m[2]) ? 'preferred' : 'required';
      kind = 'constraint'; found = true;
    }
  }
  if (!found && ACTION_START.test(body)) {
    found = true;
    if (/^(?:keep|preserve|maintain|retain|leave|limit|prevent|ensure|require)\b/i.test(body)) kind = 'constraint';
    // "Do not X or add Y" carries the prohibition. "and" can be ambiguous,
    // so only apply inheritance to explicit alternatives (or/nor).
    if (segment.join === 'alternative' && preceding?.polarity === 'negative') {
      polarity = 'negative'; strength = preceding.strength; kind = 'constraint';
    } else if (segment.join === 'and' && preceding?.polarity === 'negative') {
      ambiguousScope = true;
    }
  }
  if (!found) return null;
  body = baseVerb(body);
  // A narrow equivalence: preserve/keep unchanged and do not change X.
  // We intentionally don't equate "keep X" with "keep X unchanged" broadly.
  if (polarity === 'positive') {
    m = body.match(/^preserve\s+(.+)/i) || body.match(/^(?:keep|leave)\s+(.+?)\s+(?:unchanged|untouched|intact)$/i);
    if (m) { body = `change ${m[1]}`; polarity = 'negative'; kind = 'constraint'; }
  }
  const key = canonical(body);
  if (!key) return null;
  return { raw: segment.text, key, words: meaningful(key), kind, polarity, strength, ambiguousScope };
}
function collectDirectives(clauses) {
  const out = [];
  const seen = new Set();
  let preceding = null;
  let overflow = false;
  for (const clause of clauses) {
    const item = explicitDirective(clause, preceding);
    preceding = item;
    if (!item) continue;
    const key = `${item.polarity}|${item.strength}|${item.key}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (out.length >= MAX_ITEMS) { overflow = true; break; }
    out.push(item);
  }
  return { items: out, overflow };
}
function compareDirectives(original, candidate) {
  const checks = [];
  const used = new Set();
  for (const item of original) {
    // Contradictions must be visible even when the candidate also repeats the
    // original instruction (e.g. "do not change API" plus "change API").
    const exact = candidate.findIndex(c => c.key === item.key && c.polarity === item.polarity && c.strength === item.strength);
    const opposite = candidate.findIndex(c => c.key === item.key && c.polarity !== item.polarity);
    if (opposite >= 0) {
      used.add(opposite);
      if (exact >= 0) used.add(exact);
      checks.push(makeCheck(item.kind, item.raw, candidate[opposite].raw, 'changed', exact >= 0 ? 'The candidate repeats the original and also states the opposite instruction.' : 'The matching instruction reverses its explicit polarity.'));
      continue;
    }
    if (exact >= 0) {
      used.add(exact);
      checks.push(makeCheck(item.kind, item.raw, candidate[exact].raw, 'preserved', 'Normalized instruction wording, polarity and requirement strength match.'));
      continue;
    }
    const strength = candidate.findIndex((c,j) => !used.has(j) && c.key === item.key && c.polarity === item.polarity);
    if (strength >= 0) {
      used.add(strength);
      checks.push(makeCheck(item.kind, item.raw, candidate[strength].raw, 'changed', 'The matching instruction changes its requirement strength.'));
      continue;
    }
    let best = -1, score = 0;
    for (let j = 0; j < candidate.length; j++) {
      if (used.has(j)) continue;
      const sim = related(item, candidate[j]);
      if (sim > score) { best = j; score = sim; }
    }
    if (best >= 0) {
      used.add(best);
      const c = candidate[best];
      checks.push(makeCheck(item.kind, item.raw, c.raw, 'uncertain', c.polarity !== item.polarity ? 'Related wording changes polarity; check whether the intended prohibition or requirement is preserved.' : 'Related wording differs; lexical matching cannot establish equivalent intent.'));
    } else {
      checks.push(makeCheck(item.kind, item.raw, null, 'missing', 'No corresponding explicit instruction was matched; a paraphrase may have been missed.'));
    }
  }
  for (let j = 0; j < candidate.length; j++) {
    if (!used.has(j)) checks.push(makeCheck(candidate[j].kind, null, candidate[j].raw, 'added', 'No corresponding explicit source instruction was matched; review this candidate addition.'));
  }
  return checks;
}

const UNIT_ALIASES = new Map(Object.entries({milliseconds:'ms',millisecond:'ms',msec:'ms',ms:'ms',seconds:'s',second:'s',secs:'s',sec:'s',s:'s',minutes:'min',minute:'min',mins:'min',min:'min',hours:'h',hour:'h',hrs:'h',hr:'h',h:'h',percent:'%',percentage:'%', '%':'%',bytes:'b',byte:'b',kb:'kb',kib:'kib',mb:'mb',mib:'mib',gb:'gb',gib:'gib',tb:'tb',tib:'tib',tests:'test',test:'test',requests:'request',request:'request',tokens:'token',token:'token',files:'file',file:'file',lines:'line',line:'line'}));
const UNIT = '(?:milliseconds?|msec|ms|seconds?|secs?|s|minutes?|mins?|hours?|hrs?|h|percent(?:age)?|%|bytes?|kib|kb|mib|mb|gib|gb|tib|tb|tests?|requests?|tokens?|files?|lines?)(?![\\w])';
const OP = '(?:at\\s+least|at\\s+most|no\\s+more\\s+than|no\\s+less\\s+than|no\\s+fewer\\s+than|less\\s+than|greater\\s+than|more\\s+than|fewer\\s+than|not\\s+exceed|maximum(?:\\s+of)?|minimum(?:\\s+of)?|max(?:\\s+of)?|min(?:\\s+of)?|under|over|below|above|exactly|<=|>=|≤|≥|<|>|=)';
const THRESHOLD_RX = new RegExp(`(?<![\\p{L}\\p{N}_])(?<op>${OP})\\s*:?\\s*(?<number>-?\\d+(?:\\.\\d+)?)(?:\\s*(?<unit>${UNIT}))?(?![\\d.])|(?<![\\p{L}\\p{N}_.])(?<plain>-?\\d+(?:\\.\\d+)?)\\s*(?<plainUnit>${UNIT})`, 'giu');
function normalOp(op) {
  const normalized = (op || '=').toLowerCase().replace(/\s+/g, ' ');
  if (/^(?:at least|no less than|no fewer than|minimum(?: of)?|min(?: of)?|>=|≥)$/.test(normalized)) return '>=';
  if (/^(?:at most|no more than|not exceed|maximum(?: of)?|max(?: of)?|<=|≤)$/.test(normalized)) return '<=';
  if (/^(?:less than|fewer than|under|below|<)$/.test(normalized)) return '<';
  if (/^(?:greater than|more than|over|above|>)$/.test(normalized)) return '>';
  return '=';
}
function collectThresholds(clauses) {
  const out = [], seen = new Set();
  let overflow = false;
  for (const { text } of clauses) {
    for (const m of text.matchAll(THRESHOLD_RX)) {
      const g = m.groups;
      const unit = UNIT_ALIASES.get((g.unit || g.plainUnit || '').toLowerCase()) || '';
      const op = normalOp(g.op);
      const value = Number(g.number || g.plain);
      if (!Number.isFinite(value)) continue;
      // Remove only the evidence itself; surrounding context disambiguates metrics.
      const context = canonical(`${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`);
      const words = meaningful(context);
      const key = `${op}|${value}|${unit}`;
      const seenKey = `${key}|${context}`;
      if (seen.has(seenKey)) continue;
      seen.add(seenKey);
      if (out.length >= MAX_ITEMS) { overflow = true; break; }
      out.push({ raw: text, evidence: m[0], context, words, key, op, value, unit });
    }
    if (overflow) break;
  }
  return { items: out, overflow };
}
function compareThresholds(original, candidate) {
  const checks = [], used = new Set();
  for (const item of original) {
    const exact = candidate.findIndex((c,j) => !used.has(j) && c.key === item.key && c.context === item.context);
    if (exact >= 0) {
      used.add(exact);
      checks.push(makeCheck('threshold', item.raw, candidate[exact].raw, 'preserved', 'The numeric value, comparator, unit and nearby wording match.'));
      continue;
    }
    // Strong context evidence is required before claiming that a numeric limit
    // changed; an identical number elsewhere is not enough to pass.
    const sameContext = candidate.findIndex((c,j) => !used.has(j) && c.context === item.context && c.unit === item.unit);
    if (sameContext >= 0) {
      used.add(sameContext);
      checks.push(makeCheck('threshold', item.raw, candidate[sameContext].raw, 'changed', 'The same nearby wording has a different numeric value or comparison operator.'));
      continue;
    }
    let best = -1, score = 0;
    for (let j = 0; j < candidate.length; j++) {
      if (used.has(j)) continue;
      const c = candidate[j];
      const similarity = overlap(item.words, c.words);
      // Include same value with altered context, and plausible unit conversion,
      // without claiming equivalence or a changed bound automatically.
      const sim = similarity >= 0.4 ? similarity + (item.unit === c.unit ? .2 : 0) : c.key === item.key ? .1 : 0;
      if (sim > score) { best = j; score = sim; }
    }
    if (best >= 0) {
      used.add(best);
      checks.push(makeCheck('threshold', item.raw, candidate[best].raw, 'uncertain', 'Numeric evidence appears related, but context or units differ; verify the limit manually.'));
    } else {
      checks.push(makeCheck('threshold', item.raw, null, 'missing', 'No corresponding numeric evidence was matched.'));
    }
  }
  for (let j = 0; j < candidate.length; j++) if (!used.has(j)) checks.push(makeCheck('threshold', null, candidate[j].raw, 'added', 'New numeric evidence was found; verify it was intended.'));
  return checks;
}

function collectReferences(text) {
  const out = [], seen = new Set();
  let overflow = false;
  // Single left-to-right scan: a backtick snippet or file path is consumed
  // as a whole, not repeatedly counted for embedded filenames/symbols.
  const pattern = /`([^`\r\n]{1,160})`|(?:\b(?:[A-Za-z0-9_@.-]+\/)+[A-Za-z0-9_@.-]+\b|\b[A-Za-z0-9_-]+\.(?:mjs|cjs|js|jsx|ts|tsx|py|json|yaml|yml|toml|sql|md|html|css|scss|rs|go|java|sh|vue|svelte)\b)|\b(?:[a-z][a-z0-9]+(?:[A-Z][A-Za-z0-9]*)+|[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)\b/g;
  for (const m of text.matchAll(pattern)) {
    const value = (m[1] ?? m[0]).trim();
    if (!value || seen.has(value)) continue;
    // Bare protocol and brand names are often prose, not file references.
    if (!m[1] && /^(?:Node\.js|Next\.js|Vue\.js|and\/or|CI\/CD|UI\/UX|TCP\/IP)$/i.test(value)) continue;
    seen.add(value);
    if (out.length >= MAX_ITEMS) { overflow = true; break; }
    out.push(value);
  }
  return { items: out, overflow };
}
function compareReferences(original, candidate) {
  const checks = [], used = new Set();
  for (const ref of original) {
    const exact = candidate.indexOf(ref);
    if (exact >= 0) {
      used.add(exact);
      checks.push(makeCheck('reference', ref, candidate[exact], 'preserved', 'Exact case-sensitive code or file reference found.'));
      continue;
    }
    const caseChange = candidate.findIndex((c,j) => !used.has(j) && c.toLowerCase() === ref.toLowerCase());
    if (caseChange >= 0) {
      used.add(caseChange);
      checks.push(makeCheck('reference', ref, candidate[caseChange], 'changed', 'Reference casing differs; it may identify a different symbol or file.'));
      continue;
    }
    // A changed filename/directory can be related, not proven identical.
    const slash = ref.lastIndexOf('/');
    const name = ref.slice(slash + 1);
    const relatedIndex = candidate.findIndex((c,j) => !used.has(j) && c !== ref && (c.endsWith(`/${name}`) || (slash >= 0 && c === name)));
    if (relatedIndex >= 0) {
      used.add(relatedIndex);
      checks.push(makeCheck('reference', ref, candidate[relatedIndex], 'uncertain', 'A similar filename was found but its path differs.'));
    } else checks.push(makeCheck('reference', ref, null, 'missing', 'Exact code or file reference was not matched.'));
  }
  for (let j = 0; j < candidate.length; j++) if (!used.has(j)) checks.push(makeCheck('reference', null, candidate[j], 'added', 'Candidate contains an additional code or file reference.'));
  return checks;
}

const AMBIGUOUS = /\b(?:as\s+(?:needed|appropriate|necessary)|if\s+(?:possible|necessary|needed)|and\/or|whatever\s+(?:works|is\s+best)|somehow|etc\.?|(?:do\s+not|don[’']t|must\s+not)\s+not\b)\b/i;

/**
 * Compare recognized evidence in an original prompt and a candidate rewrite.
 * @param {string} original
 * @param {string} candidate
 * @returns {{version:1,verdict:'review'|'pass',checks:Array,summary:Object,limitations:string[]}}
 */
export function guardPrompt(original, candidate) {
  validate(original, 'original');
  validate(candidate, 'candidate');
  const orig = withoutFencedCode(original);
  const cand = withoutFencedCode(candidate);
  const oSegments = segment(orig.text), cSegments = segment(cand.text);
  const oDirectives = collectDirectives(oSegments.clauses), cDirectives = collectDirectives(cSegments.clauses);
  const oThresholds = collectThresholds(oSegments.clauses), cThresholds = collectThresholds(cSegments.clauses);
  const oRefs = collectReferences(orig.text), cRefs = collectReferences(cand.text);
  const checks = [
    ...compareDirectives(oDirectives.items, cDirectives.items),
    ...compareThresholds(oThresholds.items, cThresholds.items),
    ...compareReferences(oRefs.items, cRefs.items),
  ];
  for (const item of oDirectives.items.filter(c => c.ambiguousScope)) {
    checks.push(makeCheck('ambiguity', item.raw, null, 'uncertain', 'A coordinated action follows a prohibition without explicit repeated negation; confirm its intended scope.'));
  }
  for (const item of cDirectives.items.filter(c => c.ambiguousScope)) {
    checks.push(makeCheck('ambiguity', null, item.raw, 'uncertain', 'A coordinated candidate action follows a prohibition without explicit repeated negation; confirm its intended scope.'));
  }
  for (const { text } of oSegments.clauses.filter(c => AMBIGUOUS.test(c.text)).slice(0, 12)) {
    checks.push(makeCheck('ambiguity', text, null, 'uncertain', 'The source uses wording that leaves implementation or negation scope open.'));
  }
  const originalClauseKeys = new Set(oSegments.clauses.map(c => canonical(c.text)));
  for (const { text } of cSegments.clauses.filter(c => AMBIGUOUS.test(c.text) && !originalClauseKeys.has(canonical(c.text))).slice(0, 12)) {
    checks.push(makeCheck('ambiguity', null, text, 'uncertain', 'The candidate includes potentially ambiguous wording.'));
  }
  if (orig.skipped || cand.skipped) checks.push(makeCheck('coverage', orig.skipped ? 'Fenced source content' : null, cand.skipped ? 'Fenced candidate content' : null, 'uncertain', 'Fenced examples were excluded from instruction extraction; inspect them manually.'));
  if ([oSegments,cSegments,oDirectives,cDirectives,oThresholds,cThresholds,oRefs,cRefs].some(x => x.overflow)) {
    checks.push(makeCheck('coverage', null, null, 'uncertain', 'Instruction coverage is limited by the bounded parser; inspect the full prompts manually.'));
  }
  if (!original.trim() || !candidate.trim() || checks.length === 0 || !oDirectives.items.length && !oThresholds.items.length && !oRefs.items.length) {
    checks.push(makeCheck('coverage', original.trim() ? excerpt(original.trim()) : null, candidate.trim() ? excerpt(candidate.trim()) : null, 'uncertain', 'The source or candidate is empty, or no supported source evidence was recognized.'));
  }
  const summary = { total: checks.length, preserved: 0, missing: 0, changed: 0, added: 0, uncertain: 0 };
  for (const check of checks) summary[check.status]++;
  return { version: 1, verdict: checks.every(c => c.status === 'preserved') ? 'pass' : 'review', checks, summary, limitations: [...LIMITATIONS] };
}
