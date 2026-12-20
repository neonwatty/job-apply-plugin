import assert from 'node:assert/strict';
import { lstat, mkdir, readFile, readdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { stopOwnedTrackFixture } from '../runtime/qa-replay/track-auto-lifetime.js';
import { initializeJobsFixture } from '../runtime/store/native-jobs.js';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { portalJournal, standaloneFictionalReview, verifyPortalRun } from './track_auto_portal_support.mjs';
import { assertReplayStopped, assertRetained, corruptReceipts, ordinaryQa, proveManualCleanupOrder, proveManualRevocation, proveManualScopeRace, proveReceiptLogRecovery,
  proveTrackSettingsReadOrder, writeManualClaimPause } from './workspace_track_auto_failure_support.mjs';
import { proveManualDeadlinesAndRetirement, writeManualClockPreload } from './workspace_track_auto_manual_lifecycle_support.mjs';
import { proveClaimRecovery, proveUnusedTicketAndManualReservation } from './workspace_track_auto_ticket_support.mjs';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { spawnOwnedCompanion } from './workspace_next_process_support.mjs';

const api = '/api/submission-lab';
const firstJob = { id: 'greenhouse-demo', role: 'Synthetic Greenhouse application' };
const manualJob = { id: 'sample-forward-deployed-engineer', role: 'Forward Deployed Engineer' };
const nextJob = { id: 'sample-ml-engineer', role: 'ML Engineer' };

async function boot(buildRoot, store, lab, lock, fault, preload) {
  const launcher = await spawnOwnedCompanion(buildRoot, store, ['--writer', 'native-fixture', '--native-lock', lock], {
    leaseArtifact: lock, env: {
      PATH: '', JOB_APPLY_QA_PERSISTENT_LAB_ROOT: lab, JOB_APPLY_QA_TRACK_PORTAL_FAULT: fault ?? '',
      ...(preload ? { NODE_OPTIONS: [process.env.NODE_OPTIONS, '--import=' + pathToFileURL(preload).href].filter(Boolean).join(' ') } : {}),
    },
  });
  const lines = createInterface({ input: launcher.child.stdout });
  let errors = '';
  launcher.child.stderr.on('data', data => { errors += data; });
  try {
    const startup = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Track Companion startup timed out: ${errors}`)), 20000);
      lines.once('line', line => {
        clearTimeout(timer);
        try { resolve(JSON.parse(line)); } catch (error) { reject(error); }
      });
      launcher.child.once('exit', () => { clearTimeout(timer); reject(new Error(`Track Companion stopped: ${errors}`)); });
    });
    const token = new URLSearchParams(new URL(startup.url).hash.slice(1)).get('token');
    async function request(path, body) {
      const headers = { Authorization: `Bearer ${token}` };
      if (body) Object.assign(headers, { Origin: startup.origin, 'Content-Type': 'application/json' });
      const response = await fetch(startup.origin + path, {
        signal: AbortSignal.timeout(35_000),
        headers, method: body ? 'POST' : 'GET', ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const result = await response.json();
      assert.ok(response.ok, JSON.stringify(result));
      return result;
    }
    return { ...startup, request, pid: launcher.child.pid, stop: launcher.stop };
  } catch (error) {
    await launcher.stop();
    throw error;
  } finally { lines.close(); }
}

const autoSwitch = page => page.getByRole('switch', { name: 'Auto-submit', exact: true });
const field = (page, name) => page.getByRole('checkbox', { name, exact: true });
const report = page => page.getByRole('region', { name: 'Track Auto-submit outcomes' });
const rowFor = (page, job) => report(page).getByRole('listitem').filter({ hasText: job.role });
const status = (form, text) => form.getByRole('status').filter({ hasText: text }).waitFor();
async function saveSetting(page, action) {
  await Promise.all([page.waitForResponse(response => response.url().endsWith(api + '/set-track-auto') && response.ok()), action()]);
}

async function openPrepared(page, workspace, job, beforeReview) {
  await clickCompanionNav(page, 'Submission lab');
  assert.equal(await autoSwitch(page).count(), 0);
  await page.getByRole('checkbox', { name: new RegExp(job.role) }).check();
  await page.getByRole('button', { name: 'Prepare Track test applications' }).click();
  const [form] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: `Open test form for ${job.role}`, exact: true }).click(),
  ]);
  assert.match(form.url(), /^http:\/\/127\.0\.0\.1:\d+\/$/);
  await beforeReview?.(form);
  await form.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await status(form, 'Fictional answers and résumé loaded.');
  await form.getByRole('button', { name: 'Continue', exact: true }).click();
  await form.getByRole('heading', { name: 'Review application', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Approve and submit', exact: true }).count(), 0);
  const run = (await workspace.request(api)).trackSession.runs.find(row => row.jobId === job.id);
  return { form, run };
}

async function prepareManualBatch(page, workspace, lab, job) {
  const mode = page.getByRole('switch', { name: 'Submit after approval', exact: true });
  await mode.waitFor();
  if (!await mode.isChecked()) {
    await page.getByText(/Manual test applications stop at Review.*separate Auto-submit setting/).waitFor();
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith(api + '/set-approval') && response.ok()),
      mode.click(),
    ]);
  }
  await page.getByRole('checkbox', { name: new RegExp(job.role) }).check();
  await page.getByRole('button', { name: 'Prepare test applications', exact: true }).click();
  const [form] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: `Open test form for ${job.role}`, exact: true }).click(),
  ]);
  await form.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await status(form, 'Fictional answers and résumé loaded.');
  await form.getByRole('button', { name: 'Continue', exact: true }).click();
  await form.getByRole('heading', { name: 'Review application', exact: true }).waitFor();
  const [previewResponse] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith(api + '/preview') && response.ok()),
    page.getByRole('button', { name: 'Review batch', exact: true }).click(),
  ]);
  await page.getByRole('region', { name: 'Approval preview', exact: true }).waitFor();
  const preview = await previewResponse.json();
  const { manualSession } = await workspace.request(api);
  const [run] = manualSession.runs;
  const acceptance = join(lab, run.runId, 'synthetic-portal-acceptance.json');
  await assert.rejects(workspace.request(api + '/execute', { batchId: preview.batchId }), /synthetic batch approval is required/);
  await assert.rejects(lstat(acceptance), { code: 'ENOENT' });
  return { preview, run, acceptance };
}

async function submitManualBatch(page, workspace, lab, job) {
  const { acceptance } = await prepareManualBatch(page, workspace, lab, job);
  await page.getByRole('button', { name: 'Approve and submit', exact: true }).click();
  await page.getByRole('region', { name: 'Batch outcomes', exact: true }).getByText('Submitted', { exact: true }).waitFor();
  const { report: outcome } = await workspace.request(api);
  assert.equal(outcome.jobs.length, 1);
  assert.equal(outcome.jobs[0].jobId, job.id);
  assert.match(outcome.jobs[0].receiptId, /^receipt:/);
  assert.ok(JSON.parse(await readFile(acceptance, 'utf8')).claimId);
  await workspace.request(api + '/end', { mode: 'manual' });
  await page.getByRole('button', { name: 'Refresh status', exact: true }).click();
  await page.getByRole('region', { name: 'Batch outcomes', exact: true }).waitFor({ state: 'hidden' });
}

async function editNotesAndPriority(page) {
  const notes = 'Fictional notes saved during the verification hold.';
  await clickCompanionNav(page, 'Jobs');
  await page.getByRole('button', { name: new RegExp(firstJob.role) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Edit job', exact: true }).click();
  await dialog.getByLabel('Notes', { exact: true }).fill(notes);
  await dialog.getByLabel('Priority', { exact: true }).fill('4');
  await dialog.getByRole('button', { name: 'Save job', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await clickCompanionNav(page, 'Submission lab');
  return notes;
}

async function runScenario(buildRoot, browser, { fault, revokeScope = false, earlyFailure = false, manualFirst = false,
  retainedUncertain = false, standaloneBoundary = false, scopeRace = false, receiptFailure = false, settingsRace = false,
  cleanupOrder = false, revokeManual = false, manualDeadlines = false, ticketAndReservation = false } = {}) {
  const fixture = await nativeFixture();
  const root = await realpath(fixture.root), store = join(root, 'store'), lab = join(root, 'lab');
  let workspace;
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const count = async run => (await portalJournal(lab, run)).requests;
  const storedJob = async id => JSON.parse(await readFile(join(store, 'jobs.json'), 'utf8')).jobs[id];
  const jobStatus = async id => (await storedJob(id)).status;
  let labReady = false;
  const ownerUrls = [];
  async function restart() {
    const previous = workspace;
    await previous.stop();
    workspace = await boot(buildRoot, store, lab, fixture.receipt.artifact);
    assert.notEqual(workspace.pid, previous.pid);
    await page.goto(workspace.url);
    await clickCompanionNav(page, 'Settings');
    return workspace;
  }
  try {
    await mkdir(lab, { mode: 0o700 });
    labReady = true;
    await initializeJobsFixture(store);
    const claimPause = revokeManual ? await writeManualClaimPause(buildRoot, root) : null;
    const clock = manualDeadlines ? await writeManualClockPreload(buildRoot, root) : null;
    workspace = await boot(buildRoot, store, lab, fixture.receipt.artifact, fault, claimPause?.preload ?? clock?.preload);
    const engineering = 'Fictional Engineering', fieldEngineering = 'Fictional Field Engineering';
    const track = await workspace.request('/api/job-tracks', { name: engineering });
    const fieldTrack = await workspace.request('/api/job-tracks', { name: fieldEngineering });
    const initialProfile = await readFile(join(store, 'profile.json'));
    await page.goto(workspace.url);
    await clickCompanionNav(page, 'Settings');
    await field(page, engineering).waitFor();
    assert.equal(await autoSwitch(page).count(), 1);
    assert.equal(await autoSwitch(page).isChecked(), false);
    assert.match(await autoSwitch(page).getAttribute('aria-describedby'), /track-auto-description/);
    await page.getByText(/eligible drafts already waiting .* later eligible jobs/).waitFor();
    await saveSetting(page, () => field(page, engineering).click());
    const selectedScope = (await workspace.request(api)).trackAuto;
    assert.equal(selectedScope.enabled, false);
    assert.deepEqual(selectedScope.trackIds, [track.id]);

    if (ticketAndReservation) {
      await proveUnusedTicketAndManualReservation({ buildRoot, lab, store, page, jobs: [firstJob, nextJob], restart,
        enable: () => saveSetting(page, () => autoSwitch(page).click()),
        openTrack: (job, route) => openPrepared(page, workspace, job, route) });
      return;
    }
    if (cleanupOrder) {
      await proveManualCleanupOrder({ buildRoot, lab, store, page, jobs: [firstJob, nextJob] });
      return;
    }
    if (claimPause) {
      await proveManualRevocation({ buildRoot, lab, store, page, workspace, jobs: [firstJob, nextJob], marker: claimPause.marker,
        prepareManual: job => prepareManualBatch(page, workspace, lab, job),
        submitManual: job => submitManualBatch(page, workspace, lab, job) });
      return;
    }
    if (clock) {
      await proveManualDeadlinesAndRetirement({ buildRoot, lab, store, page, workspace, clock, jobs: [firstJob, nextJob],
        prepareManual: job => prepareManualBatch(page, workspace, lab, job),
        submitManual: job => submitManualBatch(page, workspace, lab, job) });
      return;
    }
    if (settingsRace) {
      await proveTrackSettingsReadOrder(page, workspace, autoSwitch(page), action => saveSetting(page, action));
      return;
    }
    if (scopeRace) {
      await proveManualScopeRace({ buildRoot, lab, store, page, first: firstJob,
        openTrack: job => openPrepared(page, workspace, job),
        restartAndEnable: async () => {
          await restart();
          await field(page, engineering).waitFor();
          await saveSetting(page, () => autoSwitch(page).click());
        } });
      return;
    }
    if (receiptFailure) {
      await proveReceiptLogRecovery({ buildRoot, lab, page, workspace, first: firstJob, later: nextJob, unrelated: manualJob,
        prepareManual: job => prepareManualBatch(page, workspace, lab, job),
        submitManual: job => submitManualBatch(page, workspace, lab, job), ownerUrls });
      return;
    }
    if (manualFirst || retainedUncertain || standaloneBoundary) {
      const qa = ordinaryQa(buildRoot, lab);
      if (standaloneBoundary) {
        const form = await context.newPage();
        const manual = await standaloneFictionalReview(form, qa, lab, firstJob.id);
        try {
          const result = await qa('submission-submit', '--run-id', manual.runId, '--review', manual.reviewRevision);
          assert.equal(result.status, 'confirmed_submitted');
          assert.ok(JSON.parse(await readFile(join(lab, manual.runId, 'synthetic-portal-acceptance.json'), 'utf8')).claimId);
          assert.equal((await readdir(lab)).filter(name => name.startsWith('qa-batch-')).length, 0);
        } finally {
          await form.close();
          await qa('cleanup', '--run-id', manual.runId);
        }
        assert.equal((await lstat(join(lab, manual.runId, 'synthetic-portal-acceptance.json'))).size, 0);
      } else {
        await clickCompanionNav(page, 'Submission lab');
        if (retainedUncertain) {
          const { preview, run, acceptance } = await prepareManualBatch(page, workspace, lab, firstJob);
          await corruptReceipts(lab, run);
          await page.getByRole('button', { name: 'Approve and submit', exact: true }).click();
          await page.getByRole('region', { name: 'Batch outcomes', exact: true }).getByText('Submission uncertain').waitFor();
          const signed = await readFile(acceptance);
          assert.ok(JSON.parse(signed).claimId);
          await qa('cleanup', '--run-id', run.runId);
          await assertRetained(lab, run, signed);
          await assert.rejects(lstat(join(lab, preview.batchId, run.runId + '.retired.json')), { code: 'ENOENT' });
          assert.equal((await workspace.request(api)).report.jobs[0].status, 'submission_uncertain');
          await workspace.request(api + '/end', { mode: 'manual' });
        } else await submitManualBatch(page, workspace, lab, firstJob);
      }
      assert.equal((await workspace.request(api)).manualSession, null);
      await restart();
      await field(page, engineering).waitFor();
      assert.equal(await field(page, engineering).isChecked(), true);
      assert.equal(await autoSwitch(page).isChecked(), false);
      await saveSetting(page, () => autoSwitch(page).click());
      await clickCompanionNav(page, 'Submission lab');
      const before = (await readdir(lab)).sort();
      const duplicate = page.getByRole('checkbox', { name: new RegExp(firstJob.role) });
      await duplicate.check();
      await page.getByRole('button', { name: 'Prepare Track test applications' }).click();
      await page.getByRole('alert').filter({ hasText: 'A selected job already has a manual submission' }).waitFor();
      const after = await workspace.request(api);
      assert.equal(after.trackSession, null);
      assert.deepEqual(after.trackAuto.jobs, []);
      assert.deepEqual((await readdir(lab)).sort(), before);
      await duplicate.uncheck();

      const eligible = await openPrepared(page, workspace, nextJob);
      await status(eligible.form, 'Fictional application submitted.');
      assert.equal(await count(eligible.run), 1);
      assert.equal(await jobStatus(nextJob.id), 'applied');
      if (standaloneBoundary) {
        await workspace.request(api + '/end', { mode: 'track' });
        await restart();
        assert.equal((await workspace.request(api)).trackSession, null);
        const form = await context.newPage();
        const alternate = await standaloneFictionalReview(form, qa, lab, nextJob.id);
        try {
          const result = await qa('submission-submit', '--run-id', alternate.runId, '--review', alternate.reviewRevision);
          assert.deepEqual(result, { status: 'blocked', reason: 'track_application_exists' });
          await assert.rejects(lstat(join(lab, alternate.runId, 'synthetic-portal-acceptance.json')), { code: 'ENOENT' });
        } finally {
          await form.close();
          await qa('cleanup', '--run-id', alternate.runId);
        }
      }
      return;
    }

    if (revokeScope) {
      await saveSetting(page, () => field(page, fieldEngineering).click());
      await saveSetting(page, () => autoSwitch(page).click());
      assert.deepEqual((await workspace.request(api)).trackAuto.trackIds.sort(), [track.id, fieldTrack.id].sort());
      await clickCompanionNav(page, 'Automation');
      const tracks = page.getByRole('region', { name: 'Job Tracks' });
      await tracks.getByLabel('Track', { exact: true }).selectOption(fieldTrack.id);
      await tracks.getByRole('checkbox', { name: 'Track enabled', exact: true }).uncheck();
      const [savedTrack] = await Promise.all([
        page.waitForResponse(response => response.url().endsWith('/api/job-tracks/' + fieldTrack.id) && response.ok()),
        tracks.getByRole('button', { name: 'Save track', exact: true }).click(),
      ]);
      assert.equal((await savedTrack.json()).enabled, false);
      await page.reload();
      await clickCompanionNav(page, 'Settings');
      await field(page, engineering).waitFor();
      assert.equal(await field(page, fieldEngineering).count(), 0);
      const release = Promise.withResolvers();
      let issued;
      try {
        const draft = await openPrepared(page, workspace, firstJob, async form => {
          issued = form.waitForRequest('**/__qa/track-auto/activate', { timeout: 10000 });
          await form.route('**/__qa/track-auto/activate', async route => {
            await release.promise;
            await route.continue();
          }, { times: 1 });
        });
        await issued;
        assert.equal(await count(draft.run), 0);
        await clickCompanionNav(page, 'Settings');
        await field(page, engineering).waitFor();
        assert.equal(await field(page, fieldEngineering).count(), 0);
        assert.equal(await autoSwitch(page).isChecked(), true);
        await saveSetting(page, () => autoSwitch(page).click());
        const revoked = (await workspace.request(api)).trackAuto;
        assert.equal(revoked.enabled, false);
        assert.deepEqual(revoked.trackIds, [track.id]);
        release.resolve();
        await status(draft.form, 'The Auto-submit setting, Job Track, or job changed.');
        assert.equal(await count(draft.run), 0);
        const later = await openPrepared(page, workspace, nextJob);
        await status(later.form, 'Auto-submit is off.');
        assert.equal(await count(later.run), 0);
        assert.equal(await jobStatus(firstJob.id), 'awaiting_review');
        assert.equal(await jobStatus(nextJob.id), 'awaiting_review');
        return;
      } finally { release.resolve(); }
    }

    if (fault) await saveSetting(page, () => autoSwitch(page).click());
    const first = await openPrepared(page, workspace, firstJob);
    if (!fault) {
      await status(first.form, 'Auto-submit is off.');
      assert.equal(await count(first.run), 0);
      assert.equal(await jobStatus(firstJob.id), 'awaiting_review');
      await restart();
      assert.equal(await field(page, engineering).isChecked(), true);
      assert.equal(await autoSwitch(page).isChecked(), false);
      // This is the sole opt-in. The waiting browser draft stays open through the Companion restart.
      await saveSetting(page, () => autoSwitch(page).click());
      await status(first.form, 'Fictional application submitted.');
      assert.equal(await count(first.run), 1);
      assert.equal(await jobStatus(firstJob.id), 'applied');
      await restart();
      await field(page, engineering).waitFor();
      assert.equal(await autoSwitch(page).isChecked(), true);
      assert.equal(await field(page, engineering).isChecked(), true);
      const later = await proveClaimRecovery(lab, beforeReview => openPrepared(page, workspace, nextJob, beforeReview));
      await status(later.form, 'Fictional application submitted.');
      await rowFor(page, nextJob).getByText('Submitted', { exact: true }).waitFor();
      assert.equal(await count(later.run), 1);
      assert.match((await workspace.request(api)).trackAuto.jobs.find(job => job.runId === later.run.runId).receiptId, /^receipt:/);
      assert.equal(await jobStatus(nextJob.id), 'applied');
      assert.equal((await workspace.request(api)).trackAuto.generation, selectedScope.generation + 1);
    } else {
      await status(first.form, 'Verify submission status.');
      const accepted = await portalJournal(lab, first.run);
      assert.equal(accepted.requests, 1);
      assert.ok(accepted.accepted.confirmation);
      if (earlyFailure) throw new Error('Intentional fixture test failure before End');
      await page.getByRole('button', { name: 'End lab session', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Verify submission status before ending the lab session.' }).waitFor();
      assert.deepEqual(await portalJournal(lab, first.run), accepted);
      assert.equal((await workspace.request(api)).trackSession.runs[0].runId, first.run.runId);
      await restart();
      await field(page, engineering).waitFor();
      assert.equal(await autoSwitch(page).isChecked(), true);
      await clickCompanionNav(page, 'Submission lab');
      const uncertain = rowFor(page, firstJob);
      await uncertain.getByText('Verify submission status', { exact: true }).waitFor();
      assert.equal(await uncertain.getByText('Receipt', { exact: true }).count(), 0);
      assert.equal(await jobStatus(firstJob.id), 'awaiting_review');
      assert.deepEqual(await portalJournal(lab, first.run), accepted);
      await assert.rejects(workspace.request(api + '/start', { jobIds: [firstJob.id] }), /already has a Track Auto-submit/);
      await submitManualBatch(page, workspace, lab, manualJob);
      assert.equal(await count(first.run), 1);
      await uncertain.getByText('Verify submission status', { exact: true }).waitFor();

      const next = await openPrepared(page, workspace, nextJob);
      await status(next.form, 'Verify the previous submission before continuing.');
      assert.equal(await count(next.run), 0);
      await clickCompanionNav(page, 'Settings');
      await saveSetting(page, () => autoSwitch(page).click());
      await saveSetting(page, () => autoSwitch(page).click());
      await restart();
      await field(page, engineering).waitFor();
      assert.equal(await autoSwitch(page).isChecked(), true);
      await clickCompanionNav(page, 'Submission lab');
      await uncertain.getByText('Verify submission status', { exact: true }).waitFor();
      await rowFor(page, nextJob).getByText('Verify the previous submission before continuing.').waitFor();
      assert.equal(await count(first.run), 1);
      assert.equal(await count(next.run), 0);
      assert.equal(await jobStatus(firstJob.id), 'awaiting_review');

      const notes = await editNotesAndPriority(page);
      const edited = await storedJob(firstJob.id);
      assert.equal(edited.notes, notes);
      assert.equal(edited.priority, 4);
      // The private fixture route looks up the exact accepted attempt without another submission.
      const verified = await verifyPortalRun(lab, first.run);
      assert.match(verified.receiptId, /^receipt:[a-f0-9]{64}$/);
      await status(next.form, 'Fictional application submitted.');
      await uncertain.getByText('Submitted', { exact: true }).waitFor();
      const applied = await storedJob(firstJob.id);
      assert.equal(applied.status, 'applied');
      assert.equal(applied.notes, notes);
      assert.equal(applied.priority, 4);
      assert.deepEqual(applied.provenance, edited.provenance);
      assert.equal(await count(first.run), 1);
      assert.equal(await count(next.run), 1);
      await page.getByRole('button', { name: 'End lab session', exact: true }).click();
      await report(page).waitFor({ state: 'hidden' });
      assert.equal((await workspace.request(api)).session, null);
    }
    assert.equal((await workspace.request(api)).report, null);
    assert.deepEqual(await readFile(join(store, 'profile.json')), initialProfile);
  } finally {
    await context.close();
    const owned = (await workspace?.request(api).catch(() => null))?.trackSession?.runs ?? [];
    await workspace?.stop();
    if (labReady) await stopOwnedTrackFixture(lab);
    for (const run of owned) await assert.rejects(fetch(run.url, { signal: AbortSignal.timeout(2000) }));
    for (const url of ownerUrls) await assertReplayStopped(url);
    await fixture.cleanup();
  }
}

export async function trackAutoCompanionBrowser(buildRoot) {
  const browser = await chromium.launch({ headless: true });
  try {
    const journeys = [
      {}, { fault: 'drop_reply' }, { revokeScope: true }, { manualFirst: true },
      { retainedUncertain: true }, { standaloneBoundary: true }, { scopeRace: true },
      { receiptFailure: true }, { settingsRace: true }, { cleanupOrder: true },
      { revokeManual: true }, { manualDeadlines: true }, { ticketAndReservation: true },
      { fault: 'drop_reply', earlyFailure: true },
    ];
    for (const options of journeys) {
      const name = options.earlyFailure ? 'earlyFailure' : options.fault ?? Object.keys(options)[0] ?? 'optIn';
      const start = performance.now();
      try {
        const result = runScenario(buildRoot, browser, options);
        if (options.earlyFailure) await assert.rejects(result, /Intentional fixture test failure before End/);
        else await result;
      } finally {
        console.log('Track journey', name, Math.round(performance.now() - start), 'ms');
      }
    }
    return { waitingBeforeOptIn: 0, waitingAfterOptIn: 1, later: 1, approvals: 0,
      acceptedWithLostReply: 1, endPreservedAcceptedAttempt: true, nextWhileHeld: 0, originalAfterVerification: 1,
      nextAfterVerification: 1, finalRequestsAfterRevocation: 0, laterRequestsAfterRevocation: 0,
      unrelatedManualAcceptances: 1, duplicateManualRequests: 0, notesAndPriorityPreserved: true, earlyFailureOwnerShutdown: true,
      manualFirstAccepted: 1, duplicateTrackRequestsAfterManualEndAndRestart: 0, unrelatedTrackRequestsAfterManualEndAndRestart: 1,
      unresolvedManualBatchDuplicateTrackRequests: 0, unrelatedTrackRequestsWithUnresolvedManualBatch: 1,
      standaloneManualAccepted: 1, duplicateTrackRequestsAfterStandaloneCleanup: 0,
      unrelatedTrackRequestsAfterStandaloneCleanup: 1, standaloneRequestsAfterTrackEnd: 0,
      racedManualRequests: 0, phantomManualHold: false, legitimateTrackRequestsAfterRace: 1,
      acceptedWithCorruptReceipt: 2, repeatRequestsAfterCorruptReceipt: 0, unrelatedManualControl: 1,
      detachedReplayStopped: true, staleSettingsResponsesRejected: 2,
      deniedReportRoundTrip: true, cleanupWinnerRequests: 0, sendWinnerRequests: 1, queuedReplayStopped: true,
      postClaimStopRequests: 0, postClaimOffRequests: 0, revokedJobsAcceptedInFreshManualRuns: 2,
      expiredAtStopReadRequests: 0, expiredAfterClaimRequests: 0, expiredLeaseRequests: 0, dispatchedBeforeDeadlineAccepted: 1,
      retiredBeforeClaimRequests: 0, freshAfterRetirementAccepted: 1, uncertainManualAcceptancesStillHeld: 1,
      unusedTicketPortalRequests: 0, unusedTicketRestartPaused: false, reservationConflictPortalRequests: 0,
      reservationConflictManualRequests: 0, sameTrackDraftAcceptedAfterManualRetirement: 1,
      firstClaimAbortedBeforeReplayRequests: 0, recoveredSameReviewAccepted: 1, changedTrackDraftRequests: 0 };
  } finally { await browser.close(); }
}
