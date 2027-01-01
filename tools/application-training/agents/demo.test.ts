import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Decisions } from '../contracts.js';
import { directory } from '../validation.js';
import { demo } from './demo.js';

const fixture = (name: string) => JSON.parse(readFileSync(directory + name + '.json', 'utf8'));

test('matcher gets the skill, schema and public inputs without the decisions', () => {
  const { prompt } = demo('matcher');
  assert.ok(prompt.startsWith(readFileSync('tools/application-training/skills/agent-matcher/SKILL.md', 'utf8')));
  for (const name of ['decisions.schema', 'application.example', 'candidate.example', 'context.example']) {
    assert.ok(prompt.includes(JSON.stringify(fixture(name))));
  }
  assert.match(prompt, /Only a complete list/);
  assert.doesNotMatch(prompt, /"control_id"\s*:\s*"/);
});

test('matcher checks the complete decision for every occurrence, including supported-looking mistakes', () => {
  const { check } = demo('matcher');
  const expected: Decisions = fixture('decisions.example');
  assert.equal(expected.decisions.length, 6);
  assert.deepEqual(check(JSON.stringify(expected)), { status: 'passed' });
  for (const [i, row] of expected.decisions.entries()) {
    const changed = structuredClone(expected);
    changed.decisions[i]!.fact_ids = row.fact_ids.length ? ['f-country', 'f-now'] : ['f-email'];
    assert.deepEqual(check(JSON.stringify(changed)), { status: 'mismatch', controls: [row.control_id] });
  }
  expected.decisions[0]!.value = 'wrong@example.invalid';
  assert.deepEqual(check(JSON.stringify(expected)), { status: 'mismatch', controls: ['email'] });
  assert.deepEqual(check('{'), { status: 'invalid_output', rule: 'syntax' });
});

test('clarifier sees the observation and relevant confirmed fact without expected fields or unrelated data', () => {
  const { prompt } = demo('clarifier');
  assert.ok(prompt.includes(JSON.stringify(fixture('application.example').controls[2].observation)));
  assert.ok(prompt.includes(JSON.stringify(fixture('candidate.example').facts[1])));
  assert.doesNotMatch(prompt, /sponsor_future|missing_fact|f-country|f-email|@example\.invalid/);
});

test('clarifier checks one short question with exactly the original identities and revisions', () => {
  const { check } = demo('clarifier');
  const reply = {
    form_id: 'demo-form', form_revision: 1, profile_id: 'demo-profile', profile_revision: 1,
    control_id: 'sponsorship', question: 'Will you need employment sponsorship from Demo in the US in the future?',
  };
  assert.deepEqual(check(JSON.stringify(reply)), { status: 'structure_passed', question: reply.question });
  for (const key of Object.keys(reply)) {
    assert.equal(check(JSON.stringify({ ...reply, [key]: 2 })).status, 'invalid_output');
  }
  for (const question of ['', ' ?', 'No.', 'One? Two?', 'Line\nbreak?', 'x'.repeat(240) + '?']) {
    assert.equal(check(JSON.stringify({ ...reply, question })).status, 'invalid_output');
  }
  assert.equal(check(JSON.stringify({ ...reply, answer: true })).status, 'invalid_output');
  assert.equal(check('{"question":"First?",' + JSON.stringify(reply).slice(1)).status, 'invalid_output');
});

test('selector presents only two fictional statements and checks the exact selection', () => {
  const { prompt, check } = demo('selector');
  assert.match(prompt, /refusal, uncertainty, or incomplete reply/);
  assert.match(prompt, /interview invitations\?/);
  assert.match(prompt, /First option.*hour\.\nSecond option.*email\./);
  assert.doesNotMatch(prompt, /profile|_id|demo-form|@|\{"selection"/);
  assert.equal(check('{"selection":"second"}').status, 'passed');
  assert.equal(check('{"selection":"neither"}').status, 'mismatch');
  for (const body of ['"second"',
    '{"selection":"second","reason":"contact"}', '{"selection":"first","selection":"second"}']) {
    assert.equal(check(body).status, 'invalid_output');
  }
});

test('all demos reject malformed output without throwing', () => {
  for (const role of ['matcher', 'clarifier', 'selector'] as const) {
    const { check } = demo(role);
    for (const body of ['', '{', 'null', '[]', '{}', 'true', 'plain text', '{}{}']) {
      assert.equal(check(body).status, 'invalid_output');
    }
  }
});
