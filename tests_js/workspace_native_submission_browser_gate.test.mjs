import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { fromJSON } from '../runtime/contracts/workspace/values.js';
import { LiveSubmissionService } from '../runtime/workspace-core/live-submission.js';
import { canonicalSubmissionObservation } from '../runtime/workspace-core/submission-fingerprint.js';
import { verifyBrowserReviewProof } from '../runtime/workspace-core/browser-review-proof.js';
import { callSubmissionBrowser, dispatchReviewedApplication } from '../runtime/workspace-core/submission-validation-recovery.js';

test('cancellation reaches the gated browser activation while it is queued', async () => {
  const parent = new AbortController();
  const release = Promise.withResolvers();
  const finished = Promise.withResolvers();
  let dispatches = 0;
  const pending = callSubmissionBrowser(async signal => {
    await release.promise;
    if (!signal.aborted) dispatches++;
    finished.resolve();
  }, 5_000, parent.signal);

  parent.abort();
  assert.equal(await pending, null);
  release.resolve();
  await finished.promise;
  assert.equal(dispatches, 0);
});

test('the browser cannot reuse a gate after it has already reported a pre-send block', async () => {
  const attempt = { useBefore: new Date(Date.now() + 60_000).toISOString() };
  const blocked = { ...attempt, status: 'validation_blocked', invalidControlCount: 1 };
  let savedGate;
  const browser = {
    async dispatch(_attempt, _signal, gate) {
      savedGate = gate;
      return blocked;
    },
  };
  const authorize = () => assert.fail('The finished operation cannot authorize dispatch');
  assert.deepEqual(await dispatchReviewedApplication(browser, attempt, Date.now, authorize), blocked);
  assert.equal(await savedGate(() => assert.fail('The finished operation cannot activate the form')), null);
});

function capturedProof(target, capturedAt, challenge = 'f'.repeat(32)) {
  const digest = createHash('sha256').update(JSON.stringify([
    'job-apply-browser-review-v1', challenge, capturedAt, target.jobId, target.jobRevision, target.serializedObservation,
  ])).digest('hex');
  return { capturedAt, challenge, digest };
}

test('the browser readback digest binds a complete private draft to the exact job and revision', () => {
  const target = { jobId: 'job', jobRevision: '3', serializedObservation: 'test-only canonical draft' };
  const capturedAt = 1_000_000;
  const proof = capturedProof(target, capturedAt);
  assert.doesNotThrow(() => verifyBrowserReviewProof(proof, target, capturedAt + 3));
  for (const drift of [{ jobId: 'other' }, { jobRevision: '4' }, { serializedObservation: 'changed radio selection' }]) {
    assert.throws(() => verifyBrowserReviewProof(proof, { ...target, ...drift }, capturedAt), /exact review/);
  }
  assert.throws(() => verifyBrowserReviewProof(proof, target, capturedAt - 1), /fresh browser proof/);
  assert.throws(() => verifyBrowserReviewProof(proof, target, capturedAt + 60_001), /fresh browser proof/);
  assert.throws(() => verifyBrowserReviewProof({ ...proof, capturedAt: capturedAt + 1 }, target, capturedAt + 1), /exact review/);
});

test('verified browser readback reaches the existing approval fingerprint and stays tied to the exact posting', async () => {
  const posting = 'https://example.invalid/jobs/1', now = 1_000_000;
  const tx = {
    jobs: fromJSON({ jobs: { job: { status: 'awaiting_review', revision: 3, normalizedUrl: posting } } }),
    profile: fromJSON({ profile: { applicationPreferences: { submitAfterApproval: true } },
      metadata: { revision: 1, factProvenance: { '/applicationPreferences/submitAfterApproval': { source: 'user' } } } }),
  };
  const records = new Map();
  const service = new LiveSubmissionService({ claimTransaction: callback => callback(tx) },
    { read: async key => records.get(key) ?? null, write: async (key, value) => records.set(key, value) }, () => now);
  const job = { jobId: 'job', jobRevision: '3' };
  const observed = {
    complete: true, destination: posting, jobIdentity: 'Engineer',
    finalControl: { id: 'submit', label: 'Submit application', enabled: true },
    controls: [{ id: 'email', kind: 'text', value: 'candidate@example.invalid' }],
  };
  const packet = observation => ({ ...job, observation, browserProof: capturedProof({
    ...job, serializedObservation: canonicalSubmissionObservation(observation),
  }, now) });
  await assert.rejects(service.fingerprint(packet(observed)), /complete browser observation/);
  assert.equal(records.size, 0);
  const observation = { ...observed, validation: { complete: true, invalidControlCount: 0 } };
  const expected = await service.fingerprint({ ...job, observation });
  assert.deepEqual(await service.fingerprint(packet(observation)), expected);
  await assert.rejects(service.fingerprint(packet({ ...observation, destination: posting + '2' })), /exact posting/);
  const tampered = { ...observation, controls: [{ ...observed.controls[0], value: 'changed@example.invalid' }] };
  await assert.rejects(service.fingerprint({ ...packet(observation), observation: tampered }), /exact review/);
});

import { correctedDraftHistory, submissionBrowser, validationBlockFor, validationRecovery }
  from '../runtime/workspace-core/submission-validation-recovery.js';

function browserAttempt() {
  return { jobId: 'job', jobRevision: '7', claimId: 'c'.repeat(64),
    targetFingerprint: 'sha256:' + 'd'.repeat(64), useBefore: new Date(Date.now() + 60_000).toISOString(),
    reviewFingerprint: ['review-v1', 'e'.repeat(64), 'f'.repeat(64)].join(':') };
}

test('a new error alongside a previously repaired field cannot reset the recovery budget', () => {
  const report = { ...browserAttempt(), status: 'validation_blocked', invalidControlCount: 1 };
  const block = ids => validationBlockFor({ ...report, invalidControlCount: ids.length, invalidControlIds: ids }, 'a'.repeat(64));
  const first = block(['profile.website']);
  const repeated = block(['office', 'profile.website']);
  assert.doesNotMatch(JSON.stringify(first), /website/);
  assert.equal(validationRecovery(block(['office']), [first]).remainingCorrections, 1);
  const history = JSON.parse(JSON.stringify([first]));
  assert.deepEqual(validationRecovery(repeated, history), { status: 'validation_recovery_required',
    remainingCorrections: 0, invalidControlCount: 2, stopReason: 'repeated_field' });
  assert.throws(() => correctedDraftHistory(repeated, history, {}), /exhausted/);
  for (const ids of [[], [''], ['office', 'office'], [42], ['a'.repeat(513)]]) assert.equal(block(ids), null);
  assert.equal(validationBlockFor({ ...report, invalidControlIds: ['a','b'] }, 'a'.repeat(64)), null);
  assert.equal(validationRecovery(validationBlockFor(report, 'a'.repeat(64)), []).remainingCorrections, 2);
});

test('the installed browser interface separates one authorized click from passive receipt checks', async () => {
  const attempt = browserAttempt();
  const receipt = { ...attempt, confirmation: 'sha256:' + 'b'.repeat(64) };
  let clicks = 0, reads = 0;
  const host = {
    async activate() { clicks++; return { status: 'dispatched' }; },
    async receipt() { return ++reads === 2 ? receipt : null; },
  };
  const signal = new AbortController().signal;
  const click = submissionBrowser(host, false);
  const verify = submissionBrowser(host, true);
  const dispatch = browser => dispatchReviewedApplication(browser, attempt, Date.now, (cancel, run) => run(cancel));
  assert.equal((await dispatch(click)).status, 'dispatched');
  assert.equal(await click.confirmation(attempt, signal), null);
  assert.equal(await dispatch(verify), null);
  assert.deepEqual(await verify.confirmation(attempt, signal), receipt);
  assert.equal(clicks, 1);
  assert.equal(reads, 2);
  host.receipt = async () => ({ ...receipt, claimId: '0'.repeat(64) });
  assert.equal(await verify.confirmation(attempt, signal), null);
  host.activate = async () => ({ status: 'error', invalidControlIds: ['office'] });
  assert.equal(await dispatch(click), null);
  host.activate = async () => ({ status: 'blocked_before_dispatch', invalidControlIds: ['office'] });
  assert.deepEqual(await dispatch(click), { ...attempt, status: 'validation_blocked',
    invalidControlCount: 1, invalidControlIds: ['office'] });
});
