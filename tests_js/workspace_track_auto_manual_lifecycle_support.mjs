import assert from 'node:assert/strict';
import { lstat, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { standaloneFictionalReview } from './track_auto_portal_support.mjs';
import { acceptance, manualAttempts, ordinaryQa } from './workspace_track_auto_failure_support.mjs';

const api = '/api/submission-lab';
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const write = (path, value) => writeFile(path, JSON.stringify(value), { mode: 0o600 });
const blocked = { status: 'needs_attention', reason: 'submission_blocked' };

export async function writeManualClockPreload(buildRoot, parent) {
  const preload = join(parent, 'manual-clock.mjs');
  const marker = join(parent, 'manual-clock-control.json');
  const policy = pathToFileURL(join(buildRoot, 'runtime/final-action-policy/service.js')).href;
  await writeFile(preload, `
    import { existsSync, readFileSync, writeFileSync } from 'node:fs';
    import fs from 'node:fs/promises';
    import { syncBuiltinESMExports } from 'node:module';
    import { FinalActionPolicyService } from ${JSON.stringify(policy)};
    if (process.argv[1]?.endsWith('/qa-replay/server.js')) {
      const marker = ${JSON.stringify(marker)};
      const wallClock = Date.now;
      const { lstat, rename } = fs;
      const { authorize, claim } = FinalActionPolicyService.prototype;
      let active, clock, leaseDeadline;
      Date.now = () => clock ?? wallClock();
      function reachBoundary() {
        if (clock !== undefined) return;
        const cutoff = active.deadline ?? leaseDeadline;
        writeFileSync(marker + '.observed', JSON.stringify({ now: wallClock(), cutoff, leaseDeadline }), { mode: 0o600 });
        clock = cutoff;
      }
      FinalActionPolicyService.prototype.authorize = async function (...args) {
        const result = await authorize.apply(this, args);
        if (result.mode === 'auto_submit') leaseDeadline = Date.parse(result.leaseExpiresAt);
        return result;
      };
      FinalActionPolicyService.prototype.claim = function (ref, lease, attempt, observed, capability, activate) {
        if (!activate || !existsSync(marker)) return claim.call(this, ref, lease, attempt, observed, capability, activate);
        return claim.call(this, ref, lease, attempt, observed, capability, async action => {
          active = JSON.parse(readFileSync(marker, 'utf8'));
          if (active.boundary === 'claimed') reachBoundary();
          try { return await activate(action); }
          finally { active = undefined; clock = undefined; }
        });
      };
      fs.lstat = async function (path, ...args) {
        if ((active?.boundary === 'stop-read' || active?.boundary === 'portal-lookup') && path === active.path) {
          try { return await lstat(path, ...args); }
          finally { reachBoundary(); }
        }
        return lstat(path, ...args);
      };
      fs.rename = function (from, to) {
        const dispatched = rename(from, to);
        if (active?.boundary === 'after-publish' && to === active.path) reachBoundary();
        return dispatched;
      };
      syncBuiltinESMExports();
    }
  `, { mode: 0o600 });
  return { preload, marker };
}

async function withClock(marker, control, operation, check) {
  await write(marker, control);
  try {
    const outcome = await operation();
    const observation = await read(marker + '.observed');
    assert.ok(observation.now < observation.cutoff);
    assert.equal(observation.cutoff, control.deadline ?? observation.leaseDeadline);
    if (control.deadline) assert.ok(observation.cutoff < observation.leaseDeadline);
    await check(outcome);
  } finally {
    await Promise.all([marker, marker + '.observed'].map(path => unlink(path).catch(() => {})));
  }
}

async function approvedBatch(workspace, lab, prepared) {
  const { preview: { batchId, batchRevision }, run } = prepared;
  await workspace.request(api + '/approve', { batchId, batchRevision, ownerConfirmed: true });
  return { batchId, batchRevision, run, root: join(lab, batchId) };
}

async function agedApproval(root) {
  const path = join(root, 'approval.json');
  const approval = await read(path);
  // Simulate elapsed approval time before the separately timed per-run lease is issued.
  approval.issuedAt -= 60_000;
  approval.expiresAt -= 60_000;
  await write(path, approval);
  return approval.expiresAt;
}

async function resetLab(page) {
  await page.reload();
  await clickCompanionNav(page, 'Submission lab');
}

export async function proveManualDeadlinesAndRetirement({ buildRoot, lab, store, page, workspace, clock, jobs, prepareManual, submitManual }) {
  const qa = ordinaryQa(buildRoot, lab);
  await clickCompanionNav(page, 'Submission lab');
  const end = () => workspace.request(api + '/end', { mode: 'manual' });
  const execute = batchId => workspace.request(api + '/execute', { batchId });
  const [deadlineJob, retiredJob] = jobs;
  for (const boundary of ['stop-read', 'claimed']) {
    const { batchId, run, root } = await approvedBatch(workspace, lab, await prepareManual(deadlineJob));
    const deadline = await agedApproval(root);
    await withClock(clock.marker, { boundary, deadline, path: join(root, 'stopped') }, () => execute(batchId), async report => {
      assert.equal(report.jobs[0].status, blocked.status);
      assert.equal(report.jobs[0].reason, blocked.reason);
      assert.deepEqual(await qa('submission-status', '--run-id', run.runId), { status: 'blocked', reason: 'batch_approval_expired' });
      await assert.rejects(lstat(acceptance(lab, run)), { code: 'ENOENT' });
      assert.deepEqual(await manualAttempts(store, deadlineJob.id), []);
    });
    await end();
    await resetLab(page);
  }

  const standalone = ordinaryQa(buildRoot, lab, clock.preload);
  const form = await page.context().newPage();
  const leaseRun = await standaloneFictionalReview(form, standalone, lab, deadlineJob.id);
  try {
    const send = () => standalone('submission-submit', '--run-id', leaseRun.runId, '--review', leaseRun.reviewRevision);
    const denial = { status: 'blocked', reason: 'activation_lease_expired' };
    await withClock(clock.marker, { boundary: 'portal-lookup', path: acceptance(lab, leaseRun) }, send, async result => {
      assert.deepEqual(result, denial);
      assert.deepEqual(await qa('submission-status', '--run-id', leaseRun.runId), denial);
      assert.deepEqual(await send(), denial);
      await assert.rejects(lstat(acceptance(lab, leaseRun)), { code: 'ENOENT' });
      assert.deepEqual(await manualAttempts(store, deadlineJob.id), []);
    });
  } finally {
    await form.close();
    await qa('cleanup', '--run-id', leaseRun.runId);
  }

  const fresh = await approvedBatch(workspace, lab, await prepareManual(deadlineJob));
  const deadline = await agedApproval(fresh.root);
  await withClock(clock.marker, { boundary: 'after-publish', deadline, path: acceptance(lab, fresh.run) },
    () => execute(fresh.batchId), async report => {
      assert.equal(report.jobs[0].status, 'confirmed_submitted');
      const attempts = await manualAttempts(store, deadlineJob.id);
      assert.equal(attempts.length, 1);
      assert.equal(attempts[0].receiptId, report.jobs[0].receiptId);
    });
  await end();
  await resetLab(page);

  const prepared = await prepareManual(retiredJob);
  const { run, root, batchId, batchRevision } = await approvedBatch(workspace, lab, prepared);
  await write(join(root, run.runId + '.json'), { status: 'in_progress' });
  await qa('cleanup', '--run-id', run.runId);
  await assert.rejects(lstat(acceptance(lab, run)), { code: 'ENOENT' });
  assert.deepEqual(await manualAttempts(store, retiredJob.id), []);
  const evidencePath = join(root, run.runId + '.retired.json');
  const exact = { runId: run.runId, jobId: retiredJob.id, reviewRevision: prepared.preview.jobs[0].reviewRevision, batchId, batchRevision };
  assert.deepEqual(await read(evidencePath), exact);
  await write(evidencePath, { ...exact, batchRevision: 'sha256:' + '0'.repeat(64) });
  assert.equal((await workspace.request(api)).report.jobs[0].status, 'submission_uncertain');
  await write(evidencePath, exact);
  const settled = (await execute(batchId)).jobs[0];
  assert.equal(settled.status, blocked.status);
  assert.equal(settled.reason, blocked.reason);
  await end();
  await write(join(root, run.runId + '.json'), { status: 'submission_uncertain' });
  await resetLab(page);
  await submitManual(retiredJob);
  const attempts = await manualAttempts(store, retiredJob.id);
  assert.equal(attempts.length, 1);
  assert.notEqual(attempts[0].runId, run.runId);
  assert.match(attempts[0].receiptId, /^receipt:/);
}
