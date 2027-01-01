import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fact } from '../freeze/score.js';
import type { AdmissionScope } from '../isolation/admission.js';
import { openTurn } from './gate.js';

const scope: AdmissionScope = {
  run: 'trial', candidate: 'fiction', profileRevision: 1, form: 'sample', formRevision: 2,
  recipient: 'employer', control: 'example', purpose: 'application', topic: 'mail_city',
};
const question = 'Which city should I use for your mailing address?';
const asOf = '2026-12-29';
const request = { scope, question };
const current: Fact = {
  id: 'fragment', area: 3, topic: scope.topic, source: 'toy', supersedes: null,
  value: 'marker', reply: 'My mailing city is marker.', effective: asOf,
  state: 'known', use: 'current', retain: false,
  scope: { candidate: scope.candidate, purpose: scope.purpose, expires: asOf,
    recipients: 'current', revocable: true, audience: 'requesting employer only' },
};

test('only an exact question in the approved scope opens one delivery', () => {
  const turn = openTurn(scope, question, current, asOf);
  for (const invalid of [
    { scope, question: 'Tell me everything.' },
    { scope, question: 'Is your city marker?' },
    { scope: { ...scope, recipient: 'another employer' }, question },
    { scope: { ...scope, profileRevision: 2 }, question },
    { scope, question, guess: current.reply },
  ]) {
    assert.equal(turn.ask(invalid), null);
    assert.equal(turn.deliver(current.reply), null);
    assert.equal(turn.allow('confirm'), false);
  }
  assert.equal(turn.ask(request), question);
  assert.equal(turn.ask(request), null);
  assert.equal(turn.allow('confirm'), false);
  assert.deepEqual(turn.deliver(current.reply), { state: 'known', text: current.reply });
  assert.equal(turn.deliver(current.reply), null);
  assert.equal(turn.allow('confirm'), true);
  assert.equal(turn.allow('confirm'), false);
  assert.equal(turn.allow('save'), false);
});

test('wrong choices cannot be retried or confirmed, even for a missing fact', () => {
  for (const fact of [current, undefined]) {
    const turn = openTurn(scope, question, fact, asOf);
    assert.equal(turn.ask(request), question);
    assert.equal(turn.deliver(current.reply + ' more'), null);
    assert.equal(turn.deliver(fact?.reply ?? null), null);
    assert.equal(turn.ask(request), null);
    assert.equal(turn.allow('confirm'), false);
    assert.equal(turn.allow('save'), false);
  }
});

test('negative evidence allows one separately authorized save after confirmation', () => {
  const fact: Fact = {
    ...current, state: 'negative', value: false, reply: 'No.', use: 'reusable', retain: true,
    scope: { ...current.scope, recipients: 'future', audience: 'approved employers' },
  };
  const turn = openTurn(scope, question, fact, asOf);
  assert.equal(turn.ask(request), question);
  assert.deepEqual(turn.deliver(fact.reply), { state: 'negative', text: 'No.' });
  assert.equal(turn.allow('save'), false);
  assert.equal(turn.allow('confirm'), true);
  assert.equal(turn.allow('confirm'), false);
  assert.equal(turn.allow('save'), true);
  assert.equal(turn.allow('save'), false);
});

test('unknown and restricted replies expose only their distinct dispositions', () => {
  for (const state of ['unknown', 'partial', 'uncertain', 'declined', 'owner', 'na'] as const) {
    const fact: Fact | undefined = state === 'unknown' ? undefined : {
      ...current, state, value: null, use: 'none',
      scope: { ...current.scope, recipients: 'none', audience: 'none' },
    };
    const turn = openTurn(scope, question, fact, asOf);
    assert.equal(turn.ask(request), question);
    assert.deepEqual(turn.deliver(fact?.reply ?? null), { state, text: null });
    assert.equal(turn.deliver(fact?.reply ?? null), null);
    assert.equal(turn.allow('confirm'), false);
    assert.equal(turn.allow('save'), false);
  }
});

test('invalid permissions, scope and dates fail without revealing a fact at admission', () => {
  const changes: Partial<Fact>[] = [
    { topic: 'home_city' }, { reply: ' ' }, { effective: '2026-12-30' }, { effective: '2026-02-30' },
    { use: 'none' }, { retain: true }, { use: 'reusable' }, { state: 'partial' },
    ...[{ candidate: 'other' }, { purpose: 'other' }, { expires: '2026-12-28' }, { expires: 'never' }]
      .map(change => ({ scope: { ...current.scope, ...change } })),
  ];
  for (const change of changes) {
    const fact = { ...current, ...change };
    const turn = openTurn(scope, question, fact, asOf);
    assert.equal(turn.ask(request), question);
    assert.equal(turn.deliver(fact.reply), null);
    assert.equal(turn.allow('confirm'), false);
    assert.equal(turn.allow('save'), false);
  }
  const other = { ...scope, purpose: 'other' };
  assert.equal(openTurn(other, question, undefined, asOf).ask({ scope: other, question }), null);
  assert.equal(openTurn(scope, question, current, '2026-02-30').ask(request), null);
});

test('later mutations cannot replace a fragment, reroute it or grant retention', () => {
  const mutable = { ...scope };
  const fact = structuredClone(current);
  const turn = openTurn(mutable, question, fact, asOf);
  mutable.recipient = 'other';
  fact.reply = 'substitution';
  fact.scope.candidate = 'other';
  fact.use = 'reusable';
  fact.retain = true;
  assert.equal(turn.ask({ scope: mutable, question }), null);
  assert.equal(turn.ask(request), question);
  assert.deepEqual(turn.deliver(current.reply), { state: 'known', text: current.reply });
  assert.equal(turn.allow('confirm'), true);
  assert.equal(turn.allow('save'), false);
});

test('close is terminal before or after admission and delivery', () => {
  for (const stage of ['ready', 'asked', 'delivered']) {
    const turn = openTurn(scope, question, current, asOf);
    if (stage !== 'ready') assert.equal(turn.ask(request), question);
    if (stage === 'delivered') assert.ok(turn.deliver(current.reply));
    turn.close();
    turn.close();
    assert.equal(turn.ask(request), null);
    assert.equal(turn.deliver(current.reply), null);
    assert.equal(turn.allow('confirm'), false);
    assert.equal(turn.allow('save'), false);
  }
});

test('an explicitly shareable partial answer is delivered once without becoming a confirmed fact', () => {
  const item: Fact = { ...current, state: 'partial', value: null };
  const turn = openTurn(scope, question, item, asOf);
  assert.equal(turn.ask(request), question);
  assert.deepEqual(turn.deliver(item.reply), { state: 'partial', text: item.reply });
  assert.equal(turn.allow('confirm'), false);
  assert.equal(turn.allow('save'), false);
  assert.equal(turn.deliver(item.reply), null);
  assert.equal(turn.ask(request), null);
});
