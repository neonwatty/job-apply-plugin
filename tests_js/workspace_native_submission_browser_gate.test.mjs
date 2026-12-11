import assert from 'node:assert/strict';
import test from 'node:test';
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
