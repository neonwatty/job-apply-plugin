import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proposePlan, validatePlan } from './plan.js';
import type { Packet } from './propose.js';
import { proposeWithSplit, splitGroup } from './split.js';

const pins = { form: 'D01', formRevision: 3, profile: 'test', profileRevision: 4 } as const;
const packet: Packet = {
  ...pins, facts: [],
  controls: ['Street', 'City', 'Date', 'Phone', 'Email', 'Portfolio'].map((wording, i) => ({
    id: 'c' + i, control: 'input' + i, wording, required: true, step: 'one', help: [],
    applicability: 'active', condition: null, widget: 'text', coverage: 'none',
    options: [], action: 'ask', reason: 'missing_fact',
  })),
};
const address = { ids: ['c1', 'c0'], route: 'ask', question: '  Which city and street?' };
const group = { ids: ['c4', 'c2', 'c3'], route: 'inspect', question: null };
const link = { ids: ['c5'], route: 'ask', question: 'Portfolio URL?  ' };
const body = (...rows: unknown[]) => JSON.stringify({ ...pins, rows });
const grouped = body(address, group, link);

test('valid grouped asks, including warnings, pass through without a repair', () => {
  const raw = body(address, { ...group, route: 'ask', question: 'Email, date and phone?' }, link);
  const first = validatePlan(packet, raw);
  assert.equal(first.status, 'review');
  assert.deepEqual(splitGroup(packet, raw), first);
  let calls = 0;
  assert.deepEqual(proposeWithSplit(packet, () => {
    calls++;
    return raw;
  }), { first });
  assert.equal(calls, 1);
});

test('split in place in supplied order, retaining wording and recalculating warning paths', () => {
  for (const route of ['inspect', 'defer', 'applicant']) {
    for (const count of [2, 3]) {
      const ids = group.ids.slice(0, count);
      const singles = group.ids.map(id => ({ ids: [id], route, question: null }));
      const raw = body(address, { ids, route, question: null }, ...singles.slice(count), link);
      assert.deepEqual(splitGroup(packet, raw), {
        status: 'review', plan: { ...pins, rows: [address, ...singles, link] },
        warnings: [{ rule: 'misplaced_mark', path: '/rows/4/question' }],
      });
    }
  }
});

test('any additional defect retains the original failure, even beyond the grouped row', () => {
  for (const raw of [
    grouped.replace('"form":', '"form":"extra","form":'),
    grouped.replace('"profileRevision":4', '"profileRevision":5'),
    body(address, { ...group, route: 'unknown' }, link),
    body(address, { ...group, question: 'Preserve me?' }, link),
    body(address, { ...group, ids: ['c4', 'c2', 'c2'] }, link),
    body(address, { ...group, ids: ['c4', 'c2', 'unknown'] }, link),
    body(address, { ...group, extra: true }, link),
    body(address, group),
    body(address, group, { ...link, ids: ['c3', 'c5'] }),
    body(address, group, { ...link, question: ' ' }),
    body(address, group, { ...link, extra: true }),
    body(address, group, null),
    body(group, { ...address, route: 'defer', question: null }, link),
  ]) {
    const baseline = validatePlan(packet, raw);
    assert.equal(baseline.status, 'invalid');
    assert.deepEqual(splitGroup(packet, raw), baseline);
  }
});

function run(propose: typeof proposePlan, initial: string, reply?: string) {
  const calls: string[] = [];
  const result = propose(packet, request => {
    calls.push(request);
    if (calls.length === 1) return initial;
    if (reply === undefined) throw new Error('transport');
    return reply;
  });
  return { calls, result };
}

test('split before requesting repair and on the one permitted repair reply', () => {
  const review = splitGroup(packet, grouped);
  assert.equal(review.status, 'review');
  const direct = run(proposeWithSplit, grouped);
  assert.deepEqual(direct.result, { first: review });
  const broken = body(address, group);
  const original = run(proposePlan, broken, grouped);
  assert.deepEqual(direct.calls, original.calls.slice(0, 1));
  const repaired = run(proposeWithSplit, broken, grouped);
  assert.equal(repaired.calls.length, 2);
  assert.deepEqual(repaired.calls, original.calls);
  assert.deepEqual(repaired.result, { first: validatePlan(packet, broken), repair: review });
  assert.deepEqual(run(proposeWithSplit, broken, broken), run(proposePlan, broken, broken));
});

test('inventory, request size and transport failures preserve the original call limits', () => {
  for (const controls of [[], [packet.controls[0]!, packet.controls[0]!]]) {
    const bad = { ...packet, controls };
    const fail = () => assert.fail('invalid inventory must prevent all calls');
    assert.deepEqual(proposeWithSplit(bad, fail), proposePlan(bad, fail));
  }
  for (const raw of ['[]', 'x'.repeat(96_000)]) {
    assert.deepEqual(run(proposeWithSplit, raw), run(proposePlan, raw));
  }
});
