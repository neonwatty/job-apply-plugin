import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { directory, verifyComparison } from './compare-validation.js';
import { createAdmission, type AdmissionScope } from '../isolation/admission.js';
import { proposePlan, validatePlan } from './plan.js';
import { validate, type Packet, type Plan } from './propose.js';

const bindings = { form: 'D01', formRevision: 3, profile: 'CANARY-profile', profileRevision: 4 } as const;
const packet: Packet = {
  ...bindings, facts: [],
  controls: ['Street', 'City', 'Start date', 'Portfolio'].map((wording, i) => ({
    id: 'c' + i, control: 'input' + i, wording, required: true, step: 'one', help: [],
    applicability: 'active', condition: null, widget: 'text', coverage: 'none',
    options: [], action: 'ask', reason: 'missing_fact',
  })),
};
const address = { ids: ['c0', 'c1'], route: 'ask' as const, question: 'What street and city?' };
const date = { ids: ['c2'], route: 'inspect', question: null };
const link = { ids: ['c3'], route: 'defer', question: null };
const body = (...rows: unknown[]) => JSON.stringify({ ...bindings, rows });

function invalid(raw: string, rule: string, path = '') {
  const result = validatePlan(packet, raw);
  assert.equal(result.status, 'invalid');
  const { instruction } = result.issue;
  assert.match(instruction, /^[^\r\n]+$/);
  assert.deepEqual(result, { status: 'invalid', issue: { rule, path, instruction } });
  assert.doesNotMatch(JSON.stringify(result), /CANARY/);
}

test('clean plans reach review unchanged at the 400 UTF-16 unit limit', () => {
  const raw = body({ ...address, question: 'a'.repeat(399) + '?' }, date, link);
  assert.deepEqual(validatePlan(packet, raw), { status: 'review', plan: validate(packet, raw), warnings: [] });
});

test('review retains every character and reports one warning per affected question, including grouped asks', () => {
  const plan: Plan = { ...bindings, rows: [
    { ...address, question: '  Which street and city' },
    { ...date, route: 'ask', question: 'Which date? Which month?' },
    { ...link, route: 'ask', question: 'What is your portfolio URL?  ' },
  ] };
  const raw = JSON.stringify(plan);
  assert.throws(() => validate(packet, raw));
  assert.deepEqual(validatePlan(packet, raw), { status: 'review', plan, warnings: [
    { rule: 'missing_mark', path: '/rows/0/question' },
    { rule: 'multiple_marks', path: '/rows/1/question' },
    { rule: 'misplaced_mark', path: '/rows/2/question' },
  ] });
});

test('a later error rejects the whole plan and discards earlier wording and warnings', () => {
  const warned = { ...address, question: 'CANARY street and city' };
  invalid(body(warned, { ...date, question: 'CANARY?' }, link), 'nonask_null', '/rows/1/question');
  invalid(body(warned, date, { ...link, ids: ['c1'] }), 'duplicate_id', '/rows/2/ids/0');
  invalid(body(warned, date), 'missing_id', '/rows');
});

test('bindings, unique JSON keys and exact row shapes remain mandatory', () => {
  const raw = body(address, date, link);
  invalid(raw.replace('"form":', '"form":"CANARY","form":'), 'syntax');
  const changed = (fields: object) => JSON.stringify({ ...bindings, rows: [address, date, link], ...fields });
  invalid(changed({ form: 'CANARY' }), 'binding', '/form');
  invalid(changed({ profile: 'CANARY-other' }), 'binding', '/profile');
  invalid(changed({ formRevision: 4 }), 'binding', '/formRevision');
  invalid(changed({ profileRevision: 5 }), 'binding', '/profileRevision');
  invalid(changed({ CANARY: true }), 'top_keys');
  invalid(changed({ rows: null }), 'rows', '/rows');
  invalid(body({ ...address, answer: 'CANARY' }, date, link), 'row_keys', '/rows/0');
  invalid(body({ ...address, ids: [] }, date, link), 'ids', '/rows/0/ids');
  invalid(body({ ...address, ids: ['c0', 'CANARY'] }, date, link), 'unknown_id', '/rows/0/ids/1');
  invalid(body({ ...date, ids: address.ids }, date, link), 'nonask_grouping', '/rows/0/ids');
  invalid(body(address, date, { ...link, route: 'CANARY' }), 'route', '/rows/2/route');
});

test('invalid wording blocks review even when punctuation would also produce a warning', () => {
  const reject = (question: unknown, rule: string) =>
    invalid(body({ ...address, question }, date, link), rule, '/rows/0/question');
  for (const value of [null, 42, ['CANARY']]) reject(value, 'ask_string');
  reject('a' + '😀'.repeat(200), 'ask_length');
  for (const separator of ['\r', '\n', '\r\n', '\u2028', '\u2029']) {
    reject('CANARY' + separator + 'city', 'ask_line_break');
  }
  for (const value of ['', '  \t', '?', ' ??! ', '…—?']) reject(value, 'ask_blank');
});

test('a warned question still requires eligibility, exact review, matching scope and separate save permission', () => {
  const wording = 'What is your portfolio URL';
  const result = validatePlan(packet, body(address, date, { ...link, route: 'ask', question: wording }));
  assert.equal(result.status, 'review');
  assert.deepEqual(result.warnings, [{ rule: 'missing_mark', path: '/rows/2/question' }]);
  const question = result.plan.rows[2]!.question;
  assert.equal(question, wording);
  const { form, formRevision, profile, profileRevision } = result.plan;
  const scope: AdmissionScope = {
    form, formRevision, candidate: profile, profileRevision, control: 'c3',
    run: 'test', recipient: 'reviewer', purpose: 'application', topic: 'portfolio',
  };
  assert.equal(createAdmission(scope, wording, false).ask({ scope, question }), null);
  const gate = createAdmission(scope, wording, true);
  assert.equal(gate.ask({ scope, question: question + '?' }), null);
  assert.equal(gate.ask({ scope: { ...scope, recipient: 'other' }, question }), null);
  assert.equal(gate.ask({ scope, question }), wording);
  assert.equal(gate.issue('save', 'evidence'), null);
  assert.ok(gate.disclose('evidence'));
  const id = gate.issue('confirm', 'evidence');
  assert.ok(id);
  assert.equal(gate.consume({ scope, action: 'save', id }, 'evidence'), false);
  assert.ok(gate.consume({ scope, action: 'confirm', id }, 'evidence'));
  assert.equal(gate.consume({ scope, action: 'confirm', id }, 'evidence'), false);
  gate.close();
});

test('warnings never invoke a repair, while a structural error permits at most one fresh attempt', () => {
  const warned = body({ ...address, question: 'Which street? Which city?' }, date, link);
  const missing = body(address, date);
  for (const [input, second] of [[warned, ''], [missing, warned], [missing, missing]] as const) {
    const calls: string[] = [];
    const result = proposePlan(packet, request => {
      calls.push(request);
      return calls.length === 1 ? input : second;
    });
    assert.equal(calls.length, second ? 2 : 1);
    if (second) {
      assert.equal(result.first.status, 'invalid');
      assert.match(calls[1]!, /missing_id/);
    }
    const final = result.repair ?? result.first;
    if (second === missing) assert.equal(final.status, 'invalid');
    else {
      assert.equal(final.status, 'review');
      assert.deepEqual(final.warnings, [{ rule: 'multiple_marks', path: '/rows/0/question' }]);
      assert.equal(final.plan.rows[0]!.question, 'Which street? Which city?');
    }
  }
});

test('a bad inventory, oversized repair or transport error cannot cause a retry loop', () => {
  const broken = { ...packet, controls: [packet.controls[0]!, packet.controls[0]!] };
  const empty = proposePlan(broken, () => assert.fail('inventory must be checked before calls'));
  assert.equal(empty.first.status, 'invalid');
  let calls = 0;
  const large = proposePlan(packet, () => { calls++; return 'x'.repeat(96_000); });
  assert.equal(large.stopped, 'repair_too_large');
  assert.equal(calls, 1);
  const interrupted = proposePlan(packet, () => {
    if (++calls === 2) return '[]';
    throw new Error('CANARY-transport');
  });
  assert.equal(calls, 3);
  assert.equal(interrupted.stopped, 'repair_transport');
  assert.doesNotMatch(JSON.stringify(interrupted), /CANARY/);
});

test('unexpected parser errors never become instructions to regenerate a plan', () => {
  let calls = 0;
  const result = proposePlan(packet, () => {
    calls++;
    return { [Symbol.iterator]() { throw new Error('CANARY-parser'); } } as unknown as string;
  });
  assert.equal(calls, 1);
  assert.equal(result.first.status, 'invalid');
  assert.equal(result.first.issue.rule, 'unclassified');
  assert.doesNotMatch(JSON.stringify(result), /CANARY/);
});

const ledger = readFileSync('docs/goal-contracts/application-training/implementation-contracts/pilot-06-validation.csv', 'utf8');
test('same-response comparison separates first validation, warnings and actual repairs', () => {
  const runs = ledger.trimEnd().split('\n').slice(1).map(line => line.split(','));
  assert.equal(runs.length, 12);
  assert.equal(new Set(runs.map(row => row.slice(0, 2).join('-'))).size, 12);
  for (const row of runs) {
    assert.equal(row[5] !== '', row[4] !== 'review');
    if (row[3] === 'valid') assert.equal(row[4], 'review');
  }
  const gained = runs.filter(row => row[4] === 'review' && row[3] !== 'valid');
  assert.equal(gained.length, 4);
  assert.ok(gained.every(r => r[3] === 'ask_question_mark'));
  assert.equal(gained.reduce((count, r) => count + Number(r[2]), 0), 52);
  assert.equal(runs.filter(row => row[5] === 'review').length, 2);
  assert.deepEqual([6, 7, 8].map(i => runs.reduce((count, r) => count + Number(r[i]), 0)), [0, 4, 8]);
});

test('the original host verifies the sealed ledger and exact review text without rerunning Luna', {
  skip: !existsSync(directory + '/locked.json') && 'Original host only',
}, () => {
  assert.equal(verifyComparison('499f6f5c14f2eed7af936e0a636801ce6ccdfad35ee0d3bde42e386ede7e520b'), ledger);
  assert.throws(() => verifyComparison('0'.repeat(64)));
  const review = JSON.parse(readFileSync(directory + '/review.json', 'utf8'));
  let total = 0;
  let flagged = 0;
  for (const { packet, final } of review) {
    total += packet.controls.length;
    for (const warning of final.warnings) {
      const index = Number(warning.path.split('/')[2]);
      flagged += final.plan.rows[index].ids.length;
    }
  }
  assert.deepEqual([total, flagged, total - flagged], [52, 12, 40]);
});
