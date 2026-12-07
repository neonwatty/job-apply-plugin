import assert from 'node:assert/strict';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { portalJournal, standaloneFictionalReview, verifyPortalRun } from './track_auto_portal_support.mjs';
import { acceptance, manualAttempts, ordinaryQa, waitForFile } from './workspace_track_auto_failure_support.mjs';

const api = '/api/submission-lab';
const expiredNotice = 'The activation expired before sending. No application was submitted.';
const manualNotice = 'Waiting for the manual submission check.';
const submittedNotice = 'Fictional application submitted.';
const formStatus = (page, message) => page.getByRole('status').filter({ hasText: message }).waitFor();
const outcome = (page, job) => page.getByRole('region', { name: 'Track Auto-submit outcomes' })
  .getByRole('listitem').filter({ hasText: job.role });

async function pauseBatchReservation(buildRoot, lab, batch, run) {
  const preload = join(dirname(lab), 'pause-batch-reservation.mjs');
  const result = join(lab, batch.batchId, run.runId + '.json');
  const entered = join(dirname(lab), 'manual-batch-reserved');
  const released = join(dirname(lab), 'manual-batch-release');
  await writeFile(preload, `
    import fs from 'node:fs/promises';
    import { existsSync } from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { setTimeout } from 'node:timers/promises';
    const rename = fs.rename;
    fs.rename = async function (from, to) {
      await rename(from, to);
      if (to !== ${JSON.stringify(result)} || existsSync(${JSON.stringify(entered)})) return;
      await fs.writeFile(${JSON.stringify(entered)}, '', { mode: 0o600 });
      const deadline = Date.now() + 20000;
      while (!existsSync(${JSON.stringify(released)})) {
        if (Date.now() >= deadline) throw new Error('The fictional batch reservation was not released.');
        await setTimeout(15);
      }
    };
    syncBuiltinESMExports();
  `, { mode: 0o600 });
  const qa = ordinaryQa(buildRoot, lab, preload);
  const execute = qa('submission-batch-execute', '--batch-id', batch.batchId);
  void execute.catch(() => {});
  return { execute, entered, release: () => writeFile(released, '', { mode: 0o600 }) };
}

async function readTrackLedger(store, run) {
  const ledger = JSON.parse(await readFile(join(store, 'live-submissions.json'), 'utf8'))['fixture-track-auto'];
  return ledger.entries.find(entry => entry.runId === run.runId);
}

export async function proveClaimRecovery(lab, openTrack) {
  const recovered = Promise.withResolvers(), release = Promise.withResolvers();
  try {
    const draft = await openTrack(async form => {
      await form.route('**/__qa/track-auto/claim', route => route.abort(), { times: 1 });
      await form.route('**/__qa/track-auto/status', async route => {
        const response = await route.fetch();
        recovered.resolve(await response.json());
        await release.promise;
        await route.fulfill({ response });
      }, { times: 1 });
    });
    await formStatus(draft.form, 'Checking submission status.');
    const current = await recovered.promise;
    assert.equal(current.runId, draft.run.runId);
    assert.equal(current.status, 'review_pending');
    assert.equal((await portalJournal(lab, draft.run)).requests, 0);
    return draft;
  } finally {
    release.resolve();
  }
}

export async function proveUnusedTicketAndManualReservation({ buildRoot, lab, store, page, jobs, openTrack, enable, restart }) {
  const [first, next] = jobs;
  await enable();
  const finishes = [];
  const expired = await openTrack(first, async form => {
    await form.route('**/__qa/track-auto/finish', async route => {
      finishes.push(route.request().postDataJSON());
      await route.abort();
    });
  });
  await formStatus(expired.form, expiredNotice);
  await outcome(page, first).getByText(expiredNotice, { exact: true }).waitFor();
  assert.equal(finishes.length, 1);
  assert.equal(finishes[0].result, 'activated');
  const expiredEntry = await readTrackLedger(store, expired.run);
  assert.equal(expiredEntry.status, 'stopped');
  assert.equal(expiredEntry.reason, 'activation_expired');
  for (const key of ['claim', 'portal', 'receiptId']) assert.equal(Object.hasOwn(expiredEntry, key), false);
  assert.equal((await portalJournal(lab, expired.run)).requests, 0);
  assert.equal((await verifyPortalRun(lab, expired.run)).status, 'stopped');
  let workspace = await restart();
  await clickCompanionNav(page, 'Submission lab');
  await outcome(page, first).getByText(expiredNotice, { exact: true }).waitFor();
  assert.deepEqual(await readTrackLedger(store, expired.run), expiredEntry);
  assert.equal((await workspace.request(api)).trackAuto.enabled, true);
  await expired.form.unroute('**/__qa/track-auto/finish');
  const lateStatus = await expired.form.evaluate(async packet => (await fetch('/__qa/track-auto/finish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(packet),
  })).status, finishes[0]);
  assert.equal(lateStatus, 409);
  assert.equal((await portalJournal(lab, expired.run)).requests, 0);

  const qa = ordinaryQa(buildRoot, lab);
  const context = page.context();
  const forms = [await context.newPage(), await context.newPage()];
  const manual = [];
  const continueTrack = Promise.withResolvers();
  let paused;
  try {
    for (const [index, job] of [next, first].entries())
      manual.push(await standaloneFictionalReview(forms[index], qa, lab, job.id, { approve: false }));
    const batch = await qa('submission-batch-preview', '--run-ids', manual.map(run => run.runId).join(','));
    await qa('submission-batch-approve', '--batch-id', batch.batchId, '--review', batch.batchRevision, '--owner-confirmed');
    const session = await workspace.request(api + '/start-track-auto', { jobIds: [next.id] });
    const run = session.runs.find(item => item.jobId === next.id);
    await page.reload();
    await clickCompanionNav(page, 'Submission lab');
    paused = await pauseBatchReservation(buildRoot, lab, batch, manual[0]);
    await waitForFile(paused.entered);
    const form = await context.newPage();
    let waiting = false;
    await form.route('**/__qa/track-auto/claim', async route => {
      if (waiting) {
        await continueTrack.promise;
        return route.continue();
      }
      const response = await route.fetch();
      waiting = (await response.json()).reason === 'manual_in_progress';
      return route.fulfill({ response });
    });
    await form.goto(run.url);
    await form.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
    await formStatus(form, 'Fictional answers and résumé loaded.');
    await form.getByRole('button', { name: 'Continue', exact: true }).click();
    await formStatus(form, manualNotice);
    await outcome(page, next).getByText(manualNotice, { exact: true }).waitFor();
    const draft = await readTrackLedger(store, run);
    assert.equal(draft.status, 'review_pending');
    assert.equal(Object.hasOwn(draft, 'claim'), false);
    assert.deepEqual(await manualAttempts(store, next.id), []);
    assert.equal((await portalJournal(lab, run)).requests, 0);
    for (const pending of manual) await assert.rejects(lstat(acceptance(lab, pending)), { code: 'ENOENT' });
    await paused.release();
    const settled = await paused.execute;
    assert.deepEqual(settled.jobs.map(job => [job.status, job.reason]),
      [['needs_attention', 'submission_blocked'], ['needs_attention', 'submission_blocked']]);
    for (const item of manual) {
      await assert.rejects(lstat(acceptance(lab, item)), { code: 'ENOENT' });
      await qa('cleanup', '--run-id', item.runId);
    }
    workspace = await restart();
    await clickCompanionNav(page, 'Submission lab');
    assert.equal((await workspace.request(api)).trackSession.runs.find(item => item.jobId === next.id).runId, run.runId);
    assert.deepEqual(await readTrackLedger(store, run), draft);
    await outcome(page, next).getByText(manualNotice, { exact: true }).waitFor({ state: 'hidden' });
    assert.equal((await portalJournal(lab, run)).requests, 0);
    continueTrack.resolve();
    await formStatus(form, submittedNotice);
    await outcome(page, next).getByText('Submitted', { exact: true }).waitFor();
    assert.equal((await portalJournal(lab, run)).requests, 1);
    assert.equal((await portalJournal(lab, expired.run)).requests, 0);
    assert.equal((await readTrackLedger(store, run)).status, 'confirmed_submitted');
    assert.deepEqual(await manualAttempts(store, next.id), []);

    await workspace.request(api + '/end', { mode: 'track' });
    await page.reload();
    const changed = await openTrack(first, async form => {
      await form.route('**/__qa/track-auto/activate', async route => {
        await form.getByLabel('Phone number').fill('602-555-0143');
        await route.continue();
      }, { times: 1 });
    });
    await formStatus(changed.form, 'The draft or attachment changed after Review.');
    await outcome(page, first).getByText('The draft or résumé changed after Review.', { exact: true }).waitFor();
    assert.equal((await portalJournal(lab, changed.run)).requests, 0);
  } finally {
    await paused?.release();
    await paused?.execute.catch(() => {});
    continueTrack.resolve();
    for (const form of forms) await form.close();
    for (const item of manual) await qa('cleanup', '--run-id', item.runId);
  }
}
