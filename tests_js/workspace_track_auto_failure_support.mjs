import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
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

export { acceptance, assertRetained, corruptReceipts, manualAttempts, ordinaryQa, waitForFile };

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
    const evaluated = await qa('evaluate', '--run-id', manual.runId);
    assert.equal(evaluated.status, 'passed');
    assert.deepEqual(evaluated.submission, { status: 'blocked', reason: 'track_application_exists' });
    assert.deepEqual(JSON.parse(await readFile(join(lab, manual.runId, 'report.json'), 'utf8')), evaluated);
    assert.deepEqual(await qa('evaluate', '--run-id', manual.runId), evaluated);
    const cleaned = await qa('cleanup', '--run-id', manual.runId);
    assert.deepEqual(cleaned, { runId: manual.runId, state: 'completed', reportRetained: true });
    assert.deepEqual(JSON.parse(await readFile(join(lab, manual.runId, 'report.json'), 'utf8')), evaluated);
  } finally {
    await writeFile(release, '', { mode: 0o600 });
    await submit.catch(() => {});
    await form.close();
    await qa('cleanup', '--run-id', manual.runId);
  }
  assert.deepEqual(await manualAttempts(store, first.id), []);
  await restartAndEnable();
  await submitted(track.form);
  assert.equal((await portalJournal(lab, track.run)).requests, 1);
}

async function manualAttempts(store, jobId) {
  const ledger = JSON.parse(await readFile(join(store, 'live-submissions.json'), 'utf8'))['fixture-track-auto'];
  return ledger.manualAttempts?.filter(attempt => attempt.jobId === jobId) ?? [];
}

async function ownerSubmit(lab, run) {
  const { url, shutdownToken } = JSON.parse(await readFile(join(lab, run.runId, 'run.json'), 'utf8'));
  const response = await fetch(url + '/__qa/approved-submission/submit', {
    method: 'POST', headers: { 'X-QA-Run-Token': shutdownToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewRevision: run.reviewRevision }), signal: AbortSignal.timeout(8000),
  });
  return { code: response.status, body: await response.json() };
}

export async function proveManualCleanupOrder({ buildRoot, lab, store, page, jobs }) {
  const preload = join(dirname(lab), 'manual-lifecycle-preload.mjs');
  const shim = join(dirname(lab), 'manual-lifecycle-shim.mjs');
  const canonical = pathToFileURL(await realpath(join(buildRoot, 'runtime/store/exclusive-file-lock.js'))).href;
  const shimUrl = pathToFileURL(shim).href;
  const control = join(dirname(lab), 'manual-lifecycle-order');
  const loader = `
    export async function resolve(specifier, context, next) {
      const result = await next(specifier, context);
      return result.url === ${JSON.stringify(canonical)} && context.parentURL !== ${JSON.stringify(shimUrl)}
        ? { url: ${JSON.stringify(shimUrl)}, shortCircuit: true } : result;
    }
  `;
  await writeFile(preload, `
    import { register } from 'node:module';
    register(${JSON.stringify('data:text/javascript,' + encodeURIComponent(loader))}, import.meta.url);
  `, { mode: 0o600 });
  await writeFile(shim, `
    import { existsSync, readFileSync, writeFileSync } from 'node:fs';
    import { setTimeout } from 'node:timers/promises';
    import { withExclusiveFileLock as lock } from ${JSON.stringify(canonical)};
    const marker = ${JSON.stringify(control)};
    const actor = process.argv[1]?.endsWith('/server.js') ? 'send' : process.argv[2];
    export function withExclusiveFileLock(path, operation, options) {
      if (!path.endsWith('/.submission.lock') || !existsSync(marker)) return lock(path, operation, options);
      const winner = readFileSync(marker, 'utf8');
      const provider = { ...options.provider, tryLock(fd) {
        const acquired = options.provider.tryLock(fd);
        if (!acquired && actor !== winner && !existsSync(marker + '.queued'))
          writeFileSync(marker + '.queued', actor, { mode: 0o600 });
        return acquired;
      } };
      return lock(path, async signal => {
        if (actor === winner && !existsSync(marker + '.acquired')) {
          writeFileSync(marker + '.acquired', actor, { mode: 0o600 });
          const deadline = Date.now() + 10000;
          while (!existsSync(marker + '.release')) {
            if (Date.now() >= deadline) throw new Error('The winning lock was not released.');
            await setTimeout(10);
          }
        }
        return operation(signal);
      }, { ...options, provider });
    }
  `, { mode: 0o600 });

  const qa = ordinaryQa(buildRoot, lab, preload);
  for (const [winner, job] of [['cleanup', jobs[0]], ['send', jobs[1]]]) {
    const form = await page.context().newPage();
    const run = await standaloneFictionalReview(form, qa, lab, job.id);
    const send = () => ownerSubmit(lab, run);
    const cleanup = () => qa('cleanup', '--run-id', run.runId);
    let first, second;
    try {
      await writeFile(control, winner, { mode: 0o600 });
      first = (winner === 'cleanup' ? cleanup : send)();
      void first.catch(() => {});
      await waitForFile(control + '.acquired');
      second = (winner === 'cleanup' ? send : cleanup)();
      void second.catch(() => {});
      await waitForFile(control + '.queued');
      assert.equal(await readFile(control + '.queued', 'utf8'), winner === 'cleanup' ? 'send' : 'cleanup');
      await writeFile(control + '.release', '', { mode: 0o600 });
      const [a, b] = await Promise.all([first, second]);
      const [retired, submitted] = winner === 'cleanup' ? [a, b] : [b, a];
      assert.deepEqual(retired, { runId: run.runId, state: 'abandoned', reportRetained: false });
      assert.deepEqual(await cleanup(), retired);
      await assertReplayStopped(run.url);
      const attempts = await manualAttempts(store, job.id);
      if (winner === 'cleanup') {
        assert.deepEqual(submitted, { code: 409, body: { error: 'run is terminal' } });
        await assert.rejects(lstat(acceptance(lab, run)), { code: 'ENOENT' });
        assert.deepEqual(attempts, []);
      } else {
        assert.equal(submitted.code, 200);
        assert.equal(submitted.body.status, 'confirmed_submitted');
        assert.match(submitted.body.receiptId, /^receipt:/);
        assert.equal(attempts.length, 1);
        assert.equal(attempts[0].runId, run.runId);
        assert.equal(attempts[0].receiptId, submitted.body.receiptId);
      }
    } finally {
      await writeFile(control + '.release', '', { mode: 0o600 });
      await Promise.allSettled([first, second]);
      await form.close();
      await Promise.all(['', '.queued', '.acquired', '.release'].map(suffix => unlink(control + suffix).catch(() => {})));
    }
  }
}

export async function writeManualClaimPause(buildRoot, parent) {
  const preload = join(parent, 'manual-claim-preload.mjs');
  const marker = join(parent, 'manual-final-check');
  const policy = pathToFileURL(join(buildRoot, 'runtime/final-action-policy/service.js')).href;
  await writeFile(preload, `
    import { existsSync } from 'node:fs';
    import { writeFile } from 'node:fs/promises';
    import { setTimeout } from 'node:timers/promises';
    import { FinalActionPolicyService } from ${JSON.stringify(policy)};
    const marker = ${JSON.stringify(marker)};
    const claim = FinalActionPolicyService.prototype.claim;
    FinalActionPolicyService.prototype.claim = function (ref, lease, attempt, observed, capability, activate) {
      if (!activate) return claim.call(this, ref, lease, attempt, observed, capability);
      return claim.call(this, ref, lease, attempt, observed, capability, async action => {
        if (existsSync(marker)) {
          await writeFile(marker + '.claimed', action.claimId, { mode: 0o600 });
          const deadline = Date.now() + 10000;
          while (!existsSync(marker + '.release')) {
            if (Date.now() >= deadline) throw new Error('The fictional claim was not released.');
            await setTimeout(10);
          }
        }
        return activate(action);
      });
    };
  `, { mode: 0o600 });
  return { preload, marker };
}

export async function proveManualRevocation({ buildRoot, lab, store, page, workspace, jobs, marker, prepareManual, submitManual }) {
  await clickCompanionNav(page, 'Submission lab');
  const qa = ordinaryQa(buildRoot, lab);
  for (const [action, job] of [['stop', jobs[0]], ['off', jobs[1]]]) {
    const { preview, run } = await prepareManual(job);
    const { batchId, batchRevision } = preview;
    await workspace.request(api + '/approve', { batchId, batchRevision, ownerConfirmed: true });
    await writeFile(marker, '', { mode: 0o600 });
    const executeBatch = workspace.request(api + '/execute', { batchId });
    void executeBatch.catch(() => {});
    try {
      await waitForFile(marker + '.claimed');
      if (action === 'stop') await workspace.request(api + '/stop', { batchId });
      else assert.equal((await workspace.request(api + '/set-approval', { enabled: false })).approvalEnabled, false);
      await writeFile(marker + '.release', '', { mode: 0o600 });
      const result = (await executeBatch).jobs[0];
      assert.equal(result.status, 'needs_attention');
      assert.equal(result.reason, 'submission_blocked');
      const reason = action === 'stop' ? 'batch_stopped' : 'approval_mode_off';
      const { proof, claimId, reason: recorded } = JSON.parse(await readFile(join(lab, run.runId, 'synthetic-pre-portal-denial.json'), 'utf8'));
      assert.equal(recorded, reason);
      assert.equal(claimId, await readFile(marker + '.claimed', 'utf8'));
      assert.match(proof, /^[a-f0-9]{64}$/);
      assert.deepEqual(await qa('submission-status', '--run-id', run.runId), { status: 'blocked', reason });
      await assert.rejects(lstat(acceptance(lab, run)), { code: 'ENOENT' });
      assert.deepEqual(await manualAttempts(store, job.id), []);
      // Simulate losing the final batch-result write while the signed denial remains durable.
      await writeFile(join(lab, batchId, run.runId + '.json'), JSON.stringify({ status: 'in_progress' }), { mode: 0o600 });
      assert.deepEqual((await workspace.request(api)).report.jobs[0], result);
      await workspace.request(api + '/end', { mode: 'manual' });
      assert.equal((await workspace.request(api)).manualSession, null);
    } finally {
      await writeFile(marker + '.release', '', { mode: 0o600 });
      await executeBatch.catch(() => {});
      await Promise.all(['', '.claimed', '.release'].map(suffix => unlink(marker + suffix).catch(() => {})));
    }
    await page.reload();
    await clickCompanionNav(page, 'Submission lab');
    await submitManual(job);
    const attempts = await manualAttempts(store, job.id);
    assert.equal(attempts.length, 1);
    assert.notEqual(attempts[0].runId, run.runId);
    assert.match(attempts[0].receiptId, /^receipt:/);
  }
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
  const path = '**/api/submission-lab/track-settings';
  for (const oldValue of [false, true]) {
    const caught = Promise.withResolvers(), release = Promise.withResolvers(), served = Promise.withResolvers();
    const hold = async route => {
      try {
        const response = await route.fetch();
        assert.equal((await response.json()).enabled, oldValue);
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
