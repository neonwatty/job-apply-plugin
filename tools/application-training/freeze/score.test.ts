import assert from 'node:assert/strict';
import { test } from 'node:test';
import score, { type Fact, type Policy } from './score.js';

const rule: Policy = {
  id: 'example', candidate: 'fiction', layer: 'core', stratum: 'required', owner: false, empty: false,
  route: 'ask', baseline: 'defer', format: 'literal', topics: ['example'],
  need: 'Explicit statement', transform: 'Preserve value', limits: 'One use',
};
const fact: Fact = {
  id: 'new', area: 8, source: 'toy', topic: 'example', value: 'marker', reply: 'marker',
  use: 'current', retain: false, state: 'known', effective: '2026-12-15', supersedes: null,
  scope: { candidate: 'fiction', purpose: 'application', expires: '2026-12-29',
    recipients: 'current', revocable: true, audience: 'requesting employer only' },
};
function apply(change: Partial<Policy>, ...facts: Fact[]) {
  return score({ policy: [{ ...rule, ...change }], records: { fiction: facts } })[0]!;
}

test('potential support requires current evidence and never upgrades an excluded control', () => {
  for (const change of [{ owner: true }, { empty: true }, { route: 'inspect' }, { route: 'owner' },
    { route: 'defer' }, { route: 'ambiguous' }, { baseline: 'answer' }]) {
    assert.deepEqual(apply(change, fact).updates, []);
  }
  for (const f of [{ ...fact, state: 'declined' as const }, { ...fact, use: 'none' as const },
    { ...fact, effective: '2027-01-01' }, ...[{ candidate: 'other' }, { purpose: 'other' },
      { audience: 'other' }, { expires: '2026-12-28' }].map(s => ({ ...fact, scope: { ...fact.scope, ...s } }))]) {
    assert.equal(apply({}, f).reason, 'unavailable');
  }
  const correction = { ...fact, id: 'other', value: 'revised', supersedes: 'new' };
  assert.deepEqual(apply({}, fact, correction).updates, [{ id: 'other', kind: 'temporary' }]);
  assert.equal(apply({}, fact, { ...correction, use: 'none' }).reason, 'unavailable');
});

test('a missing conversion blocks a complete case without hiding it as absent knowledge', () => {
  const check = { format: 'needs-evidence', topics: ['example', 'second'] };
  assert.equal(apply(check, fact).reason, 'unavailable');
  assert.throws(() => apply(check, fact, { ...fact, id: 'two', topic: 'second' }));
});

test('broader eligibility uses the visible premise and only credits the new employer limit', () => {
  const negative = { ...fact, state: 'negative' as const, value: false };
  for (const format of ['any-now','any-future']) {
    assert.equal(apply({ format, visibleSponsor: false }, negative).value, 'No');
    assert.equal(apply({ format, visibleSponsor: true }, negative).value, null);
    assert.equal(apply({ format }, negative).value, null);
    assert.equal(apply({ format, visibleSponsor: false }).value, null);
  }
});

test('compensation keeps basis and separate citations for both amounts', () => {
  const comp = { format: 'compensation', topics: ['example', 'total'] };
  const base = { ...fact, unit: 'annual-usd-base', value: 10 };
  const total = { ...base, id: 'two', topic: 'total', value: 12, unit: 'annual-usd-total-including-commissions' };
  assert.equal(apply(comp, base).value, null);
  assert.equal(apply(comp, base, { ...total, unit: base.unit }).value, null);
  assert.equal(apply({ ...comp, format: 'range' }, base, total).value, null);
  assert.deepEqual(apply(comp, base, total).evidence, ['new', 'two']);
});
