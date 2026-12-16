import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, readFile, readdir } from 'node:fs/promises';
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
    const current = { ...binding, observationRevision, pages };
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
