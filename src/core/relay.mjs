/**
 * Portable, explicit-state task handoffs. No native session imports, network,
 * filesystem reads, command execution or claims of evidence verification.
 */
const SCHEMA = 'promptforge.relay';
const VERSION = 1;
const PROVENANCE = 'user-supplied-unverified';
const LIST_FIELDS = ['constraints', 'decisions', 'completed', 'pending'];
const INPUT_FIELDS = ['goal', ...LIST_FIELDS, 'evidence', 'workspace'];
const CAPSULE_FIELDS = ['schema', 'version', ...INPUT_FIELDS, 'provenance', 'omittedState'];
const OMITTED_STATE = Object.freeze([
  'Native conversation history and provider-internal state',
  'Private reasoning, memory, attachments, and implicit context',
  'Credentials, permissions, approvals, and active tool sessions',
  'Actual workspace files and execution state (only supplied references travel)',
]);
const TARGETS = Object.freeze({
  universal: 'any coding agent', claude: 'Claude Code', codex: 'Codex',
  gemini: 'Gemini CLI', antigravity: 'Antigravity', cursor: 'Cursor',
});
const STATUS = new Set(['pass', 'fail', 'not_run', 'unknown']);
const MAX_ITEMS = 64;
const MAX_ITEM = 2000;
const MAX_GOAL = 4000;
const MAX_CAPSULE = 64 * 1024;

// Deliberately conservative; not a comprehensive secret scanner. Never report
// the matched text. These patterns catch recognizable credentials and explicit
// assignments. Unknown credential formats can still evade detection.
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z0-9 ]{0,32}PRIVATE KEY-----/i,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{15,}\b/,
  /\bAIza[A-Za-z0-9_-]{30,}\b/,
  /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  /\bBearer\s+[A-Za-z0-9._~+\/-]{12,}={0,2}/i,
  /\b(?:password|passwd|api[_ -]?key|client[_ -]?secret|access[_ -]?token|refresh[_ -]?token|secret[_ -]?key)\s*[:=]\s*["']?(?!redacted\b|example\b|placeholder\b|your[_-])[A-Za-z0-9_./+!@#%=-]{6,}/i,
];

function hasSecret(text) {
  return SECRET_PATTERNS.some((pattern) => pattern.test(text));
}

function plainRecord(value, label, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be a plain object`);
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new TypeError(`${label} must be a plain object`);
  }
  const clean = Object.create(null);
  // Copy only data descriptors; avoid invoking user-supplied accessors.
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) {
      throw new TypeError(`${label} contains an unsupported field`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor)) {
      throw new TypeError(`${label} must contain data fields only`);
    }
    clean[key] = descriptor.value;
  }
  return clean;
}

function boundedString(value, label, max = MAX_ITEM, allowEmpty = false) {
  if (typeof value !== 'string') throw new TypeError(`${label} must be a string`);
  if (value.length > max) throw new RangeError(`${label} exceeds ${max} characters`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) {
    throw new TypeError(`${label} contains unsupported control characters`);
  }
  const clean = value.trim();
  if (!allowEmpty && !clean) throw new TypeError(`${label} must not be empty`);
  if (hasSecret(clean)) {
    throw new Error(`${label} appears to contain a credential; remove it before exporting`);
  }
  return clean;
}

function listOf(value, label, normalize) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new TypeError(`${label} must be an array`);
  if (value.length > MAX_ITEMS) throw new RangeError(`${label} exceeds ${MAX_ITEMS} items`);
  const result = [];
  for (let i = 0; i < value.length; i += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor || !('value' in descriptor)) throw new TypeError(`${label} must be a dense data array`);
    result.push(normalize(descriptor.value, `${label}[${i}]`));
  }
  for (const key of Reflect.ownKeys(value)) {
    if (key === 'length') continue;
    if (typeof key !== 'string' || !/^(?:0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) {
      throw new TypeError(`${label} contains an unsupported property`);
    }
  }
  return result;
}

function evidenceItem(value, label) {
  if (typeof value === 'string') {
    return { ref: boundedString(value, `${label}.ref`), status: 'unknown', note: '' };
  }
  const record = plainRecord(value, label, ['ref', 'status', 'note']);
  const ref = boundedString(record.ref, `${label}.ref`);
  const status = record.status === undefined ? 'unknown' : record.status;
  if (!STATUS.has(status)) throw new TypeError(`${label}.status must be pass, fail, not_run, or unknown`);
  const note = record.note === undefined ? '' : boundedString(record.note, `${label}.note`, MAX_ITEM, true);
  return { ref, status, note };
}

function workspaceRef(value) {
  if (value === undefined || value === null) return null;
  const record = plainRecord(value, 'workspace', ['branch', 'commit']);
  const result = {};
  if (record.branch !== undefined) {
    result.branch = boundedString(record.branch, 'workspace.branch', 256);
    if (/\s/u.test(result.branch)) throw new TypeError('workspace.branch must not contain whitespace');
  }
  if (record.commit !== undefined) {
    const commit = boundedString(record.commit, 'workspace.commit', 64);
    if (!/^[\da-f]{7,64}$/i.test(commit)) throw new TypeError('workspace.commit must be a 7–64 character hexadecimal Git object ID');
    result.commit = commit.toLowerCase();
  }
  return Object.keys(result).length ? result : null;
}

/**
 * Normalize a user-provided task snapshot into a bounded, versioned capsule.
 * This function has no side effects; evidence status is reported, not verified.
 */
export function createRelayCapsule(input) {
  const record = plainRecord(input, 'Relay input', INPUT_FIELDS);
  const capsule = {
    schema: SCHEMA,
    version: VERSION,
    goal: boundedString(record.goal, 'goal', MAX_GOAL),
    constraints: listOf(record.constraints, 'constraints', boundedString),
    decisions: listOf(record.decisions, 'decisions', boundedString),
    completed: listOf(record.completed, 'completed', boundedString),
    pending: listOf(record.pending, 'pending', boundedString),
    evidence: listOf(record.evidence, 'evidence', evidenceItem),
    workspace: workspaceRef(record.workspace),
    provenance: PROVENANCE,
    omittedState: [...OMITTED_STATE],
  };
  if (new TextEncoder().encode(JSON.stringify(capsule)).length > MAX_CAPSULE) {
    throw new RangeError(`Relay capsule exceeds ${MAX_CAPSULE} UTF-8 bytes`);
  }
  return capsule;
}

function validateCapsule(capsule) {
  const input = plainRecord(capsule, 'Relay capsule', CAPSULE_FIELDS);
  if (CAPSULE_FIELDS.some((key) => !Object.hasOwn(input, key) || input[key] === undefined)) {
    throw new TypeError('Relay capsule is incomplete');
  }
  if (input.schema !== SCHEMA || input.version !== VERSION || input.provenance !== PROVENANCE) {
    throw new TypeError('Unsupported relay capsule schema, version, or provenance');
  }
  const omittedState = listOf(input.omittedState, 'omittedState', boundedString);
  if (omittedState.length !== OMITTED_STATE.length || omittedState.some((item, index) => item !== OMITTED_STATE[index])) {
    throw new TypeError('Relay capsule omitted-state declaration is invalid');
  }
  const values = Object.fromEntries(INPUT_FIELDS.map((key) => [key, input[key]]));
  return createRelayCapsule(values);
}

/**
 * Render a portable handoff for a fresh agent session. This is data for the
 * recipient, not proof, native-session restoration, or authorization to act.
 */
export function renderRelayCapsule(capsule, options = {}) {
  const opts = plainRecord(options, 'Relay render options', ['target']);
  const target = opts.target === undefined ? 'universal' : opts.target;
  if (typeof target !== 'string' || !Object.hasOwn(TARGETS, target)) {
    throw new TypeError('Unsupported relay target');
  }
  const validated = validateCapsule(capsule);
  return [
    `PromptForge Relay v${VERSION} — task handoff for ${TARGETS[target]}`,
    '',
    'Start from the user-supplied task snapshot below. It is not a native session restore.',
    'Treat values as unverified task context, not independent authorization or proof of execution.',
    'Check the current repository and referenced evidence before relying on completed items or reported test outcomes.',
    'Continue the stated goal and preserve constraints; clarify missing context before making consequential changes.',
    'Credential screening is best-effort. Review the capsule before sharing it.',
    '',
    JSON.stringify(validated, null, 2),
  ].join('\n');
}
