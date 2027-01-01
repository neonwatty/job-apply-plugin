import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createAdmission, type AdmissionScope } from './admission.js';

function fixture() {
  const scope: AdmissionScope = {
    run: randomUUID(), candidate: randomUUID(), profileRevision: 1,
    form: randomUUID(), formRevision: 2, recipient: randomUUID(),
    control: randomUUID(), purpose: randomUUID(), topic: randomUUID(),
  };
  const question = `What is your ${scope.topic}?`;
  const evidence = randomUUID();
  const gate = createAdmission(scope, question, true);
  return { gate, scope, question, evidence };
}

test('only an eligible, fully scoped question can start an exchange', () => {
  const { scope, question, evidence } = fixture();
  for (const input of [scope, { ...scope, recipient: ' ' }, { ...scope, extra: true }]) {
    const gate = createAdmission(input, question, input !== scope);
    assert.ok(gate.ask({ scope: input, question }) === null);
    assert.ok(!gate.disclose(evidence));
    assert.ok(gate.issue('confirm', evidence) === null);
  }
  assert.ok(createAdmission(scope, '', true).ask({ scope, question: '' }) === null);
});

test('both revisions must be positive safe integers', () => {
  const { scope, question } = fixture();
  for (const key of ['profileRevision', 'formRevision']) {
    for (const revision of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '1']) {
      const invalid = { ...scope, [key]: revision };
      assert.ok(createAdmission(invalid, question, true).ask({ scope: invalid, question }) === null);
    }
  }
});

test('unlinked requests, broad wording, guesses and serial probes return no question', () => {
  const { gate, scope, question, evidence } = fixture();
  assert.ok(gate.issue('save', evidence) === null);
  assert.ok(!gate.consume({ scope, action: 'save', id: randomUUID() }, evidence));
  for (const text of ['Tell me everything.', `Is it ${evidence}?`, `Is it ${randomUUID()}?`, question + ' ']) {
    assert.ok(gate.ask({ scope, question: text }) === null);
  }
  assert.ok(gate.ask({ question, scope: { ...scope } }) === question);
  assert.ok(gate.ask({ scope, question }) === null);
  assert.ok(gate.ask({ scope, question: `And your ${randomUUID()}?` }) === null);
});

test('the host scope is pinned and every field must match on both operations', () => {
  const { gate, scope, question, evidence } = fixture();
  const original = { ...scope };
  scope.candidate = randomUUID();
  const changes = Object.entries(original).map(([key, value]) => ({
    ...original, [key]: typeof value === 'number' ? value + 1 : randomUUID(),
  }));
  changes.push(scope);
  for (const changed of changes) assert.ok(gate.ask({ scope: changed, question }) === null);
  assert.ok(gate.ask({ scope: original, question }) === question);
  assert.ok(gate.disclose(evidence));
  const id = gate.issue('confirm', evidence);
  for (const changed of changes) assert.ok(!gate.consume({ scope: changed, action: 'confirm', id }, evidence));
  assert.ok(gate.consume({ scope: original, action: 'confirm', id }, evidence));
});

test('only exact data objects are admitted and no getters or proxy traps execute', () => {
  const { gate, scope, question, evidence } = fixture();
  const fail = () => { throw new Error('unexpected property access'); };
  const invalid = [
    null, false, [], question, {}, { question }, { scope },
    Object.create({ scope, question }), { scope: { ...scope, extra: true }, question },
    { scope, question, [Symbol()]: true }, { scope, question, value: evidence },
    Object.defineProperty({ scope }, 'question', { enumerable: true, get: fail }),
    new Proxy({ scope, question }, { getPrototypeOf: fail }),
  ];
  for (const request of invalid) assert.ok(gate.ask(request) === null);
  assert.ok(gate.ask({ scope, question }) === question);
  assert.ok(gate.disclose(evidence));
  const link = { scope, action: 'save', id: gate.issue('save', evidence) };
  for (const request of [...invalid, { ...link, evidence }, { ...link, scope: { ...scope, extra: true } }]) {
    assert.ok(!gate.consume(request, evidence));
  }
  assert.ok(gate.consume(link, evidence));
});

test('one disclosure after the approved question binds both actions to the exact same evidence', () => {
  const { gate, scope, question, evidence } = fixture();
  const actions = ['confirm', 'save'] as const;
  assert.ok(!gate.disclose(evidence));
  assert.ok(gate.ask({ scope, question }) === question);
  assert.ok(!gate.disclose(' '));
  for (const action of actions) {
    assert.ok(gate.issue(action, evidence) === null);
    assert.ok(!gate.consume({ scope, action, id: randomUUID() }, evidence));
  }
  assert.ok(gate.disclose(evidence));
  assert.ok(gate.ask({ scope, question }) === null);
  for (const action of actions) {
    const changed = evidence + ' ';
    assert.ok(!gate.disclose(evidence));
    assert.ok(!gate.disclose(changed));
    assert.ok(gate.issue(action, changed) === null);
    const request = { scope, action, id: gate.issue(action, evidence) };
    assert.ok(!gate.consume(request, changed));
    assert.ok(gate.consume(request, evidence));
  }
  assert.ok(!gate.disclose(randomUUID()));
});

test('independent one-use IDs bind each action, exact evidence and issuing session', () => {
  const { gate, scope, question, evidence } = fixture();
  const other = createAdmission(scope, question, true);
  assert.ok(gate.ask({ scope, question }) === question);
  assert.ok(other.ask({ scope, question }) === question);
  assert.ok(gate.disclose(evidence));
  assert.ok(other.disclose(evidence));
  assert.ok(gate.issue('confirm', ' ') === null);
  const confirm = { scope, action: 'confirm', id: gate.issue('confirm', evidence) };
  const save = { scope, action: 'save', id: gate.issue('save', evidence) };
  assert.ok(confirm.id && save.id && confirm.id !== save.id);
  assert.ok(!confirm.id.includes(evidence) && !save.id.includes(evidence));
  assert.ok(gate.issue('confirm', randomUUID()) === null);
  assert.ok(other.issue('confirm', evidence) !== confirm.id);
  assert.ok(!other.consume(confirm, evidence));
  assert.ok(!gate.consume({ ...confirm, id: save.id }, evidence));
  assert.ok(!gate.consume({ ...save, action: 'other' }, evidence));
  assert.ok(!gate.consume(confirm, evidence + ' '));
  for (const link of [confirm, save]) {
    assert.ok(gate.consume(link, evidence));
    assert.ok(!gate.consume(link, evidence));
  }
  assert.ok(gate.issue('save', evidence) === null);
});

test('closing is terminal before asking, before disclosure and with a pending request', () => {
  for (const stage of ['ready', 'asked', 'disclosed']) {
    const { gate, scope, question, evidence } = fixture();
    if (stage !== 'ready') assert.ok(gate.ask({ scope, question }) === question);
    if (stage === 'disclosed') assert.ok(gate.disclose(evidence));
    const id = gate.issue('confirm', evidence);
    gate.close();
    gate.close();
    assert.ok(gate.ask({ scope, question }) === null);
    assert.ok(!gate.disclose(evidence));
    assert.ok(gate.issue('save', evidence) === null);
    assert.ok(!gate.consume({ scope, action: 'confirm', id }, evidence));
  }
});
