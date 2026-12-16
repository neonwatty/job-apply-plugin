// Host integration for one paused browser draft. Only the writer may create
// the ledger, reserve edits or call the ordinary attempt handoff client.
import { createHash, randomBytes } from 'node:crypto';
import { lstat, open, readFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validateHandoffChecklist } from '../../runtime/contracts/workspace/handoff-checklist.js';
import { fromJSON } from '../../runtime/contracts/workspace/values.js';
import { reviewSession } from './form-review-session.mjs';
import { buildReviewedPacket } from './readiness-packet.mjs';

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const key = field => field.page + '.' + field.key;
const ok = new Set(['verified', 'owner-declined', 'not-applicable', 'unrequested']);
function requireCurrent(condition) {
  if (!condition) throw Error('Independent review continuity unavailable');
}

// A second durable log commits the ordered digest of every reservation.
async function confirm(folder, records) {
  const entries = await readdir(folder);
  requireCurrent(entries.length === records.length + 1);
  const checkpoint = join(folder, 'checkpoint');
  requireCurrent((await lstat(checkpoint)).isFile());
  const committed = await readFile(checkpoint, 'utf8');
  requireCurrent(committed === records.map(record => digest(record) + '\n').join(''));
  for (const [index, record] of records.entries()) {
    const path = join(folder, String(index));
    requireCurrent((await lstat(path)).isFile() && await readFile(path, 'utf8') === JSON.stringify(record));
  }
}

async function append(folder, records, record) {
  const index = records.length;
  // Exclusive creation is the compare-and-set. A partial record blocks all
  // further edits, including a retry after a lost write response.
  const file = await open(join(folder, String(index)), 'wx', 0o600);
  try {
    await file.writeFile(JSON.stringify(record));
    await file.sync();
  } finally {
    await file.close();
  }
  const checkpoint = await open(join(folder, 'checkpoint'), index === 0 ? 'wx' : 'a', 0o600);
  try {
    await checkpoint.writeFile(digest(record) + '\n');
    await checkpoint.sync();
  } finally {
    await checkpoint.close();
  }
  const directory = await open(folder, 'r');
  try { await directory.sync(); } finally { await directory.close(); }
  await confirm(folder, [...records, record]);
}

function authorizedChange(result, field, source) {
  if (field?.editable !== true || source?.policy !== 'eligible' || source.verified !== true ||
      source.authorized !== true || source.correction !== true || source.role !== field.role ||
      source.sensitive !== false || source.consent !== false) return false;
  if (field.role !== 'file') return ['missing', 'mismatch'].includes(result.status);
  if (result.status === 'missing') return source.upload === true;
  return result.status === 'wrong-document' && source.replace === true &&
    source.remove === true && source.upload === true;
}

function summary(packet, history, stop, changes) {
  const { audit, readiness } = packet;
  const verified = audit.results.filter(item => item.status === 'verified').map(item => item.id);
  const skipped = audit.results.filter(item => ok.has(item.status) && item.status !== 'verified');
  const unresolved = audit.results.filter(item => !ok.has(item.status));
  const blockers = [...audit.blockers, ...(readiness.blockerCodes ?? [])];
  if (stop) blockers.push(stop);
  const status = readiness.status === 'ready' && !stop ? 'Ready'
    : unresolved.some(item => ['unknown', 'missing-authority'].includes(item.status)) ? 'Needs Info' : 'Needs Attention';
  return { status, verifiedCount: verified.length, verified, skipped,
    documents: audit.results.filter(item => item.role === 'file'),
    batches: history.length, reserved: history.map(row => row.ids),
    corrected: verified.filter(id => history.some(row => row.ids.includes(id))),
    unresolved, blockers, correctable: changes };
}

// A stable private host directory and stable opaque draft identity must survive
// agent and attempt-client restarts. Never initialize on resume.
export async function openReview({ directory, draft, attemptRevision, writer, platformFamily, initialize = false }) {
  requireCurrent(typeof draft === 'string' && draft.trim() && typeof writer === 'string' && writer.trim()
    && Number.isSafeInteger(attemptRevision) && attemptRevision > 0);
  const folder = join(directory, digest(draft));
  const binding = digest([draft, attemptRevision, writer, platformFamily]);
  if (initialize) {
    await mkdir(folder, { mode: 0o700 });
    await append(folder, [], { binding, salt: randomBytes(32).toString('hex') });
    const parent = await open(directory, 'r');
    try { await parent.sync(); } finally { await parent.close(); }
  }
  const stat = await lstat(folder);
  requireCurrent(stat.isDirectory() && !(stat.mode & 0o077));
  const entries = await readdir(folder);
  requireCurrent(entries.length >= 2 && entries.length <= 4);
  const records = [];
  for (let i = 0; i < entries.length - 1; i++) {
    const file = join(folder, String(i));
    requireCurrent((await lstat(file)).isFile());
    records.push(JSON.parse(await readFile(file, 'utf8')));
  }
  await confirm(folder, records);
  const [origin, ...history] = records;
  requireCurrent(origin.binding === binding && /^[a-f0-9]{64}$/.test(origin.salt));
  for (const row of history) {
    requireCurrent(row.kind === 'batch' && Array.isArray(row.ids) && row.ids.length > 0 &&
      row.ids.every(id => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,59}\.[a-z][a-z0-9_-]{0,59}$/.test(id)) &&
      row.binding === binding && Number.isSafeInteger(row.revision) && row.revision > 0 &&
      /^[a-f0-9]{64}$/.test(row.before));
  }
  let pending;
  let spent = false;
  function audit(input) {
    requireCurrent(!pending && !spent);
    const evidence = structuredClone(input);
    const { current, observation, sources } = evidence;
    requireCurrent(current.draft === draft && current.writer === writer &&
      current.attemptRevision === attemptRevision && current.platformFamily === platformFamily &&
      current.observationRevision > (history.at(-1)?.revision ?? 0));
    const packet = buildReviewedPacket(evidence);
    const { results, blockers } = packet.audit;
    const fields = new Map(observation.fields.map(field => [key(field), field]));
    const answers = new Map(sources.map(source => [key(source), source]));
    // If an otherwise correct document is duplicated in a wrong slot, leave
    // the correct slot alone. Its uniqueness still requires the next audit.
    const problems = results.filter(item => {
      if (ok.has(item.status)) return false;
      if (item.status !== 'duplicate') return true;
      const field = fields.get(item.id);
      const approved = answers.get(item.id);
      return field.files.length !== 1 || field.files[0].sha256 !== approved.sha256 ||
        !results.some(other => other.status === 'wrong-document' &&
          fields.get(other.id).files[0].sha256 === approved.sha256);
    });
    const before = digest([origin.salt, [...fields.keys()].sort().map(id => {
      const { role, value, files, valid, upload } = fields.get(id);
      return [id, role, value, files?.map(file => file.sha256), valid, upload];
    })]);
    let stop;
    if (blockers.length || observation.fields.some(field => typeof field.valid !== 'boolean') ||
        observation.adapterState !== 'accessible' ||
        observation.finalControlState !== 'available' || !Array.isArray(observation.validationErrorControlIds) ||
        observation.validationErrorControlIds.length) stop = 'review-required';
    else if (history.some(row => row.before === before)) stop = 'unchanged-or-repeated';
    else if (problems.length && history.length >= 2) stop = 'correction-limit';
    else if (problems.some(item => !authorizedChange(item, fields.get(item.id), answers.get(item.id)) ||
        (item.role === 'file' && observation.uploadCapability !== 'available'))) stop = 'owner-action';
    const candidates = stop ? [] : problems.map(item => item.id);
    const { session, requiresOwner } = reviewSession(evidence, packet, new Set(candidates));
    if (!stop && requiresOwner) stop = 'remaining-session-actions';
    const ids = stop ? [] : candidates;
    const report = summary(packet, history, stop, ids);
    report.pendingCount = session.pendingFields.length;
    report.remainingActions = [...session.handoffChecklist];
    if (report.pendingCount) report.status = 'Needs Info';
    if (packet.readiness.screeningSourceControlIds) {
      report.screeningSources = packet.readiness.screeningSourcesByControl;
    }
    pending = { evidence, packet, before, ids, report, session };
    return structuredClone(report);
  }

  async function take(kind, validate) {
    const decision = pending;
    requireCurrent(decision && (kind !== 'batch' || (decision.ids.length && history.length < 2)));
    if (kind === 'handoff') validateHandoffChecklist(fromJSON(decision.session.handoffChecklist));
    pending = null;
    spent = true;
    const { evidence, before, ids } = decision;
    requireCurrent(isDeepStrictEqual(await validate(), evidence));
    const latest = await lstat(folder);
    requireCurrent(latest.ino === stat.ino && latest.dev === stat.dev);
    await confirm(folder, records);
    await append(folder, records, { kind, binding, before, ids, revision: evidence.current.observationRevision });
    return decision;
  }

  async function correct({ validate, edit }) {
    const { ids, evidence } = await take('batch', validate);
    for (const id of ids) {
      // The writer must recheck the intended target and authority at each edit.
      const source = evidence.sources.find(item => key(item) === id);
      const target = evidence.observation.fields.find(item => key(item) === id);
      await edit(id, structuredClone(source), structuredClone(target));
    }
    return { batches: history.length + 1, needsFreshAudit: true };
  }

  async function handoff({ validate, send }) {
    const { packet, report, session: remaining } = await take('handoff', validate);
    const info = report.status === 'Needs Info';
    const ready = report.status === 'Ready';
    const status = ready ? 'awaiting_review' : 'needs_info';
    const blockers = [];
    if (info) blockers.push({ type: 'information', code: 'owner-input-required' });
    if (report.unresolved.some(item => item.status === 'site-required-opt-in-conflict')) {
      blockers.push({ type: 'owner_review', code: 'site-required-opt-in-conflict' });
    }
    if (!blockers.length) blockers.push({ type: 'browser_handoff', code: 'browser-state-uncertain' });
    const session = ready ? { status: 'review', attemptRevision, readinessInput: packet.readinessInput }
      : { status: 'active', attemptRevision, blockers };
    requireCurrent(await send(status, { ...session, ...remaining }) === status);
    return { ...report, saved: status };
  }
  return { audit, correct, handoff };
}
