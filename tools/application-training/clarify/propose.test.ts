import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { digest, directory, read } from './pilot.js';
import { prompt, validate, type Packet } from './propose.js';
import { combined } from './recovery.js';
import { adjudicate } from './review.js';

const ids = { form: 'D01', formRevision: 1, profile: 's01', profileRevision: 2 } as const;
const observations = ['Street', 'City'].map((wording, i) => ({
  id: 'D01-00' + (i + 1), control: 'q' + (i + 1), required: true,
  step: 'apply', wording, help: [], applicability: 'active', condition: null, widget: 'text',
  coverage: 'none', options: [], action: 'ask', reason: 'missing_fact',
}));
const packet: Packet = { ...ids, controls: observations, facts: [] };
const address = { ids: observations.map(o => o.id), route: 'ask', question: 'What are the street and city?' };
const plan = { ...ids, rows: [address] };

test('the prompt contains only the visible packet and fixed instructions', () => {
  const text = prompt(packet);
  assert.ok(text.endsWith(JSON.stringify(packet)));
  assert.doesNotMatch(text, /mail_street|review_evidence|approved topics|D31-|\.qa-private/);
  assert.deepEqual(validate(packet, JSON.stringify(plan)), plan);
});

test('respond once for every occurrence, preserving revisions and exact ID, with no answer payload', () => {
  for (const change of [
    { form: 'D31' }, { profile: 's25' }, { profileRevision: 3 }, { formRevision: 2 },
    { unrelated: true }, { rows: [] }, { rows: [address, address] },
    { rows: [{ ...address, ids: ['q1','q2'] }] }, { rows: [{ ...address, ids: ['D01-001'] }] },
    { rows: [{ ...address, answer: 'guess' }] }, { rows: [{ ...address, question: 'Two? Questions?' }] },
    { rows: [{ ...address, question: 'No terminal mark' }] }, { rows: [{ ...address, question: null }] },
    { rows: [{ ...address, route: 'inspect', question: null }] },
  ]) assert.throws(() => validate(packet, JSON.stringify({ ...plan, ...change })));
  assert.throws(() => validate(packet, '{"form":"D01",' + JSON.stringify(plan).slice(1)));
});

test('non-questions can never dispatch text or group unrelated decisions', () => {
  const rows = observations.map(({ id }) => ({ ids: [id], route: 'applicant', question: null }));
  assert.deepEqual(validate(packet, JSON.stringify({ ...ids, rows })).rows, rows);
  assert.throws(() => validate(packet, JSON.stringify({ ...ids, rows: [rows[0], { ...rows[1], question: 'Why?' }] })));
});

test('the published dispositions reconcile to all 72 gaps, including the separate recovery', () => {
  const csv = readFileSync('docs/goal-contracts/application-training/implementation-contracts/pilot-06-questions.csv', 'utf8');
  const rows = csv.trim().split('\n').slice(1).map(line => line.split(','));
  assert.equal(rows.length, 72);
  assert.equal(new Set(rows.map(row => row[0])).size, 72);
  const count = (r: string[][]) => [
    r.length, r.filter(row => row[5] === '1').length,
    new Set(r.map(row => row[4]).filter(Boolean)).size,
    new Set(r.filter(row => Number(row[7]) > 0).map(row => row[4])).size,
    r.filter(row => Number(row[7]) > 0).length,
    r.reduce((n,row) => n + Number(row[7]), 0),
  ];
  assert.deepEqual(count(rows.filter(r => r[2] === 'first')), [60,31,25,14,17,24]);
  assert.deepEqual(count(rows.filter(r => r[2] === 'recovery')), [12,6,5,2,2,3]);
  assert.deepEqual(count(rows.filter(r => r[1] === 'required')), [39,23,16,12,15,23]);
  assert.deepEqual(count(rows.filter(r => r[1] === 'optional')), [33,14,14,4,4,4]);
});

// This never opens the simulator, connects to a model or issues an authorization.
test('the original host can audit the lock, changed wording and value-free receipt', {
  skip: !existsSync(directory + '/receipt.json') && 'Original host only',
}, () => {
  const first = read('supplemented');
  const rows = combined(first.pin);
  assert.deepEqual(rows.filter(r => r.recovered).map(r => r.packet.form), ['D03']);
  assert.equal(digest(rows), first.predictions);
  const result = adjudicate(rows);
  assert.equal(result.csv, readFileSync('docs/goal-contracts/application-training/implementation-contracts/pilot-06-questions.csv', 'utf8'));
  assert.equal(digest(result), read('review').review);
  const receipt = read('receipt');
  assert.equal(digest(read('review')), receipt.approval);
  assert.equal(receipt.approval, read('dispatch').approval);
  assert.equal(receipt.primary.all.controls, 17);
  assert.equal(receipt.supplement.all.controls, 2);
  assert.equal(receipt.primary.required.fullySupported, 5);
  assert.equal(receipt.primary.optional.fullySupported, 2);
  assert.equal(receipt.supplement.required.fullySupported, 1);
  assert.equal(receipt.supplement.optional.fullySupported, 0);
  assert.equal(receipt.primary.role.fullySupported + receipt.supplement.role.fullySupported, 0);
  rows[0]!.plan.rows[0]!.question = 'Something else?';
  assert.throws(() => adjudicate(rows));
});
