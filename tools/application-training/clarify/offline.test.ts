import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rehearse, validateApproved, type Approved } from './offline.js';

type Inventory = Parameters<typeof validateApproved>[1];
const row: Approved = { id: 'D03-002', profile: 's02', formRevision: 4, profileRevision: 9,
  question: 'What is your target annual base pay in USD?', topics: ['base_target'] };
const next: Approved = { ...row, question: 'What is your target annual total pay including commissions in USD?',
  topics: ['total_target'] };

function mockInventory(): Inventory {
  return {
    packets: { D03: {
      as_of: '2026-12-29',
      candidate: { profile_id: 's02', revision: 9 },
      form: { form_id: 'D03', revision: 4, controls: [
        { id: 'another', observation: { wording: 'Some other field' } },
        { id: 'salary', observation: { wording: 'Pay targets' }, request: { scope: { employer: 'Example Co' } } },
      ] },
    } },
    keys: [{ id: row.id, label: 'Pay targets' }],
    policy: [{ id: row.id, candidate: row.profile, owner: false, empty: false, baseline: 'defer',
      route: 'ask', stratum: 'required', layer: 'application', need: 'both targets', limits: 'annual USD',
      transform: 'copy', format: 'compensation', topics: ['base_target', 'total_target'] }],
  };
}

test('a partial question keeps its exact words and never acquires the other topic', () => {
  const [task] = validateApproved([row], mockInventory());
  assert.deepEqual(task?.scope, { candidate: 's02', profileRevision: 9, form: 'D03', formRevision: 4,
    recipient: 'Example Co', control: 'salary', purpose: 'application' });
  assert.deepEqual(task?.questions, [row]);
  assert.deepEqual(task?.questions[0]?.topics, ['base_target']);
});

test('distinct approved subquestions count against one control', () => {
  const tasks = validateApproved([row, next], mockInventory());
  assert.equal(tasks.length, 1);
  assert.deepEqual(tasks[0]?.questions, [row, next]);
  const together = { ...row, question: 'Which annual USD base and total amounts do you target?',
    topics: ['base_target', 'total_target'] };
  assert.deepEqual(validateApproved([together], mockInventory())[0]?.questions, [together]);
});

test('duplicates, empty or additional topics, malformed rows and wrong revisions block the whole batch', () => {
  const inventory = mockInventory();
  assert.throws(() => validateApproved([], inventory));
  for (const change of [
    { id: 'D03-001' }, { id: 'D01-002' }, { id: 'D03-02' }, { question: ' ' }, { question: 'line\nbreak' },
    { profile: 's01' }, { profileRevision: 8 }, { formRevision: 3 }, { topics: [] },
    { topics: ['total_target', 'total_target'] }, { topics: ['total_target', 'salary_history'] },
    { topics: ['base_target'] }, { question: row.question },
  ]) assert.throws(() => validateApproved([row, { ...next, ...change }], inventory));
});

test('owner, answered, absent, conditional and inspection controls are ineligible', () => {
  for (const change of [
    { owner: true }, { empty: true }, { route: 'owner' }, { route: 'inspect' }, { route: 'ambiguous' },
    { stratum: 'conditional' }, { baseline: 'answer' }, { baseline: 'inspect' }, { candidate: 's01' },
  ]) {
    const inventory = mockInventory();
    Object.assign(inventory.policy[0]!, change);
    assert.throws(() => validateApproved([row], inventory));
  }
});

test('control occurrence and packet identity must agree with the frozen rule', () => {
  for (const mutate of [
    (i: Inventory) => { i.keys[0]!.label = 'Different'; },
    (i: Inventory) => { i.packets.D03!.form.controls.reverse(); },
    (i: Inventory) => { i.packets.D03!.form.controls[0]!.id = 'salary'; },
    (i: Inventory) => { i.packets.D03!.as_of = '2026-12-30'; },
    (i: Inventory) => { i.packets.D03!.candidate.profile_id = 's01'; },
    (i: Inventory) => { i.packets.D03!.form.form_id = 'D04'; },
    (i: Inventory) => { i.policy.push(i.policy[0]!); },
  ]) {
    const inventory = mockInventory();
    mutate(inventory);
    assert.throws(() => validateApproved([row], inventory));
  }
});

test('disposable scoped lookup and independent scoring in the real sandbox',
  { skip: process.platform !== 'darwin' }, () => {
    assert.equal(rehearse(), undefined);
  });
