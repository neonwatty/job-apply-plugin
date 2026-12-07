import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { portalJournal, standaloneFictionalReview } from './track_auto_portal_support.mjs';

const execute = promisify(execFile);
const api = '/api/submission-lab';
const acceptance = (lab, run) => join(lab, run.runId, 'synthetic-portal-acceptance.json');
const receiptLog = (lab, run) => join(lab, run.runId, 'store', 'auto-submit', 'receipts.jsonl');
const corruptLog = '{"schemaVersion":1,"receiptId":"interrupted';
const submitted = page => page.getByRole('status').filter({ hasText: 'Fictional application submitted.' }).waitFor();

function ordinaryQa(buildRoot, lab, preload) {
  const env = { ...process.env, JOB_APPLY_QA_RUNS_ROOT: lab };
  delete env.JOB_APPLY_QA_TRACK_STORE;
  delete env.JOB_APPLY_STORE_DIR;
  if (preload) env.NODE_OPTIONS = [env.NODE_OPTIONS, '--import=' + pathToFileURL(preload).href].filter(Boolean).join(' ');
  return async (...args) => {
    const result = await execute(process.execPath, [join(buildRoot, 'runtime/cli/native-qa-replay.js'), ...args],
      { cwd: buildRoot, env, timeout: 25000 });
    return JSON.parse(result.stdout);
  };
}

async function waitForFile(path) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await lstat(path).then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    })) return;
    await delay(25);
  }
  throw new Error('The fictional manual authorization did not reach the test barrier.');
}

export async function proveManualScopeRace({ buildRoot, lab, store, page, first, openTrack, restartAndEnable }) {
  const preload = join(dirname(lab), 'pause-manual-authorize.mjs');
  const entered = join(dirname(lab), 'manual-authorize-entered');
  const release = join(dirname(lab), 'manual-authorize-release');
  const policy = pathToFileURL(join(buildRoot, 'runtime/final-action-policy/service.js')).href;
  await writeFile(preload, `
    import { lstat, writeFile } from 'node:fs/promises';
    import { setTimeout } from 'node:timers/promises';
    import { FinalActionPolicyService } from ${JSON.stringify(policy)};
    const authorize = FinalActionPolicyService.prototype.authorize;
    FinalActionPolicyService.prototype.authorize = async function (...args) {
      await writeFile(${JSON.stringify(entered)}, '', { mode: 0o600 });
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        if (await lstat(${JSON.stringify(release)}).then(() => true, e => {
          if (e.code === 'ENOENT') return false;
          throw e;
        })) return authorize.apply(this, args);
        await setTimeout(25);
      }
      throw new Error('The fictional manual authorization was not released.');
    };
  `, { mode: 0o600 });
  const qa = ordinaryQa(buildRoot, lab, preload);
  const form = await page.context().newPage();
  const manual = await standaloneFictionalReview(form, qa, lab, first.id);
  const submit = qa('submission-submit', '--run-id', manual.runId, '--review', manual.reviewRevision);
  void submit.catch(() => {});
  let track;
  try {
    await waitForFile(entered);
    track = await openTrack(first);
    assert.equal((await portalJournal(lab, track.run)).requests, 0);
    await writeFile(release, '', { mode: 0o600 });
    assert.deepEqual(await submit, { status: 'blocked', reason: 'track_application_exists' });
    assert.deepEqual(await qa('submission-status', '--run-id', manual.runId),
      { status: 'blocked', reason: 'track_application_exists' });
    await assert.rejects(lstat(acceptance(lab, manual)), { code: 'ENOENT' });
  } finally {
    await writeFile(release, '', { mode: 0o600 });
    await submit.catch(() => {});
    await form.close();
    await qa('cleanup', '--run-id', manual.runId);
  }
  const ledger = JSON.parse(await readFile(join(store, 'live-submissions.json'), 'utf8'))['fixture-track-auto'];
  assert.ok(!ledger.manualAttempts?.some(attempt => attempt.jobId === first.id));
  await restartAndEnable();
  await submitted(track.form);
  assert.equal((await portalJournal(lab, track.run)).requests, 1);
}

async function corruptReceipts(lab, run) {
  const path = receiptLog(lab, run);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, corruptLog, { mode: 0o600 });
}

export async function assertReplayStopped(url) {
  await assert.rejects(fetch(url, { signal: AbortSignal.timeout(2000) }), error => error.cause?.code === 'ECONNREFUSED');
}

async function assertRetained(lab, run, signedEvidence) {
  assert.deepEqual(await readFile(acceptance(lab, run)), signedEvidence);
  assert.equal(await readFile(receiptLog(lab, run), 'utf8'), corruptLog);
  const tombstone = JSON.parse(await readFile(join(lab, run.runId, 'tombstone.json'), 'utf8'));
  assert.match(tombstone.manualEvidence.applicationRef, /^application:/);
  await assertReplayStopped(run.url);
}

export async function proveReceiptLogRecovery({ buildRoot, lab, page, workspace, first, later, unrelated,
  prepareManual, submitManual, ownerUrls }) {
  await clickCompanionNav(page, 'Submission lab');
  const { run } = await prepareManual(first);
  await corruptReceipts(lab, run);
  await page.getByRole('button', { name: 'Approve and submit', exact: true }).click();
  await page.getByRole('region', { name: 'Batch outcomes', exact: true }).getByText('Submission uncertain', { exact: true }).waitFor();
  const firstEvidence = await readFile(acceptance(lab, run));
  assert.ok(JSON.parse(firstEvidence).proof);
  await page.getByRole('button', { name: 'End lab session', exact: true }).click();
  await page.getByRole('region', { name: 'Batch outcomes', exact: true }).waitFor({ state: 'hidden' });
  assert.equal((await workspace.request(api)).manualSession, null);
  await assertRetained(lab, run, firstEvidence);
  const before = (await readdir(lab)).sort();
  await assert.rejects(workspace.request(api + '/start-track-auto', { jobIds: [first.id] }), /unresolved manual send/);
  assert.deepEqual((await readdir(lab)).sort(), before);
  await submitManual(unrelated);

  const qa = ordinaryQa(buildRoot, lab);
  const form = await page.context().newPage();
  const manual = await standaloneFictionalReview(form, qa, lab, later.id);
  ownerUrls.push(manual.url);
  try {
    await corruptReceipts(lab, manual);
    const result = await qa('submission-submit', '--run-id', manual.runId, '--review', manual.reviewRevision);
    assert.equal(result.status, 'submission_uncertain');
    const signed = await readFile(acceptance(lab, manual));
    assert.ok(JSON.parse(signed).proof);
    assert.equal((await qa('submission-submit', '--run-id', manual.runId, '--review', manual.reviewRevision)).status, 'submission_uncertain');
    assert.deepEqual(await readFile(acceptance(lab, manual)), signed);
    const resultOne = await qa('cleanup', '--run-id', manual.runId);
    assert.deepEqual(await qa('cleanup', '--run-id', manual.runId), resultOne);
    await assertRetained(lab, manual, signed);
  } finally { await form.close(); }

  // Leave an owned standalone replay open to exercise the final disposable owner's lease cleanup.
  const owned = await qa('prepare', '--fixture', 'greenhouse-single-page-2026-08-v1',
    '--scenario', 'greenhouse-complete-profile', '--mode', 'submit_after_approval', '--job', later.id);
  ownerUrls.push(owned.url);
  assert.equal((await fetch(owned.url)).status, 200);
}

export async function proveTrackSettingsReadOrder(page, workspace, toggle, save) {
  const path = '**/api/submission-lab';
  for (const oldValue of [false, true]) {
    const caught = Promise.withResolvers(), release = Promise.withResolvers(), served = Promise.withResolvers();
    const hold = async route => {
      try {
        const response = await route.fetch();
        assert.equal((await response.json()).trackAuto.enabled, oldValue);
        caught.resolve();
        await release.promise;
        await route.fulfill({ response });
        served.resolve();
      } catch (error) { caught.reject(error); served.reject(error); }
    };
    await page.route(path, hold, { times: 1 });
    try {
      await page.evaluate(offset => {
        const now = Date.now, later = now() + offset;
        Date.now = () => later;
        try { window.dispatchEvent(new Event('focus')); } finally { Date.now = now; }
      }, oldValue ? 360_000 : 180_000);
      await caught.promise;
      await save(() => toggle.click());
      await toggle.and(page.locator(oldValue ? ':not(:checked)' : ':checked')).waitFor();
      release.resolve();
      await served.promise;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal((await workspace.request(api)).trackAuto.enabled, !oldValue);
      assert.equal(await toggle.isChecked(), !oldValue);
    } finally {
      release.resolve();
      await page.unroute(path, hold);
    }
  }
}
