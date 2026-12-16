import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, readFile, readdir, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openReview } from '../apps/companion/form-correction.mjs';
import { openDraft, documents } from '../qa/form-review/draft.mjs';

async function temporary(t) {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'form-review-')));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

const permission = { policy: 'eligible', verified: true, authorized: true, sensitive: false, consent: false, correction: true };
function decisions(mode) {
  const first = mode === 'single' ? 'all' : 'profile';
  const second = mode === 'single' ? 'all' : 'details';
  const answer = (page, key, value, role = 'textbox') => ({ page, key, value, role, ...permission });
  return [
    answer(first, 'name', 'Casey Fiction'), answer(first, 'city', 'Fiction City'),
    answer(first, 'portfolio', 'Yes', 'combobox'), answer(first, 'url', 'https://example.invalid'),
    answer(second, 'remote', true, 'checkbox'), answer(second, mode === 'single' ? 'specialty' : 'name', 'Art'),
    { page: second, key: 'nickname', policy: 'skip', reason: 'owner-declined', role: 'textbox' },
    ...['resume', 'letter'].map(key => ({ ...permission, role: 'file', page: second, key, document: key,
      sha256: documents[key], upload: true, remove: true, replace: true }))
  ];
}

for (const [mode, count] of [['single', 0], ['steps', 1], ['single', 2], ['steps', -1]]) {
  test('ordinary Store handoff ' + mode + ' corrections ' + count, async t => {
    const directory = await temporary(t);
    const draft = await openDraft(mode, directory);
    const request = (...args) => draft.request(args);
    try {
      const sources = decisions(mode);
      if (count < 0) sources.at(-1).remove = false;
      await request('authorize', JSON.stringify(sources));
      let step = 'profile';
      for (const source of sources) {
        if (source.policy === 'skip') continue;
        if (source.page === 'details' && step !== source.page) {
          await request('next');
          step = source.page;
        }
        const value = source.key === 'remote' && count === 2 ? false
          : source.key === 'letter' && [1, -1].includes(count) ? 'resume' : source.value ?? source.document;
        await request('set', source.page + '.' + source.key, String(value));
      }
      let { frozen } = await request('freeze');
      for (let i = 0; i <= Math.max(count, 0); i++) {
        await assert.rejects(request('audit', frozen));
        const proof = await request('observe', frozen);
        const report = await request('audit', frozen);
        const after = await request('verify', frozen);
        assert.equal(after.writes, proof.writes);
        assert.equal(after.edits, proof.edits);
        assert.equal(after.mutations, proof.mutations);
        assert.equal(report.batches, i);
        assert.equal(report.documents.length, 2);
        assert.equal(report.skipped[0].status, 'owner-declined');
        assert.doesNotMatch(JSON.stringify(report), /Casey|Fiction City|Art|\.txt|example\.invalid|[a-f0-9]{64}/);
        if (i === count) {
          assert.equal(report.status, 'Ready');
          assert.equal(report.verifiedCount, 8);
          assert.equal(report.corrected.length, count);
          assert.equal((await request('handoff', frozen)).saved, 'awaiting_review');
        } else if (count < 0) {
          assert.equal(report.status, 'Needs Attention');
          await assert.rejects(request('correct', frozen));
          assert.equal((await request('handoff', frozen)).saved, 'needs_info');
        } else {
          if (count === 2 && i === 1) assert.deepEqual(report.correctable, ['all.specialty']);
          const next = await request('correct', frozen);
          await assert.rejects(request('observe', frozen));
          frozen = next.frozen;
        }
      }
    } finally { await draft.close(); }
  });
}

async function context(t) {
  const directory = await temporary(t);
  const binding = { directory, draft: 'opaque-instance', attemptRevision: 4, writer: 'writer', platformFamily: 'lever' };
  const create = () => openReview({ ...binding, initialize: true });
  const resume = () => openReview(binding);
  function capture(observationRevision, value) {
    const pages = [{ id: 'profile', generation: observationRevision, current: true }];
    const current = { ...binding, observationRevision, pages, session: { stored: null, pending: [], checklist: [] } };
    delete current.directory;
    const name = { page: 'profile', key: 'name', role: 'textbox' };
    const observation = { ...current, complete: true, verifier: 'verifier', adapterState: 'accessible',
      finalControlState: 'available', validationErrorControlIds: [], uploadCapability: 'not-required',
      fields: [{ ...name, value, required: true, accessible: true, valid: true, editable: true,
        generation: observationRevision, observationRevision }] };
    return { current, observation, sources: [{ ...name, ...permission, value: 'Correct Name' }] };
  }
  return { create, resume, capture, binding };
}

test('interruption consumes a reservation before edits and persistent changes cannot get a third', async t => {
  const { create, resume, capture, binding } = await context(t);
  let session = await create();
  const first = capture(1, 'Other Name');
  assert.equal(session.audit(first).batches, 0);
  await session.correct({ validate: () => first, async edit() {
    const folder = join(binding.directory, (await readdir(binding.directory))[0]);
    const data = await readFile(join(folder, '1'), 'utf8');
    assert.deepEqual(JSON.parse(data).ids, ['profile.name']);
    assert.doesNotMatch(data, /Correct Name|Other Name|opaque-instance/);
  } });
  await assert.rejects(create());
  await assert.rejects(openReview({ ...binding, attemptRevision: 5 }));
  session = await resume();
  assert.throws(() => session.audit(first));
  const second = capture(2, 'Persistent Error');
  assert.equal(session.audit(second).batches, 1);
  await assert.rejects(session.correct({ validate: () => second, edit() { throw Error('lost response'); } }), /lost response/);
  session = await resume();
  const third = capture(3, 'Different Error');
  const report = session.audit(third);
  assert.equal(report.batches, 2);
  assert.deepEqual(report.blockers, ['correction-limit']);
  let writes = 0;
  await assert.rejects(session.correct({ validate: () => third, edit() { writes++; } }));
  assert.equal(writes, 0);
  await assert.rejects(create());
});

test('concurrent retries reserve once, unchanged controls cannot loop despite generation change', async t => {
  const { create, resume, capture } = await context(t);
  const first = await create();
  const race = await resume();
  const data = capture(1, 'Same');
  let edits = 0;
  const run = session => {
    session.audit(data);
    return session.correct({ validate: () => data, edit() { edits++; } });
  };
  const results = await Promise.allSettled([run(first), run(race)]);
  assert.equal(results.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(edits, 1);
  const resumed = await resume();
  const report = resumed.audit(capture(2, 'Same'));
  assert.deepEqual(report.blockers, ['unchanged-or-repeated']);
  assert.deepEqual(report.correctable, []);
});

test('authority, current target, distinct verifier and live handoff are mandatory', async t => {
  const { create, resume, capture } = await context(t);
  await create();
  for (const change of [
    data => data.sources[0].sensitive = true,
    data => data.sources[0].consent = true,
    data => data.sources[0].authorized = false,
    data => delete data.sources[0].correction,
    data => data.observation.fields[0].editable = false,
    data => data.observation.verifier = data.current.writer,
    data => data.observation.fields[0].accessible = false,
    data => data.observation.fields[0].generation++
  ]) {
    const data = capture(1, 'Other');
    change(data);
    const session = await resume();
    assert.deepEqual(session.audit(data).correctable, []);
    await assert.rejects(session.correct({ validate: () => data, edit: assert.fail }));
  }
  const stale = await resume();
  stale.audit(capture(1, 'Other'));
  await assert.rejects(stale.correct({ validate: () => capture(1, 'Changed'), edit: assert.fail }));
  const ready = await resume();
  const fresh = capture(1, 'Correct Name');
  assert.equal(ready.audit(fresh).status, 'Ready');
  await assert.rejects(ready.handoff({ validate: () => capture(2, 'Different'), send: assert.fail }));
  const final = await resume();
  final.audit(fresh);
  await assert.rejects(final.handoff({ validate: () => fresh, send: () => 'rejected' }));
  await assert.rejects(resume());
});

test('lost latest record never permits a third edit, even with a changed draft', async t => {
  const { create, resume, capture, binding } = await context(t);
  let edits = 0;
  for (const revision of [1, 2]) {
    const review = await (revision === 1 ? create() : resume());
    const evidence = capture(revision, 'Error ' + revision);
    review.audit(evidence);
    await review.correct({ validate: () => evidence, edit: () => { edits++; } });
  }
  const folder = join(binding.directory, (await readdir(binding.directory))[0]);
  await rm(join(folder, '2'));
  await assert.rejects(async () => {
    const review = await resume();
    const evidence = capture(3, 'Changed again');
    review.audit(evidence);
    await review.correct({ validate: () => evidence, edit: () => { edits++; } });
  });
  assert.equal(edits, 2);
});

test('invalid draft or verifier cannot claim verified or corrected fields', async t => {
  const { create, resume, capture } = await context(t);
  const session = await create();
  const before = capture(1, 'Other');
  session.audit(before);
  await session.correct({ validate: () => before, edit() {} });
  for (const change of [o => o.verifier = 'writer', o => o.draft = 'different', o => o.complete = false]) {
    const input = capture(2, 'Correct Name');
    change(input.observation);
    const report = (await resume()).audit(input);
    assert.equal(report.verifiedCount, 0);
    assert.deepEqual(report.corrected, []);
    assert.deepEqual(report.verified, []);
    assert.deepEqual(report.correctable, []);
    assert.equal(report.status, 'Needs Attention');
  }
});

test('truncation and loss of a terminal reservation block stale handoffs', async t => {
  const { create, resume, capture, binding } = await context(t);
  const current = await create();
  const stale = await resume();
  const evidence = capture(1, 'Correct Name');
  current.audit(evidence);
  stale.audit(evidence);
  await current.handoff({ validate: () => evidence, send: status => status });
  const folder = join(binding.directory, (await readdir(binding.directory))[0]);
  await rm(join(folder, '1'));
  let attempts = 0;
  await assert.rejects(stale.handoff({ validate: () => evidence, send() { attempts++; } }));
  assert.equal(attempts, 0);
  await assert.rejects(resume());
});

for (const ready of [false, true]) {
  test('resumed Store keeps unresolved work and clears only verified items, ready=' + ready, async t => {
    const { startStore } = await import('../qa/form-review/store.mjs');
    const { binding, capture } = await context(t);
    const store = await startStore(binding.directory, 'lever', Buffer.from('Fictional resume'), 'Correct Name');
    try {
      const field = { question: 'Synthetic applicant name?', state: 'missing', fieldClass: 'general' };
      const extra = { question: 'Synthetic second question?', state: 'missing' };
      const prior = { status: 'active', handoffChecklist: ready ? ['profile_fact'] : ['profile_fact', 'verification'],
        pendingFields: [field] };
      const sources = await store.screening();
      await store.progress(prior);
      const stored = await store.session();
      assert.equal(stored.pendingFields.length, 1);
      const input = capture(1, 'Correct Name');
      binding.attemptRevision = input.current.attemptRevision = input.observation.attemptRevision = store.attemptRevision;
      const id = 'profile.name';
      input.current.session = {
        stored, pending: [{ id, field }],
        checklist: prior.handoffChecklist.map(action => ({ action, id })),
        screeningSources: { revision: sources.revision, controlIds: [id], sourcesByControl: { [id]: ['github'] } }
      };
      if (!ready) {
        input.sources[0].policy = 'unknown';
        input.current.session.pending.push({ field: extra });
      }
      const controller = await openReview({ ...binding, initialize: true });
      const incomplete = structuredClone(input);
      incomplete.current.session.pending = [];
      assert.throws(() => controller.audit(incomplete));
      const substituted = structuredClone(input);
      substituted.current.session.pending[0].field = extra;
      assert.throws(() => controller.audit(substituted));
      const report = controller.audit(input);
      assert.equal(report.status, ready ? 'Ready' : 'Needs Info');
      assert.equal(report.pendingCount, ready ? 0 : 2);
      assert.doesNotMatch(JSON.stringify(report), /Synthetic|Correct Name|pending_|Fictional portfolio/);
      const result = await controller.handoff({
        validate: async () => {
          await store.check();
          input.current.session.stored = await store.session();
          return input;
        },
        send: store.handoff
      });
      assert.equal(result.saved, ready ? 'awaiting_review' : 'needs_info');
      const saved = await store.session();
      assert.deepEqual(saved.handoffChecklist, ready ? [] : prior.handoffChecklist);
      if (ready) {
        assert.deepEqual(saved.pendingFields, []);
        assert.deepEqual(saved.readiness.screeningSourcesByControl, { [id]: ['github'] });
      } else {
        assert.equal(saved.pendingFields.length, 2);
        assert.equal(saved.pendingFields[0].reference, stored.pendingFields[0].reference);
        assert.doesNotMatch(JSON.stringify(saved), /Synthetic applicant|Synthetic second/);
      }
    } finally { await store.close(); }
  });
}

test('checkpoint truncation blocks even an already opened writer', async t => {
  const { create, resume, capture, binding } = await context(t);
  const controller = await create();
  const input = capture(1, 'Other');
  controller.audit(input);
  const folder = join(binding.directory, (await readdir(binding.directory))[0]);
  await truncate(join(folder, 'checkpoint'), 0);
  let edits = 0;
  await assert.rejects(controller.correct({ validate: () => input, edit() { edits++; } }));
  await assert.rejects(resume());
  assert.equal(edits, 0);
});

test('unmapped checklist items and missing session context cannot reach Ready', async t => {
  const { create, capture } = await context(t);
  const controller = await create();
  const input = capture(1, 'Correct Name');
  const session = input.current.session;
  delete input.current.session;
  assert.throws(() => controller.audit(input));
  input.current.session = session;
  session.stored = { applicationId: 'sample', pendingFields: [], handoffChecklist: ['profile_fact', 'verification'] };
  session.checklist = [{ action: 'profile_fact', id: 'profile.name' }, { action: 'verification' }];
  const report = controller.audit(input);
  assert.equal(report.status, 'Needs Attention');
  assert.deepEqual(report.remainingActions, ['verification']);
  const saved = await controller.handoff({ validate: () => input, send(status, payload) {
    assert.deepEqual(payload.handoffChecklist, ['verification']);
    assert.deepEqual(payload.pendingFields, []);
    assert.equal(payload.readinessInput, undefined);
    return status;
  } });
  assert.equal(saved.saved, 'needs_info');
});

for (const owner of ['verification', 'pending', 'consent_choice', 'unmapped']) {
  test('owner-only ' + owner + ' prevents an otherwise authorized batch and survives handoff', async t => {
    const { create, capture, binding } = await context(t);
    const review = await create();
    const input = capture(1, 'Incorrect');
    const id = 'profile.name';
    const session = input.current.session;
    session.checklist = [{ id, action: 'profile_fact' }];
    if (owner === 'pending') session.pending.push({ field: { question: 'Synthetic question?', state: 'missing' } });
    else if (owner === 'unmapped') session.checklist.push({ action: 'profile_fact' });
    else session.checklist.push({ id, action: owner });
    session.stored = { applicationId: 'sample', pendingFields: [],
      handoffChecklist: session.checklist.map(item => item.action) };
    const report = review.audit(input);
    assert.deepEqual(report.correctable, []);
    assert.equal(report.status, owner === 'pending' ? 'Needs Info' : 'Needs Attention');
    assert.ok(report.blockers.includes('remaining-session-actions'));
    let edits = 0;
    await assert.rejects(review.correct({ validate: () => input, edit() { edits++; } }));
    assert.equal(edits, 0);
    const folder = join(binding.directory, (await readdir(binding.directory))[0]);
    assert.deepEqual((await readdir(folder)).sort(), ['0', 'checkpoint']);
    const result = await review.handoff({ validate: () => input, send(status, payload) {
      assert.equal(status, 'needs_info');
      assert.equal(payload.readinessInput, undefined);
      assert.deepEqual(payload.pendingFields, session.pending.map(item => item.field));
      assert.deepEqual(payload.handoffChecklist, session.stored.handoffChecklist);
      return status;
    } });
    assert.equal(result.batches, 0);
    assert.equal(result.saved, 'needs_info');
  });
}

test('an authorized matching checklist entry clears only after a fresh successful audit', async t => {
  const { create, resume, capture } = await context(t);
  const review = await create();
  const input = capture(1, 'Incorrect');
  const id = 'profile.name';
  input.current.session.checklist = [{ id, action: 'profile_fact' }];
  input.current.session.stored = { applicationId: 'sample', pendingFields: [], handoffChecklist: ['profile_fact'] };
  const report = review.audit(input);
  assert.deepEqual(report.correctable, [id]);
  assert.deepEqual(report.remainingActions, ['profile_fact']);
  const edits = [];
  await review.correct({ validate: () => input, edit: field => edits.push(field) });
  assert.deepEqual(edits, [id]);
  const next = await resume();
  const fresh = capture(2, 'Correct Name');
  fresh.current.session = input.current.session;
  const after = next.audit(fresh);
  assert.equal(after.status, 'Ready');
  assert.deepEqual(after.remainingActions, []);
  assert.deepEqual(after.corrected, [id]);
});

for (const ats of ['lever', 'Greenhouse']) {
  test('filtered pending identities use the exact Store scope and preserve FIFO references on ' + ats, async t => {
    const { startStore } = await import('../qa/form-review/store.mjs');
    const { binding, capture, create } = await context(t);
    const store = await startStore(binding.directory, ats, Buffer.from('Synthetic resume'), 'Correct Name');
    try {
      const field = { question: 'Synthetic name?', state: 'missing' };
      await store.progress({ status: 'active', pendingFields: [field, field] });
      const stored = await store.session();
      assert.equal(stored.ats, ats);
      const [a, b] = stored.pendingFields.map(row => row.reference);
      assert.notEqual(a, b);
      binding.platformFamily = ats.toLowerCase();
      binding.attemptRevision = store.attemptRevision;
      const input = capture(1, 'Correct Name');
      const controller = await create();
      const resolved = { id: 'profile.name', field };
      input.current.session = { stored, pending: [resolved, { field }], checklist: [] };
      assert.throws(() => controller.audit(input), /Unverified session continuity/);
      input.current.session.pending = [resolved, resolved, { field }];
      assert.throws(() => controller.audit(input), /Unverified session continuity/);
      input.current.session.pending = [{ field }, resolved];
      assert.equal(controller.audit(input).pendingCount, 1);
      const result = await controller.handoff({ validate: () => input, send: store.handoff });
      assert.equal(result.saved, 'needs_info');
      const saved = await store.session();
      assert.deepEqual(saved.pendingFields.map(row => row.reference), [a]);
    } finally { await store.close(); }
  });
}

for (const explicit of [false, true]) {
  test('33 discrepancies can be corrected without truncating the handoff checklist, explicit=' + explicit, async t => {
    const { create, resume, capture } = await context(t);
    const review = await create();
    function many(revision, value) {
      const input = capture(revision, value);
      for (let n = 1; n < 33; n++) {
        const key = 'field' + n;
        input.observation.fields.push({ ...input.observation.fields[0], key });
        input.sources.push({ ...input.sources[0], key });
      }
      if (explicit) input.current.session.checklist = input.sources.map(({ key }) =>
        ({ id: 'profile.' + key, action: 'profile_fact' }));
      return input;
    }
    const initial = many(1, 'Different');
    const report = review.audit(initial);
    assert.equal(report.remainingActions.length, 33);
    assert.equal(report.correctable.length, 33);
    await assert.rejects(review.handoff({ validate: () => initial, send: assert.fail }), /checklist/);
    const edits = [];
    await review.correct({ validate: () => initial, edit: id => edits.push(id) });
    assert.deepEqual(edits, report.correctable);
    const second = await resume();
    const next = many(2, 'Correct Name');
    next.observation.fields[0].value = 'Different';
    const remaining = second.audit(next);
    assert.equal(remaining.remainingActions.length, 1);
    assert.equal(remaining.corrected.length, 32);
    await second.handoff({ validate: () => next, send(status, session) {
      assert.equal(status, 'needs_info');
      assert.deepEqual(session.handoffChecklist, [explicit ? 'profile_fact' : 'other_required_field']);
      return status;
    } });
  });
}
