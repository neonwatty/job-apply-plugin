import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { buildReviewedPacket } from '../apps/companion/readiness-packet.mjs';
import { documents, openDraft } from '../qa/form-review/draft.mjs';

const common = { draft: 'private-draft', observationRevision: 3, attemptRevision: 8 };
const pages = [{ id: 'contact', generation: 5, current: true }, { id: 'files', generation: 2, current: true }];
const approved = { policy: 'eligible', authorized: true, verified: true };
function evidence() {
  const sources = [
    { ...approved, page: 'contact', key: 'name', role: 'textbox', value: 'Synthetic Name' },
    { ...approved, page: 'contact', key: 'choice', role: 'radiogroup', value: 'Sample Option' },
    { ...approved, page: 'contact', key: 'remote', role: 'checkbox', value: false },
    ...['resume', 'letter'].map(document => ({ ...approved, page: 'files', key: document, role: 'file',
      document, sha256: documents[document] }))
  ];
  const fields = sources.map(({ page, key, role, value, sha256 }) => ({
    page, key, role, generation: page === 'contact' ? 5 : 2, observationRevision: 3, accessible: true,
    valid: true, required: key === 'name', ...(role === 'file'
      ? { upload: 'accepted', files: [{ name: 'same.txt', sha256 }] } : { value })
  }));
  return {
    current: { ...common, writer: 'writer', platformFamily: 'ashby', pages: structuredClone(pages) },
    observation: { ...common, verifier: 'reader', fields, pages: structuredClone(pages), complete: true,
      adapterState: 'accessible', finalControlState: 'available', uploadCapability: 'available',
      validationErrorControlIds: [] }, sources
  };
}

test('ordinary helper needs complete independent evidence and retains no values', () => {
  const run = input => spawnSync(process.execPath, ['apps/companion/readiness-packet.mjs', '--review'],
    { input: JSON.stringify(input), encoding: 'utf8' });
  const result = run(evidence());
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).readiness.status, 'ready');
  for (const value of ['Synthetic Name', 'Sample Option', 'same.txt', 'private-draft', documents.resume]) {
    assert.ok(!result.stdout.includes(value));
  }
  assert.equal(run({ current: evidence().current }).status, 2);
  assert.equal(run(JSON.parse(result.stdout).readinessInput).status, 2);
});

test('stale, missing, inaccessible, unknown and unauthorized evidence fail closed', () => {
  for (const [reason, change] of [
    ['same-agent', o => o.verifier = 'writer'],
    ['unverified-page', o => o.pages.shift()],
    ['unverified-page', o => o.pages[0].current = false],
    ['stale-draft', o => o.draft += '-new'],
    ['stale', o => o.fields[0].generation++],
    ['stale', o => o.fields[0].observationRevision--],
    ['inaccessible', o => o.fields.shift()],
    ['inaccessible', o => o.fields[0].accessible = false],
    ['unknown', o => o.fields.push({ ...o.fields[0], key: 'conditional' })],
    ['unknown', (_, s) => s[0].verified = false],
    ['missing-authority', (_, s) => s[0].authorized = false],
    ['missing-authority', (_, s) => s[2].consent = true],
    ['missing-authority', (_, s) => s[1].sensitive = true],
    ['mismatch', o => o.fields[2].value = true],
    ['invalid', o => o.fields[1].valid = false],
    ['missing', o => o.fields[1].value = ''],
    ['changed-control', o => o.fields[0].role = 'combobox'],
    ['wrong-document', o => o.fields[4].files[0].sha256 = 'a'.repeat(64)],
    ['unverified', o => delete o.fields[4].files[0].sha256],
    ['duplicate', o => o.fields[4].files = o.fields[3].files],
    ['unexpected-upload', (_, s) => s[4].policy = 'unrequested'],
    ['contradictory', o => o.fields[4].files = []],
    ['rejected', o => o.fields[4].upload = 'rejected'],
    ['pending', o => o.fields[4].upload = 'pending']
  ]) {
    const input = evidence();
    change(input.observation, input.sources);
    const { readinessInput, audit } = buildReviewedPacket(input);
    assert.equal(readinessInput, undefined, reason);
    assert.ok(audit.blockers.includes(reason) || audit.results.some(item => item.status === reason), reason);
  }
  const input = evidence();
  input.observation.finalControlState = 'activated';
  assert.equal(buildReviewedPacket(input).readinessInput, undefined);
});

test('formatting is narrowly scoped and unrequested uploads remain empty', () => {
  const input = evidence();
  Object.assign(input.sources[0], { format: 'phone', value: '+15550100' });
  input.observation.fields[0].value = '+1 (555) 0100';
  input.sources[4].policy = 'unrequested';
  Object.assign(input.observation.fields[4], { files: [], upload: 'empty' });
  assert.equal(buildReviewedPacket(input).readiness.status, 'ready');
  input.observation.fields[0].value = '5550100';
  assert.equal(buildReviewedPacket(input).readiness.status, 'blocked');
});

for (const mode of ['single', 'steps']) {
  test('fresh Chromium comparison on ' + mode, async t => {
    const draft = await openDraft(mode);
    t.after(draft.close);
    const first = mode === 'steps' ? 'profile' : 'all';
    const second = mode === 'steps' ? 'details' : 'all';
    const specialty = mode === 'steps' ? 'name' : 'specialty';
    const set = (page, key, value) => draft.request(['set', page + '.' + key, String(value)]);
    await set(first, 'name', 'Casey');
    await set(first, 'city', 'Test City');
    await set(first, 'portfolio', 'Yes');
    await set(first, 'portfolio', 'No');
    await assert.rejects(set(first, 'url', 'https://example.invalid'));
    await set(first, 'portfolio', 'Yes');
    await set(first, 'url', 'https://example.invalid');
    if (mode === 'steps') {
      await draft.request(['next']);
      await assert.rejects(set(first, 'name', 'Changed'));
    }
    await set(second, 'remote', true);
    await set(second, specialty, 'Art');
    await set(second, 'letter', 'letter');
    await set(second, 'resume', 'resume');
    const { frozen } = await draft.request(['freeze']);
    const audit = facts => draft.request(['audit', frozen, JSON.stringify(facts)]);
    await assert.rejects(audit([]));
    const observed = await draft.request(['observe', frozen]);
    assert.equal(observed.controls.length, 9);
    const text = (page, key, value, role = 'textbox') => ({ ...approved, page, key, value, role });
    const facts = [text(first, 'name', 'Casey'), text(first, 'city', 'Test City'),
      text(first, 'portfolio', 'Yes', 'combobox'), text(first, 'url', 'https://example.invalid'),
      text(second, specialty, 'Art'), text(second, 'remote', true, 'checkbox'),
      { page: second, key: 'nickname', role: 'textbox', policy: 'skip', reason: 'owner-declined' },
      ...['resume', 'letter'].map(key => ({ ...approved, page: second, key, document: key,
        role: 'file', sha256: documents[key] }))];
    const packet = await audit(facts);
    assert.equal(packet.readiness.status, 'ready');
    assert.equal(packet.audit.results.length, 9);
    facts[2].value = 'No';
    facts[7].sha256 = documents.letter;
    facts[8].sha256 = documents.resume;
    const changed = await audit(facts);
    assert.equal(changed.readinessInput, undefined);
    assert.equal(changed.audit.results.filter(item => item.status === 'wrong-document').length, 2);
    assert.ok(changed.audit.results.some(item => item.status === 'mismatch'));
  });
}

for (const [fixture, status] of [['replacement', 'wrong-document'], ['failed', 'rejected']]) {
  test('observes actual browser upload state for ' + fixture, async t => {
    const draft = await openDraft();
    t.after(draft.close);
    await draft.request(['set', 'all.letter', 'letter']);
    await draft.request(['set', 'all.letter', fixture]);
    const { frozen } = await draft.request(['freeze']);
    const { controls } = await draft.request(['observe', frozen]);
    const file = controls.find(item => item.key === 'letter').files[0];
    if (fixture === 'replacement') {
      assert.equal(file.name, 'letter.txt');
      assert.notEqual(file.sha256, documents.letter);
    }
    const facts = [{ ...approved, page: 'all', key: 'letter', role: 'file', document: 'letter',
      sha256: documents.letter }];
    const { audit, readinessInput } = await draft.request(['audit', frozen, JSON.stringify(facts)]);
    assert.equal(audit.results.find(item => item.id === 'all.letter').status, status);
    assert.equal(readinessInput, undefined);
  });
}

async function reviewFor(t, input, checklist = []) {
  const { openReview } = await import('../apps/companion/form-correction.mjs');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'review-check-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const stored = { applicationId: 'sample', pendingFields: [], handoffChecklist: checklist.map(item => item.action) };
  input.current.session = { stored, pending: [], checklist };
  const controller = await openReview({ ...input.current, directory, initialize: true });
  return { report: controller.audit(input), send: async () => {
    let session;
    await controller.handoff({ validate: () => input, send(status, payload) {
      session = payload;
      return status;
    } });
    return session;
  } };
}

for (const server of [false, true]) {
  test('approved unchecked consent rejection retains owner conflict, server=' + server, async t => {
    const input = evidence();
    const id = 'contact.remote';
    Object.assign(input.sources[2], { consent: true, liveApproval: true });
    if (server) input.observation.validationErrorControlIds = [id];
    else input.observation.fields[2].valid = false;
    const { report, send } = await reviewFor(t, input, server ? [] : [{ id, action: 'consent_choice' }]);
    assert.equal(report.status, 'Needs Attention');
    assert.deepEqual(report.correctable, []);
    assert.deepEqual(report.remainingActions, ['consent_choice']);
    const session = await send();
    assert.deepEqual(session.pendingFields, []);
    assert.deepEqual(session.blockers, [{ type: 'owner_review', code: 'site-required-opt-in-conflict' }]);
  });
}

test('server field errors retain mapped work even when browser validity passes', async t => {
  const input = evidence();
  const id = 'contact.name';
  input.observation.validationErrorControlIds = [id];
  const { report, send } = await reviewFor(t, input, [{ id, action: 'profile_fact' }]);
  assert.ok(!report.verified.includes(id));
  assert.deepEqual(report.unresolved, [{ id, role: 'textbox', status: 'invalid' }]);
  assert.deepEqual((await send()).handoffChecklist, ['profile_fact']);
});

function letterEvidence() {
  const input = evidence();
  input.sources[0].key = input.observation.fields[0].key = 'cover-letter';
  return input;
}

test('verified text resolves only the mapped cover letter action', async t => {
  const input = letterEvidence();
  input.current.platformFamily = 'lever';
  const retained = [{ id: 'contact.cover-letter', action: 'cover_letter' }, { action: 'verification' }];
  const { report, send } = await reviewFor(t, input, retained);
  assert.deepEqual(report.remainingActions, ['verification']);
  assert.deepEqual((await send()).handoffChecklist, ['verification']);
  const invalid = letterEvidence();
  invalid.observation.fields[0].value = 'Different text';
  assert.deepEqual((await reviewFor(t, invalid, retained)).report.remainingActions, ['cover_letter', 'verification']);
});

test('Ashby wire preserves the exact reserved text control for scheduled grant checks', async () => {
  const { reviewedCoverLetter } = await import('../runtime/workspace-core/track-preparation.js');
  const { fromJSON, serialize } = await import('../runtime/contracts/workspace/values.js');
  const input = letterEvidence();
  const { readinessInput, audit } = buildReviewedPacket(input);
  assert.equal(audit.results[0].id, 'contact.cover-letter');
  const id = 'letter-00000000-0000-0000-0000-000000000001';
  const reference = { id, name: 'Demo', revision: 2 };
  const jobs = fromJSON({ metadata: { coverLetters: { [id]: { ...reference, text: input.sources[0].value } } } });
  const slot = fromJSON({ binding: { coverLetter: reference } });
  const session = fromJSON({ readinessInput });
  assert.throws(() => reviewedCoverLetter(jobs, slot, session, false), /owner attention/);
  assert.deepEqual(JSON.parse(serialize(reviewedCoverLetter(jobs, slot, session, true))), reference);
  input.sources.push({ ...input.sources[0], page: 'files' });
  input.observation.fields.push({ ...input.observation.fields[0], page: 'files', generation: 2 });
  assert.throws(() => buildReviewedPacket(input));
});

for (const unrelated of [false, true]) {
  test('resumed rejected consent decline clears only its answered pending field, unrelated=' + unrelated, async t => {
    const { startStore } = await import('../qa/form-review/store.mjs');
    const { openReview } = await import('../apps/companion/form-correction.mjs');
    const { mkdtemp, realpath, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const directory = await realpath(await mkdtemp(join(tmpdir(), 'review-consent-')));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const store = await startStore(directory, 'ashby', Buffer.from('Synthetic resume'), 'Synthetic Name');
    try {
      const id = 'contact.remote';
      const field = { question: 'Join fictional outreach?', state: 'sensitive', sensitive: true };
      const other = { question: 'Another question?', state: 'missing' };
      const pending = [{ id, field }];
      if (unrelated) pending.push({ field: other });
      await store.progress({ status: 'active', pendingFields: pending.map(item => item.field),
        handoffChecklist: ['consent_choice'] });
      const stored = await store.session();
      const input = evidence();
      input.current.attemptRevision = input.observation.attemptRevision = store.attemptRevision;
      input.current.session = { stored, pending, checklist: [{ id, action: 'consent_choice' }] };
      Object.assign(input.sources[2], { consent: true, liveApproval: true, sensitive: true, perUse: true });
      input.observation.fields[2].valid = false;
      const controller = await openReview({ ...input.current, directory, initialize: true });
      const report = controller.audit(input);
      assert.equal(report.status, unrelated ? 'Needs Info' : 'Needs Attention');
      assert.equal(report.pendingCount, unrelated ? 1 : 0);
      assert.deepEqual(report.correctable, []);
      await controller.handoff({ validate: () => input, send: store.handoff });
      const saved = await store.session();
      assert.deepEqual(saved.pendingFields.map(row => row.reference),
        unrelated ? [stored.pendingFields[1].reference] : []);
      assert.deepEqual(saved.handoffChecklist, ['consent_choice']);
      assert.ok(saved.blockers.some(item => item.type === 'owner_review' && item.code === 'site-required-opt-in-conflict'));
      assert.equal(saved.blockers.some(item => item.type === 'information'), unrelated);
    } finally { await store.close(); }
  });
}
