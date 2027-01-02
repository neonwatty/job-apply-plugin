import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';
import { adjudicate, decision, pin, stages } from './split-review.js';
import { type Arm, arms, directory, proposals, read } from './split-run.js';

const path = 'docs/goal-contracts/application-training/implementation-contracts/';
const csv = readFileSync(path + 'pilot-06-questions-v6.csv', 'utf8');
const rows = csv.trimEnd().split('\n').slice(1).map(line => {
  const [arm, id, stratum, stage, route, question, eligible, review, topics, warning] = line.split(',');
  return { arm, id: id!, stratum, stage, route, question, eligible, review, topics: Number(topics), warning };
});
const roles = new Set(readFileSync(path + 'pilot-05.csv', 'utf8').split('\n')
  .map(line => line.split(',')).filter(r => r[4] === 'specialist' || r[4] === 'transferable').map(r => r[0]));

test('each pass accounts for every frozen control and approves or withholds whole questions', () => {
  assert.equal(rows.length, 144);
  for (const arm of arms) {
    const baseline = eligibility();
    const pass = rows.filter(r => r.arm === arm);
    assert.equal(pass.length, 72);
    assert.equal(pass.filter(r => roles.has(r.id)).length, 10);
    for (const { id, stratum, stage, route, question, eligible, review, topics, warning } of pass) {
      assert.deepEqual(baseline.get(id), { stratum, eligible: eligible === '1' });
      assert.ok(baseline.delete(id));
      assert.equal(stage === 'failed', review === 'failed_plan');
      assert.equal(route === 'ask', Boolean(question));
      assert.equal(topics > 0, review === 'approved' || review === 'partial_scope');
      if (topics) assert.ok(question && eligible === '1');
      if (warning) assert.ok(question && (warning === 'misplaced_mark' || warning === 'multiple_marks'));
      if (!question) continue;
      const first = pass.find(r => r.id === question);
      assert.equal(first?.question, question);
      assert.equal(first?.stage, stage);
      assert.equal(first?.warning, warning);
      assert.equal(Boolean(first?.topics), Boolean(topics));
    }
    assert.equal(baseline.size, 0);
  }
});

test('recount fields, approved scopes and distinct requests by pass and stage', () => {
  function count(arm: Arm, stage: string) {
    const group = rows.filter(r => r.arm === arm && r.stage === stage);
    const asked = group.filter(r => r.question);
    const questions = asked.filter(r => r.id === r.question);
    const warned = questions.filter(r => r.warning);
    return [
      new Set(group.map(r => r.id.slice(0, 3))).size, group.length, group.filter(r => r.eligible === '1').length,
      group.filter(r => r.review === 'missed').length, asked.length, questions.length,
      asked.filter(r => r.topics).length, asked.filter(r => r.review === 'partial_scope').length,
      questions.filter(r => r.topics).length, asked.reduce((sum, r) => sum + r.topics, 0),
      warned.length, warned.filter(r => r.topics).length,
    ];
  }
  assert.deepEqual(count('A', 'first'), [5, 60, 31, 9, 23, 20, 12, 2, 9, 15, 0, 0]);
  assert.deepEqual(count('A', 'repair'), [1, 12, 6, 1, 5, 2, 5, 0, 2, 5, 1, 1]);
  assert.deepEqual(count('B', 'first'), [6, 72, 37, 7, 35, 29, 21, 1, 15, 25, 2, 0]);
});

test('compare required omissions across the four development passes', () => {
  const prior = readFileSync(path + 'pilot-06-questions-v5.csv', 'utf8');
  const history = [prior, csv].flatMap(text => text.trimEnd().split('\n').slice(1).map(line => line.split(',')));
  const required = Array.from(eligibility()).filter(([, v]) => v.eligible && v.stratum === 'required');
  const decisions = required.map(([id]) => history.filter(row => row[1] === id));
  assert.equal(decisions.length, 23);
  assert.ok(decisions.every(group => group.length === 4));
  assert.equal(decisions.filter(group => group.every(row => row[8] === '0')).length, 10);
  const unasked = decisions.filter(group => group.every(row => row[7] === 'missed'));
  assert.deepEqual(unasked.map(group => group[0]![1]).sort(),
    ['D03-010', 'D03-011', 'D31-029', 'D31-033', 'D31-036']);
});

// Read locked artifacts only. Never replay dispatch or look up replies.
test('original host verifies model attempts, adjacent probes, review and linked-field totals', {
  skip: !existsSync(directory + '/receipt.json') && 'Original host only',
}, () => {
  const batch = proposals(pin);
  assert.equal(batch.length, 12);
  for (const arm of arms) {
    const pass = batch.filter(r => r.arm === arm);
    const outcomes = pass.map(r => r.plan === null ? 'failed' : r.stage);
    assert.deepEqual(outcomes.sort(), arm === 'A' ? [...Array(5).fill('first'), 'repair'] : Array(6).fill('first'));
    assert.equal(pass.reduce((sum, r) => sum + r.pairs, 0), arm === 'A' ? 20 : 16);
  }
  const calls = batch.flatMap(r => r.calls);
  assert.ok(calls.every(c => !c.split));
  assert.deepEqual(calls.filter(c => c.before !== 'review').map(c => c.before), ['top_keys']);
  const { result, lock } = decision();
  assert.equal(result.csv, csv);
  const approval = digest(lock);
  assert.equal(digest(read('review')), approval);
  assert.equal(read('dispatch').approval, approval);
  const receipt = read('receipt');
  assert.equal(digest(receipt), 'a99423734bd4c3da4d4ba5b86baa14ab9ca9dc30cc61cdbdfe06882ca0a9dcd3');
  assert.equal(receipt.approval, approval);
  assert.equal(receipt.results.length, arms.length);
  const baseline = eligibility();
  for (const [i, arm] of arms.entries()) {
    const totals = receipt.results[i];
    assert.equal(totals.arm, arm);
    const recovered = (key: string) => stages.reduce((n, stage) => n + (totals[stage]?.[key].fullySupported ?? 0), 0);
    assert.deepEqual(['all', 'required', 'optional', 'role'].map(recovered),
      arm === 'A' ? [6, 4, 2, 0] : [7, 5, 2, 0]);
    assert.equal(totals.first.all.fullySupported, recovered('all'));
    for (const stage of stages) {
      const approved = result.approved[arm][stage];
      if (!approved.length) {
        assert.equal(totals[stage], null);
        continue;
      }
      for (const group of ['all', 'required', 'optional', 'role']) {
        const selected = approved.filter(({ id }) => group === 'role' ? roles.has(id)
          : group === 'all' || baseline.get(id)?.stratum === group);
        const tally = totals[stage][group];
        assert.equal(tally.controls, selected.length);
        assert.equal(tally.questions, selected.length);
        assert.equal(tally.topics, selected.flatMap(r => r.topics).length);
      }
    }
  }
  const row = batch.flatMap(item => item.plan?.rows ?? []).find(r => r.question);
  assert.ok(row);
  row.question = 'Changed wording?';
  assert.throws(() => adjudicate(batch));
});
