import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fact } from './contracts.js';
import { projectNames, type Mode, type NameGrant } from './name-diagnostic.js';

const profile = 'example';
const form = { form_id: 'primary', revision: 2 };
const secondary = { form_id: 'secondary', revision: 1 };
const date = '2024-03-01';
const start = '2024-02-10';
const endExclusive = '2024-03-11';
const scope = { purpose: 'name', employer: 'Any employer', horizon: '30 days from ' + start };

function example(field = 'given') {
  const id = 'reply-' + field;
  const sources = [{ source: 'interview', revision: 3, locator: field }];
  const fact: Fact = {
    id, field, state: 'proposed', record: 'ordinary', value: 'River', scope: { ...scope },
    as_of: '2024-02-11', sources,
  };
  const grant: NameGrant = {
    profile_id: profile, id, field, sources: structuredClone(sources), ...scope,
    start, endExclusive, value: 'River', profile_revision: 3, forms: [form, secondary], allowed: true,
  };
  return { fact, grant };
}

test('only the selected qualifier changes on both ordinary name fields, preserving the inputs', () => {
  const first = example();
  const last = example('family');
  const unrelated = example('email');
  const facts = [first.fact, unrelated.fact, last.fact];
  const grants = [last.grant, first.grant, unrelated.grant];
  const before = structuredClone({ facts, grants });
  assert.equal(projectNames(facts, 'raw', grants, profile, 3, form, date), facts);
  const expected: [Mode, Fact['scope']][] = [
    ['employer', { purpose: 'name', horizon: scope.horizon }],
    ['horizon', { purpose: 'name', employer: scope.employer }],
    ['both', { purpose: 'name' }],
  ];
  for (const [mode, projected] of expected) {
    assert.deepEqual(projectNames(facts, mode, grants, profile, 3, secondary, date), [
      { ...first.fact, scope: projected }, unrelated.fact, { ...last.fact, scope: projected },
    ]);
    assert.deepEqual({ facts, grants }, before);
  }
});

function unchanged(fact: Fact, grants: NameGrant[], replayDate = date) {
  const before = structuredClone(fact);
  for (const mode of ['employer', 'horizon', 'both'] as const) {
    assert.deepEqual(projectNames([fact], mode, grants, profile, 3, form, replayDate), [before]);
  }
}

test('requires a single independent approval for this profile, reply, evidence and form', () => {
  const { fact, grant } = example();
  unchanged(fact, []);
  unchanged(fact, [grant, structuredClone(grant)]);
  unchanged(fact, [grant, { ...grant, allowed: false }]);
  const source = grant.sources[0]!;
  for (const change of [
    { allowed: false }, { id: 'other' }, { field: 'family' }, { profile_id: 'other' },
    { forms: [secondary] }, { employer: 'Company' }, { purpose: 'legal name' },
    { horizon: 'indefinite' }, { conditions: 'conditional' },
    { sources: [{ ...source, revision: 4 }] }, { sources: [{ ...source, locator: 'other' }] },
    { sources: [{ ...source, source: 'another' }] }, { sources: [...grant.sources, source] },
  ]) unchanged(fact, [{ ...grant, ...change }]);
  unchanged({ ...fact, value: 'Changed' }, [grant]);
  unchanged(fact, [{ ...grant, forms: [{ ...form, revision: 1 }] }]);
  unchanged(fact, [{ ...grant, profile_revision: 4 }]);
  unchanged({ ...fact, sources: [] }, [{ ...grant, sources: [] }]);
});

test('excludes other fields, records, states and any extra or altered scope', () => {
  for (const field of ['legal_given', 'preferred_family', 'full', 'phone']) {
    const { fact, grant } = example(field);
    unchanged(fact, [grant]);
  }
  const { fact, grant } = example();
  unchanged({ ...fact, state: 'confirmed' }, [grant]);
  unchanged({ ...fact, record: 'legal' }, [grant]);
  unchanged({ ...fact, value: ' ' }, [grant]);
  for (const change of [
    { role: 'A' }, { jurisdiction: 'B' }, { conditions: 'C' }, { employer: 'One employer' },
    { purpose: 'legal name' }, { horizon: '31 days from ' + start },
  ]) unchanged({ ...fact, scope: { ...scope, ...change } }, [{ ...grant, ...change }]);
});

test('checks the exact 30 UTC days and both reply and replay dates across leap day', () => {
  const { fact, grant } = example();
  for (const day of [start, '2024-02-29', '2024-03-10']) {
    const reply = { ...fact, as_of: day };
    assert.deepEqual(projectNames([reply], 'both', [grant], profile, 3, form, day),
      [{ ...reply, scope: { purpose: 'name' } }]);
  }
  for (const day of ['2024-02-09', '2024-02-30', endExclusive, '2024-03-12']) {
    unchanged(fact, [grant], day);
  }
  unchanged({ ...fact, as_of: '2024-02-09' }, [grant]);
  unchanged({ ...fact, as_of: '2024-02-30' }, [grant]);
  unchanged({ ...fact, as_of: '2024-03-02' }, [grant]);
  unchanged(fact, [{ ...grant, endExclusive: '2024-03-12' }]);
  unchanged(fact, [{ ...grant, start: '2024-02-09', endExclusive: '2024-03-10' }]);
});
