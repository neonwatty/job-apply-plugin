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
