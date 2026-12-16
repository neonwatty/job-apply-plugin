// Ephemeral comparison only. Never return observed data, source values or document digests.
const idPattern = /^[a-z][a-z0-9_-]{0,59}$/;
const roles = ['textbox', 'checkbox', 'combobox', 'radiogroup', 'file'];
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const validId = value => typeof value === 'string' && idPattern.test(value);
function requireEvidence(ok) {
  if (!ok) throw Error('Invalid independent review evidence');
}

function index(items, key, limit) {
  requireEvidence(Array.isArray(items) && items.length <= limit);
  const result = new Map();
  for (const item of items) {
    const id = key(item);
    requireEvidence(!result.has(id));
    result.set(id, item);
  }
  return result;
}

function pageKey(page) {
  requireEvidence(validId(page.id) && positive(page.generation));
  return page.id;
}

function fieldKey(field) {
  requireEvidence(validId(field.page) && validId(field.key) && roles.includes(field.role));
  return field.page + '.' + field.key;
}

function checkFile(field, source, allFiles) {
  const { files, upload } = field;
  if (!Array.isArray(files)) return 'unverified';
  if (source.policy === 'unrequested') {
    return files.length || upload !== 'empty' || field.required ? 'unexpected-upload' : 'unrequested';
  }
  if (!['resume', 'letter'].includes(source.document) || !digest(source.sha256)) return 'unverified';
  if (upload === 'rejected' || upload === 'pending' || upload === 'contradictory') return upload;
  if (files.length > 1) return 'duplicate';
  if (!files.length) return upload === 'empty' ? 'missing' : 'contradictory';
  const file = files[0];
  if (!digest(file?.sha256)) return 'unverified';
  if (upload !== 'accepted') return upload === 'empty' ? 'contradictory' : 'unverified';
  if (file.sha256 !== source.sha256) return 'wrong-document';
  if (allFiles.filter(item => item?.sha256 === file.sha256).length > 1) return 'duplicate';
  return 'verified';
}

function classify(field, source, allFiles) {
  if (!field || field.accessible !== true) return 'inaccessible';
  if (!source || source.policy === 'unknown') return 'unknown';
  if (source.role !== field.role) return 'changed-control';
  if (source.policy === 'skip' && field.role !== 'file') {
    if (!['owner-declined', 'not-applicable'].includes(source.reason) || field.required) return 'unverified';
    if (field.value !== (field.role === 'checkbox' ? false : '')) return 'unexpected-answer';
    return source.reason;
  }
  if (source.policy !== 'unrequested' || field.role !== 'file') {
    if (source.policy !== 'eligible' || source.verified !== true) return 'unknown';
    if (source.authorized !== true || (source.sensitive && source.perUse !== true) ||        (source.consent && source.liveApproval !== true)) return 'missing-authority';
  }
  if (field.role === 'file') return checkFile(field, source, allFiles);
  if (field.role === 'checkbox') {
    if (typeof source.value !== 'boolean' || typeof field.value !== 'boolean') return 'unverified';
  } else {
    if (typeof source.value !== 'string' || !source.value.trim() || typeof field.value !== 'string') return 'unverified';
    if (!field.value.trim()) return 'missing';
  }
  return equivalent(field, source) ? 'verified' : 'mismatch';
}

const passing = ['verified', 'owner-declined', 'not-applicable', 'unrequested'];
export function compareReview({ current, observation, sources }) {
  requireEvidence(typeof current.draft === 'string' && current.draft.length &&
    positive(current.observationRevision) && positive(current.attemptRevision) &&
    typeof current.writer === 'string' && current.writer.trim() &&
    typeof observation.verifier === 'string' && observation.verifier.trim());
  const expected = index(current.pages, pageKey, 32);
  const seen = index(observation.pages, pageKey, 32);
  const fields = index(observation.fields, fieldKey, 256);
  const answers = index(sources, fieldKey, 256);
  const blockers = [];
  if (current.writer.trim() === observation.verifier.trim()) blockers.push('same-agent');
  if (!expected.size || !fields.size || observation.complete !== true) blockers.push('incomplete');
  if (observation.draft !== current.draft || observation.attemptRevision !== current.attemptRevision ||
      observation.observationRevision !== current.observationRevision) blockers.push('stale-draft');
  for (const id of new Set([...expected.keys(), ...seen.keys()])) {
    if (!expected.has(id) || expected.get(id)?.generation !== seen.get(id)?.generation ||
        seen.get(id)?.current !== true || ![...fields.values()].some(field => field.page === id)) {
      blockers.push('unverified-page');
    }
  }
  const requested = new Set();
  const hashes = new Set();
  for (const source of answers.values()) {
    if (source.role !== 'file' || source.policy !== 'eligible') continue;
    if (requested.has(source.document) || hashes.has(source.sha256)) blockers.push('ambiguous-documents');
    requested.add(source.document);
    hashes.add(source.sha256);
  }
  const files = [...fields.values()].filter(f => f.role === 'file').flatMap(f => f.files ?? []);
  const validationErrors = new Set(observation.validationErrorControlIds);
  const results = [];
  for (const id of new Set([...fields.keys(), ...answers.keys()])) {
    const field = fields.get(id);
    const source = answers.get(id);
    if (field) requireEvidence(typeof field.required === 'boolean');
    let status = classify(field, source, files);
    if (field && (!seen.has(field.page) || field.generation !== seen.get(field.page).generation ||
        seen.get(field.page).current !== true || field.generation !== expected.get(field.page)?.generation ||
        field.observationRevision !== current.observationRevision)) status = 'stale';
    if (passing.includes(status) && (field.valid !== true || validationErrors.has(id))) {
      const rejectedDecline = status === 'verified' && field.role === 'checkbox' && field.value === false &&
        source.consent === true && source.liveApproval === true && (field.valid === false || validationErrors.has(id));
      status = rejectedDecline ? 'site-required-opt-in-conflict' : 'invalid';
    }
    results.push({ id, role: (field ?? source).role, status });
  }
  if (blockers.length || observation.adapterState !== 'accessible') {
    for (const item of results) item.status = 'unverified';
  }
  return { results, blockers, passed: !blockers.length && results.every(item => passing.includes(item.status)) };
}

// Only permit punctuation changes for a verified phone field. No inferred
// country codes, case folding, fuzzy answers or coercing selected options.
function equivalent(field, source) {
  if (field.value === source.value) return true;
  if (field.role !== 'textbox' || source.format !== 'phone') return false;
  const phone = value => /^\+?[\d ().-]+$/.test(value) && /\d/.test(value)
    ? value.replace(/[ ().-]/g, '') : null;
  return phone(field.value) !== null && phone(field.value) === phone(source.value);
}
