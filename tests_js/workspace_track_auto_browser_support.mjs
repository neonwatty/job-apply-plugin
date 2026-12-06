import assert from 'node:assert/strict';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { initializeJobsFixture } from '../runtime/store/native-jobs.js';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { portalJournal, verifyPortalRun } from './track_auto_portal_support.mjs';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { spawnOwnedCompanion } from './workspace_next_process_support.mjs';

const api = '/api/submission-lab';
const firstJob = { id: 'greenhouse-demo', role: 'Synthetic Greenhouse application' };
const nextJob = { id: 'sample-ml-engineer', role: 'ML Engineer' };

async function boot(buildRoot, store, lab, lock, fault) {
  const launcher = await spawnOwnedCompanion(buildRoot, store, ['--writer', 'native-fixture', '--native-lock', lock], {
    leaseArtifact: lock, env: {
      PATH: '', JOB_APPLY_QA_PERSISTENT_LAB_ROOT: lab, JOB_APPLY_QA_TRACK_PORTAL_FAULT: fault ?? '',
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
  const run = (await workspace.request(api)).session.runs.find(row => row.jobId === job.id);
  return { form, run };
}

async function runScenario(buildRoot, browser, { fault, revokeScope = false } = {}) {
  const fixture = await nativeFixture();
  const root = await realpath(fixture.root), store = join(root, 'store'), lab = join(root, 'lab');
  let workspace;
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const count = async run => (await portalJournal(lab, run)).requests;
  const jobStatus = async id => JSON.parse(await readFile(join(store, 'jobs.json'), 'utf8')).jobs[id].status;
  async function restart() {
    const previous = workspace;
    await previous.stop();
    workspace = await boot(buildRoot, store, lab, fixture.receipt.artifact);
    assert.notEqual(workspace.pid, previous.pid);
    await page.goto(workspace.url);
    await clickCompanionNav(page, 'Settings');
  }
  try {
    await mkdir(lab, { mode: 0o700 });
    await initializeJobsFixture(store);
    workspace = await boot(buildRoot, store, lab, fixture.receipt.artifact, fault);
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
      const later = await openPrepared(page, workspace, nextJob);
      await status(later.form, 'Fictional application submitted.');
      await rowFor(page, nextJob).getByText('Submitted', { exact: true }).waitFor();
      assert.equal(await count(later.run), 1);
      assert.equal(await jobStatus(nextJob.id), 'applied');
      assert.equal((await workspace.request(api)).trackAuto.generation, selectedScope.generation + 1);
    } else {
      await status(first.form, 'Verify submission status.');
      const accepted = await portalJournal(lab, first.run);
      assert.equal(accepted.requests, 1);
      assert.ok(accepted.accepted.confirmation);
      await page.getByRole('button', { name: 'End lab session', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Verify submission status before ending the lab session.' }).waitFor();
      assert.deepEqual(await portalJournal(lab, first.run), accepted);
      assert.equal((await workspace.request(api)).session.runs[0].runId, first.run.runId);
      await restart();
      await field(page, engineering).waitFor();
      assert.equal(await autoSwitch(page).isChecked(), true);
      await clickCompanionNav(page, 'Submission lab');
      const uncertain = rowFor(page, firstJob);
      await uncertain.getByText('Verify submission status', { exact: true }).waitFor();
      assert.equal(await uncertain.getByText('Receipt', { exact: true }).count(), 0);
      assert.equal(await jobStatus(firstJob.id), 'awaiting_review');
      assert.deepEqual(await portalJournal(lab, first.run), accepted);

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

      // The private fixture route looks up the exact accepted attempt without another submission.
      const verified = await verifyPortalRun(lab, first.run);
      assert.match(verified.receiptId, /^receipt:[a-f0-9]{64}$/);
      await status(next.form, 'Fictional application submitted.');
      await uncertain.getByText('Submitted', { exact: true }).waitFor();
      assert.equal(await jobStatus(firstJob.id), 'applied');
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
    await workspace?.request(api + '/end', {}).catch(() => {});
    await workspace?.stop();
    await fixture.cleanup();
  }
}

export async function trackAutoCompanionBrowser(buildRoot) {
  const browser = await chromium.launch({ headless: true });
  try {
    await runScenario(buildRoot, browser);
    await runScenario(buildRoot, browser, { fault: 'drop_reply' });
    await runScenario(buildRoot, browser, { revokeScope: true });
    return { waitingBeforeOptIn: 0, waitingAfterOptIn: 1, later: 1, approvals: 0,
      acceptedWithLostReply: 1, endPreservedAcceptedAttempt: true, nextWhileHeld: 0, originalAfterVerification: 1,
      nextAfterVerification: 1, finalRequestsAfterRevocation: 0, laterRequestsAfterRevocation: 0 };
  } finally { await browser.close(); }
}
