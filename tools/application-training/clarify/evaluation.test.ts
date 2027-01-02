import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { adjudicate, decision, pin, stages } from './evaluation-review.js';
import { arms, directory, proposals, read } from './evaluation.js';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';

const path = 'docs/goal-contracts/application-training/implementation-contracts/';
const csv = readFileSync(path + 'pilot-06-questions-v5.csv', 'utf8');
const rows = csv.trimEnd().split('\n').slice(1).map(line => {
  const [arm, id, stratum, stage, route, question, eligible, review, topics, warning] = line.split(',');
  return { arm, id: id!, stratum, stage, route, question, eligible, review, topics: Number(topics), warning };
});
const roles = new Set(readFileSync(path + 'pilot-05.csv', 'utf8').split('\n')
  .map(line => line.split(',')).filter(r => r[4] === 'specialist' || r[4] === 'transferable').map(r => r[0]));

test('each pass preserves all frozen controls and approves only eligible, consistent groups', () => {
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
      if (question) {
        const first = pass.find(r => r.id === question);
        assert.equal(first?.question, question);
        assert.equal(first?.stage, stage);
        assert.equal(first?.warning, warning);
        assert.equal(Boolean(first?.topics), Boolean(topics));
      }
    }
    assert.equal(baseline.size, 0);
  }
});

test('recount distinct asks, covered controls, scopes and flagged questions by stage', () => {
  function count(arm: string, stage: string) {
    const group = rows.filter(r => r.arm === arm && r.stage === stage);
    const asked = group.filter(r => r.question);
    const flagged = asked.filter(r => r.question === r.id && r.warning);
    return [
      new Set(group.map(r => r.id.slice(0, 3))).size, group.length, group.filter(r => r.eligible === '1').length,
      group.filter(r => r.review === 'missed').length, asked.length, new Set(asked.map(r => r.question)).size,
      asked.filter(r => r.review === 'approved').length, asked.filter(r => r.review === 'partial_scope').length,
      asked.reduce((sum, r) => sum + r.topics, 0), flagged.length, flagged.filter(r => r.topics).length,
    ];
  }
  assert.deepEqual(count('A', 'strict'), [3, 38, 15, 4, 12, 12, 8, 0, 8, 0, 0]);
  assert.deepEqual(count('A', 'additional'), [2, 26, 16, 3, 14, 14, 5, 2, 10, 7, 2]);
  assert.deepEqual(count('A', 'failed'), [1, 8, 6, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(count('B', 'strict'), [5, 60, 31, 5, 27, 24, 18, 2, 23, 0, 0]);
  assert.deepEqual(count('B', 'additional'), [1, 12, 6, 2, 5, 5, 3, 0, 4, 2, 1]);
  assert.ok(rows.every(r => r.stage !== 'repair'));
});

// Read locked artifacts only. Never replay dispatch or look up replies.
test('original host binds the public ledger and aggregate receipt to the exact reviewed proposals', {
  skip: !existsSync(directory + '/receipt.json') && 'Original host only',
}, () => {
  const { result, lock } = decision();
  assert.equal(result.csv, csv);
  const approval = digest(lock);
  assert.equal(digest(read('review')), approval);
  assert.equal(read('dispatch').approval, approval);
  const receipt = read('receipt');
  assert.equal(digest(receipt), '4a93fc36bc28f11e1c7a266c0c81c65cdc1daf541c440ba899528041aab735a9');
  assert.equal(receipt.approval, approval);
  assert.equal(receipt.results.length, arms.length);
  const baseline = eligibility();
  for (const [i, arm] of arms.entries()) {
    const totals = receipt.results[i];
    assert.equal(totals.arm, arm);
    const recovered = (key: string) => stages.reduce((n, stage) => n + (totals[stage]?.[key].fullySupported ?? 0), 0);
    assert.deepEqual(['all', 'required', 'optional', 'role'].map(recovered),
      arm === 'A' ? [2, 0, 2, 0] : [8, 5, 3, 0]);
    assert.equal(totals.additional.all.fullySupported, 2);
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

  // Compare approved scopes without assuming identical prose across sessions.
  const scopes = (arm: typeof arms[number]) => new Map(stages.flatMap(stage =>
    result.approved[arm][stage].map(({ id, topics, profileRevision, formRevision }) =>
      [id, { topics, profileRevision, formRevision }] as const)));
  const a = scopes('A');
  const b = scopes('B');
  for (const [id, scope] of a) assert.deepEqual(b.get(id), scope);
  assert.deepEqual([...b.keys()].filter(id => !a.has(id)).sort(),
    ['D01-003', 'D01-009', 'D01-010', 'D01-011', 'D01-012', 'D03-013', 'D31-023', 'D31-024']);

  const batch = proposals(pin);
  const row = batch.flatMap(item => item.plan?.rows ?? []).find(r => r.question);
  assert.ok(row);
  row.question = 'Changed wording?';
  assert.throws(() => adjudicate(batch));
});
