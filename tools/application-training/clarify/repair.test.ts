import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Packet, prompt } from './propose.js';
import { type Attempt, generate } from './repair.js';
import { addition, instructions } from './trial.js';

const ids = { form: 'D01', formRevision: 1, profile: 'test', profileRevision: 1 } as const;
const packet: Packet = { ...ids, facts: [], controls: ['First', 'Second'].map((wording, i) => ({
  id: 'c' + i, wording, control: 'input' + i, required: false, step: 'Apply', help: [],
  applicability: 'active', condition: null, widget: 'text', coverage: 'none', options: [],
  action: 'skip', reason: 'optional_gap',
})) };
const link = { ids: ['c0'], route: 'ask', question: 'Which URL would you like to provide?' };
const last = { ids: ['c1'], route: 'applicant', question: null };
const body = (...rows: unknown[]) => JSON.stringify({ ...ids, rows });
const good = body(link, last);
const bad = body(link, { ...last, question: 'private test marker' });

function run(...answers: (string | Error)[]) {
  const calls: string[] = [];
  const journal: Record<string, Attempt> = {};
  const input = prompt(packet);
  generate(packet, input, text => {
    if (calls.length) assert.equal(journal.first?.status, 'invalid');
    const answer = answers[calls.length];
    calls.push(text);
    if (answer instanceof Error) throw answer;
    assert.ok(answer);
    return answer;
  }, (stage, row) => {
    assert.ok(!journal[stage]);
    journal[stage] = row;
  });
  return { calls, journal };
}

test('original is byte-identical and the single URL instruction leaves the packet intact', () => {
  const before = prompt(packet);
  assert.equal(instructions(packet, 'original'), before);
  const after = instructions(packet, 'url');
  assert.equal(after.split(addition).length, 2);
  assert.equal(after.replace(addition + '\n', ''), before);
  assert.ok(after.endsWith(JSON.stringify(packet)));
});

test('valid proposals and transport failures never trigger a second model call', () => {
  for (const value of [good, new Error('offline')]) {
    const { calls, journal } = run(value);
    assert.deepEqual(calls, [prompt(packet)]);
    assert.equal(journal.first?.status, value === good ? 'valid' : 'transport_failed');
    assert.equal(journal.repair, undefined);
  }
});

test('record the failed rule before one exact repair and discard the invalid response', () => {
  const { calls, journal } = run(bad, good);
  assert.equal(calls.length, 2);
  assert.ok(calls[1]!.startsWith(prompt(packet)));
  assert.match(calls[1]!, /nonask_null/);
  assert.match(calls[1]!, /\/rows\/1\/question/);
  assert.match(calls[1]!, /private test marker/);
  assert.doesNotMatch(JSON.stringify(journal), /private test marker/);
  assert.equal(journal.first?.status, 'invalid');
  assert.equal(journal.repair?.status, 'valid');
  assert.deepEqual(journal.repair.preserved, { compared: 1, unchanged: 1 });
});

test('changes to previously valid rows and unparseable drafts are distinguished', () => {
  const changed = run(bad, body({ ...link, question: 'What URL?' }, last)).journal.repair;
  assert.equal(changed?.status, 'valid');
  assert.deepEqual(changed.preserved, { compared: 1, unchanged: 0 });
  const syntax = run('{', good).journal.repair;
  assert.equal(syntax?.status, 'valid');
  assert.equal(syntax.preserved, null);
});

test('a repair failure stays failed with no third attempt, side effects or leaked text', () => {
  for (const answer of [bad, new Error('secret')]) {
    const { calls, journal } = run(bad, answer, good);
    assert.equal(calls.length, 2);
    assert.deepEqual(Object.keys(journal), ['first', 'repair']);
    assert.equal(journal.repair?.status, answer === bad ? 'invalid' : 'transport_failed');
    assert.doesNotMatch(JSON.stringify(journal), /private test marker|secret/);
  }
});
