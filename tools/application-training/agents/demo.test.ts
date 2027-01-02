import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkWording } from '../clarify/wording.js';
import type { Decisions } from '../contracts.js';
import { directory, validateShape } from '../validation.js';
import { demo } from './demo.js';

const fixture = (name: string) => JSON.parse(readFileSync(directory + name + '.json', 'utf8'));

test('matcher gets the skill, schema and public inputs without the decisions', () => {
  const { prompt } = demo('matcher');
  assert.ok(prompt.startsWith(readFileSync('tools/application-training/skills/agent-matcher/SKILL.md', 'utf8')));
  for (const name of ['decisions.schema', 'application.example', 'candidate.example', 'context.example']) {
    assert.ok(prompt.includes(JSON.stringify(fixture(name))));
  }
  const guide = readFileSync('tools/application-training/agents/decision-guide.md', 'utf8');
  assert.ok(prompt.includes(guide));
  assert.doesNotMatch(guide, /demo-form|f-country|sponsorship|Canada|United States|f-now/i);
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
    assert.deepEqual(check(JSON.stringify(changed)), {
      status: 'mismatch', controls: [row.control_id],
      differences: [{ control: row.control_id, fields: ['fact_ids'], action: row.action, reason: row.reason }],
    });
  }
  expected.decisions[0]!.value = 'wrong@example.invalid';
  assert.deepEqual(check(JSON.stringify(expected)), {
    status: 'mismatch', controls: ['email'],
    differences: [{ control: 'email', fields: ['value'], action: 'answer', reason: 'matched' }],
  });
  assert.deepEqual(check('{'), { status: 'invalid_output', rule: 'syntax', path: '' });
  expected.decisions[0]!.fact_ids = ['fabricated'];
  assert.deepEqual(check(JSON.stringify(expected)), {
    status: 'invalid_output', rule: 'reference', path: '/decisions/0/fact_ids/0',
  });
});

test('the same fact needs inspection, deferral or selection as the menu evidence changes', () => {
  const original = demo('matcher').prompt;
  for (const menu of ['sampled', 'complete', 'visible', 'unmapped'] as const) {
    const { prompt, check } = demo('matcher', menu);
    const packet = JSON.parse(prompt.split('Assigned packet\n')[1]!.split('\n')[0]!);
    assert.equal(validateShape('application', packet.form).status, 'accepted');
    assert.deepEqual(packet.profile, fixture('candidate.example'));
    assert.doesNotMatch(prompt, /"control_id"\s*:\s*"/);
    const country = packet.form.controls[3];
    assert.equal(country.observation.choices.coverage, menu === 'complete' ? 'complete' : 'sampled');
    assert.equal(country.observation.choices.options.length, menu === 'visible' || menu === 'unmapped' ? 2 : 1);
    assert.equal(country.request.option_values.some((o: { value: string }) => o.value === 'US'), menu === 'visible');

    const expected: Decisions = fixture('decisions.example');
    expected.form_revision = packet.form.revision;
    const shared = { control_id: 'country', fact_ids: ['f-country'] };
    if (menu === 'complete') {
      expected.decisions[3] = { ...shared, action: 'defer', reason: 'no_matching_option' };
    } else if (menu === 'unmapped') {
      expected.decisions[3] = { ...shared, action: 'inspect', reason: 'option_ambiguous' };
    } else if (menu === 'visible') {
      expected.decisions[3] = { ...shared, action: 'answer', reason: 'matched', option_id: 'us' };
    }
    assert.equal(check(JSON.stringify(expected)).status, 'passed');
    expected.decisions[3] = { ...shared, action: 'answer', reason: 'matched', option_id: 'ca' };
    const bad = check(JSON.stringify(expected));
    assert.equal(bad.status, 'mismatch');
    assert.deepEqual(bad.controls, ['country']);
    assert.equal(bad.differences?.[0]?.action, 'answer');
  }
  assert.equal(demo('matcher').prompt, original);
});

test('clarifier sees the observation and relevant confirmed fact without expected fields or unrelated data', () => {
  const { prompt } = demo('clarifier');
  assert.ok(prompt.includes(JSON.stringify(fixture('application.example').controls[2].observation)));
  assert.ok(prompt.includes(JSON.stringify(fixture('candidate.example').facts[1])));
  assert.doesNotMatch(prompt, /sponsor_future|missing_fact|f-country|f-email|@example\.invalid/);
});

const reply = {
  form_id: 'demo-form', form_revision: 1, profile_id: 'demo-profile', profile_revision: 1,
  control_id: 'sponsorship', question: 'Will you need employment sponsorship from Demo in the US in the future?',
};

test('clarifier checks one short question with exactly the original identities and revisions', () => {
  const { check } = demo('clarifier');
  assert.deepEqual(check(JSON.stringify(reply)), { status: 'structure_passed', question: reply.question });
  for (const key of Object.keys(reply)) {
    assert.equal(check(JSON.stringify({ ...reply, [key]: 2 })).status, 'invalid_output');
  }
  assert.deepEqual(check(JSON.stringify({ ...reply, form_revision: 2, question: 'One? Two?' })), {
    status: 'invalid_output',
  });
  assert.equal(check(JSON.stringify({ ...reply, answer: true })).status, 'invalid_output');
  assert.equal(check('{"question":"First?",' + JSON.stringify(reply).slice(1)).status, 'invalid_output');
});

test('clarifier preserves wording and flags only deviations from one final ASCII question mark', () => {
  const { check } = demo('clarifier');
  for (const question of [' 誰?', '٢?', '𐐀'.repeat(119) + 'x?']) {
    assert.deepEqual(check(JSON.stringify({ ...reply, question })), { status: 'structure_passed', question });
  }
  for (const [question, rule] of [
    ['No.', 'missing_mark'], ['  Any updates？', 'missing_mark'],
    ['One? Two?', 'multiple_marks'], ['Really?? ', 'multiple_marks'],
    ['When? ', 'misplaced_mark'], ['When? Please explain.', 'misplaced_mark'],
  ]) {
    assert.deepEqual(check(JSON.stringify({ ...reply, question })), {
      status: 'structure_passed', question, warning: { rule, path: '/question' },
    });
  }
});

test('clarifier rejects malformed wording without echoing it or issuing punctuation warnings', () => {
  const { check } = demo('clarifier');
  const invalid = (question: unknown, rule: string) => {
    assert.deepEqual(checkWording(question, 240), { status: 'invalid', rule });
    assert.deepEqual(check(JSON.stringify({ ...reply, question })), {
      status: 'invalid_output', rule, path: '/question',
    });
  };
  for (const value of [null, 3, false, ['One?'], {}]) invalid(value, 'ask_string');
  for (const text of ['', '  \t', ' ?', '!?…', '??', '🔎?']) invalid(text, 'ask_blank');
  for (const separator of ['\n', '\r', '\r\n', '\v', '\f', '\u0085', '\u2028', '\u2029']) {
    invalid('Line' + separator + 'break?', 'ask_line_break');
  }
  invalid('x'.repeat(240) + '?', 'ask_length');
  invalid('𐐀'.repeat(120) + '?', 'ask_length');
  assert.deepEqual(checkWording('Yes?', 3), { status: 'invalid', rule: 'ask_length' });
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
