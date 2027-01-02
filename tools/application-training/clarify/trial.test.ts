import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';
import { adjudicate, decision, pin } from './trial-review.js';
import { arms, directory, proposals, read } from './trial.js';

const path = 'docs/goal-contracts/application-training/implementation-contracts/';
const csv = readFileSync(path + 'pilot-06-questions-v3.csv', 'utf8');
const rows = csv.trimEnd().split('\n').slice(1).map(line => {
  const [arm, id, stratum, pass, route, question, eligible, review, topics] = line.split(',');
  return { arm, id: id!, stratum, pass, route, question, eligible, review, topics: Number(topics) };
});

test('each arm retains every frozen gap once and only approved scopes receive topics', () => {
  assert.equal(rows.length, 144);
  for (const arm of arms) {
    const baseline = eligibility();
    for (const row of rows.filter(r => r.arm === arm)) {
      const { id, stratum, pass, route, question, eligible, review, topics } = row;
      assert.deepEqual(baseline.get(id), { stratum, eligible: eligible === '1' });
      assert.ok(baseline.delete(id));
      assert.equal(pass === 'failed', review === 'failed_plan');
      assert.equal(route === 'ask', Boolean(question));
      assert.equal(topics > 0, review === 'approved' || review === 'partial_scope');
      if (topics) assert.ok(question && eligible === '1');
    }
    assert.equal(baseline.size, 0);
  }
});

test('recount failed opportunities, omissions, grouped requests and approved scopes by stage', () => {
  function count(arm: string, pass: string) {
    const group = rows.filter(r => r.arm === arm && r.pass === pass);
    const asked = group.filter(r => r.question);
    return [
      new Set(group.map(r => r.id.slice(0, 3))).size, group.length, group.filter(r => r.eligible === '1').length,
      group.filter(r => r.review === 'missed').length, asked.length, new Set(asked.map(r => r.question)).size,
      asked.filter(r => r.review === 'approved').length, asked.filter(r => r.review === 'partial_scope').length,
      asked.filter(r => !r.topics).length, asked.reduce((sum, r) => sum + r.topics, 0),
    ];
  }
  assert.deepEqual(count('original', 'first'), [2, 18, 7, 3, 4, 4, 0, 0, 4, 0]);
  assert.deepEqual(count('original', 'failed'), [4, 54, 30, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(count('url', 'first'), [3, 38, 15, 5, 12, 12, 10, 0, 2, 10]);
  assert.deepEqual(count('url', 'repair'), [2, 22, 16, 0, 16, 13, 10, 2, 4, 15]);
  assert.deepEqual(count('url', 'failed'), [1, 12, 6, 0, 0, 0, 0, 0, 0, 0]);
});

// Read only the locked plans and aggregate receipt. Never repeat a lookup or dispatch.
test('original host binds the exact proposals and CSV to separate first and repair receipts', {
  skip: !existsSync(directory + '/receipt.json') && 'Original host only',
}, () => {
  const { result, lock } = decision();
  assert.equal(result.csv, csv);
  const approval = digest(lock);
  assert.equal(digest(read('review')), approval);
  assert.equal(read('dispatch').approval, approval);
  const receipt = read('receipt');
  assert.equal(receipt.approval, approval);
  assert.equal(receipt.results.length, 2);
  const [original, url] = receipt.results;
  assert.deepEqual(original, { arm: 'original', first: null, repair: null });
  assert.deepEqual(result.approved.original, { first: [], repair: [] });
  assert.equal(url.arm, 'url');
  for (const stage of ['first', 'repair'] as const) {
    const approved = result.approved.url[stage];
    assert.equal(url[stage].all.controls, approved.length);
    assert.equal(url[stage].all.topics, approved.flatMap(r => r.topics).length);
  }
  assert.equal(url.first.all.fullySupported, 0);
  assert.equal(url.repair.all.fullySupported, 6);
  assert.equal(url.repair.required.fullySupported, 4);
  assert.equal(url.repair.optional.fullySupported, 2);

  const batch = proposals(pin);
  const row = batch.flatMap(item => item.plan?.rows ?? []).find(r => r.question);
  assert.ok(row);
  row.question = 'Changed wording?';
  assert.throws(() => adjudicate(batch));
});
