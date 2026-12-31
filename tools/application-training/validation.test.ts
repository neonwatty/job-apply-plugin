import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { Extraction, directory, parseBody, parseBodyAs, type Pins } from './validation.js';
import { accepted, booleanFields, qualifiedFields, repair } from './contracts.js';

const file = (name: string) => readFileSync(directory + name, 'utf8');
const input: Pins = {
  recipient: 'test', task: 'study', instructions: 'v1', allowed: true, revision: 1,
  target: { kind: 'candidate', revision: 1, profile_id: 'example', base_revision: null },
  sources: [{ source: 'demo', revision: 1, locator: 'line1' }],
};

test('JSON reader checks decoded keys, distinct objects, numbers and roots', () => {
  for (const text of ['{"k":1,"\\u006b":2}', '{"a":{"x":1,"x":2}}', '{"x":NaN}', '[1e900]', '{}{}']) {
    assert.throws(() => parseBody(text));
  }
  assert.deepEqual(parseBody('[{"k":false},{"k":"🧭"}]'), [{ k: false }, { k: '🧭' }]);
  assert.equal(parseBodyAs('candidate', '[]').status, 'repair');
  assert.equal(parseBodyAs('application', file('application.example.json')).status, 'accepted');
  assert.equal(parseBodyAs('candidate', file('candidate.proposal.example.json')).status, 'accepted');
  assert.equal(parseBodyAs('decisions', file('decisions.example.json')).status, 'accepted');
});

test('dictionary parity is checked against the fixed study, including conditional scopes', () => {
  const root = '../application-collection/schema-01/';
  const form = JSON.parse(file('application.schema.json')).$defs;
  const profile = JSON.parse(file(root + 'candidate.schema.json')).$defs.fact;
  for (const [path, codes] of [
    ['fields.csv', form.field.enum], ['contexts.csv', form.context.enum],
    ['phase-04-5/topics.csv', form.topic.enum],
  ]) {
    assert.deepEqual(codes, file(root + path).trim().split(/\r?\n/).slice(1).map(row => row.split(',')[0]));
  }
  assert.deepEqual(booleanFields, form.booleanField.enum);
  assert.deepEqual(qualifiedFields, profile.allOf.find((x: { then?: { properties?: { scope?: object } } }) =>
    x.then?.properties?.scope).if.properties.field.enum);
});

test('a repair carries the failing pointer but no invented replacement value', () => {
  const run = new Extraction(input);
  run.issue('first');
  assert.equal(run.consume({ operation_id: 'first', body: '' }, input,
    () => repair('/facts/0', 'wrong type', input.sources)).status, 'repair');
  const next = run.issue('second');
  assert.equal(next.repair?.previous_output_ref, 'first');
  assert.equal(next.repair?.issue.path, '/facts/0');
  assert.equal(run.consume({ operation_id: 'first', body: '' }, input, () => accepted({})).status, 'blocked');
  assert.equal(run.consume({ operation_id: 'second', body: '' }, input,
    () => accepted('unknown')).status, 'accepted');
  assert.throws(() => run.issue('third'));
  assert.equal(run.history.length, 2);
});

test('no fresh budget for a repeated failure or third failed operation', () => {
  for (const repeat of [true, false]) {
    const run = new Extraction(input);
    const count = repeat ? 2 : 3;
    for (let i = 1; i <= count; i++) {
      const { operation_id } = run.issue(String(i));
      const result = run.consume({ operation_id, body: '' }, input,
        () => repair('/facts/' + (repeat ? 0 : i), 'expected evidence'));
      if (i < count) assert.equal(result.status, 'repair');
      else assert.deepEqual(result, { status: 'blocked', reason: repeat ? 'repeated_error' : 'repairs_exhausted' });
    }
    assert.throws(() => run.issue('extra'));
  }
});

test('an owner edit or changed source invalidates the original operation before parsing', () => {
  for (const pins of [{ ...input, allowed: false }, { ...input, recipient: 'other' },
    { ...input, sources: [{ ...input.sources[0]!, revision: 2 }] },
    { ...input, target: { ...input.target, base_revision: 1 } }]) {
    const run = new Extraction(input);
    const { operation_id } = run.issue('one');
    assert.equal(run.consume({ operation_id, body: '' }, pins, () => assert.fail()).status, 'blocked');
    assert.throws(() => run.issue('other'));
  }
});
