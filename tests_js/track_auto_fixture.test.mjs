import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createConnection } from 'node:net';
import { mkdtemp, open, readFile, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { companionLab } from '../runtime/qa-replay/companion-lab.js';
import { stopOwnedTrackFixture } from './track_fixture_cleanup.mjs';
import { cleanup, evaluate, prepare as prepareRun, transition } from '../runtime/qa-replay/coordinator.js';
import { openTrackAutoStore } from '../runtime/qa-replay/track-auto-store.js';
import { approveSubmissionBatch, executeSubmissionBatch, previewSubmissionBatch } from '../runtime/qa-replay/submission-batch.js';
import { submissionFixture, submissionLockProvider, submissionMode, submissionScenario } from '../runtime/qa-replay/submission-boundary.js';
import { NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { fromJSON, get, int, object, set, text } from '../runtime/contracts/workspace/values.js';

import { JobsService } from '../runtime/workspace-core/jobs.js';
import { JobTransitionsService } from '../runtime/workspace-core/job-transitions.js';
import { TrashService } from '../runtime/workspace-core/trash.js';
import { JobTracksService } from '../runtime/workspace-core/job-tracks.js';
import { portalJournal, verifyPortalRun } from './track_auto_portal_support.mjs';

const first = 'greenhouse-demo', later = 'sample-ml-engineer', field = 'sample-forward-deployed-engineer';

async function fixture(t, fault) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'track-auto-fixture-'));
  const previous = process.env.JOB_APPLY_QA_RUNS_ROOT;
  process.env.JOB_APPLY_QA_RUNS_ROOT = root;
  const previousFault = process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT;
  if (fault) process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT = fault;
  const browser = await chromium.launch();
  t.after(async () => {
    try {
      await browser.close();
      await stopOwnedTrackFixture(root);
      await rm(root, { recursive: true, force: true });
    }
    finally {
      if (previous === undefined) delete process.env.JOB_APPLY_QA_RUNS_ROOT;
      else process.env.JOB_APPLY_QA_RUNS_ROOT = previous;
      if (previousFault === undefined) delete process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT;
      else process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT = previousFault;
    }
  });
  const load = async () => (await companionLab('load', {})).trackAuto;
  const loaded = await load();
  const repo = new NativeJobsRepository(join(root, 'track-auto-store'), await submissionLockProvider());
  const canonicalJobs = async () => JSON.parse(await readFile(join(root, 'track-auto-store', 'jobs.json'), 'utf8')).jobs;
  const settings = async (enabled, trackIds = [loaded.tracks[0].id]) => companionLab('set-track-auto', {
    enabled, trackIds, expectedGeneration: (await load()).generation,
  });
  const begin = async jobIds => (await companionLab('start-track-auto', { jobIds })).runs;
  async function form(run) {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === run.url ? route.continue() : route.abort());
    await page.goto(run.url);
    return page;
  }
  return { root, load, loaded, repo, canonicalJobs, settings, begin, form };
}

async function prepare(page) {
  await page.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await page.getByText('Fictional answers and résumé loaded.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('heading', { name: 'Review application', exact: true }).waitFor();
}
const shown = (page, message) => page.getByRole('status').filter({ hasText: message }).waitFor({ timeout: 12000 });

async function pauseActivation(page, change) {
  await page.route('**/__qa/track-auto/activate', async route => {
    try { await change(); await route.continue(); }
    catch (error) { await route.abort(); throw error; }
  }, { times: 1 });
}

test('Track Auto-submit opts in once, keeps other tracks at Review, and includes jobs added later', { timeout: 60000 }, async t => {
  const f = await fixture(t);
  assert.equal(f.loaded.enabled, false);
  assert.deepEqual(f.loaded.trackIds, []);
  const [run, other] = await f.begin([first, field]);
  const page = await f.form(run), outside = await f.form(other);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByText('First name is required', { exact: true }).waitFor();
  assert.equal((await f.load()).jobs.find(job => job.jobId === first).status, 'review_pending');
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  await prepare(page);
  await shown(page, 'Auto-submit is off.');
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  await prepare(outside);
  assert.equal((await portalJournal(f.root, other)).requests, 0);

  const finished = page.waitForRequest(request => request.url().endsWith('/__qa/track-auto/finish'));
  await f.settings(true);
  await shown(page, 'Fictional application submitted.');
  const previousEvidence = (await finished).postDataJSON();
  const repeated = await page.evaluate(async packet => (await fetch('/__qa/track-auto/finish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(packet),
  })).status, previousEvidence);
  assert.equal(repeated, 409);
  const firstEvidence = await portalJournal(f.root, run);
  assert.equal(firstEvidence.requests, 1);
  assert.equal(firstEvidence.accepted.jobId, first);
  assert.equal(firstEvidence.accepted.runId, run.runId);
  assert.equal(firstEvidence.accepted.attachment, firstEvidence.attachment);
  await shown(outside, 'outside the selected scope');
  const newRun = (await f.begin([later])).find(item => item.jobId === later);
  const future = await f.form(newRun);
  await prepare(future);
  await shown(future, 'Fictional application submitted.');
  const laterEvidence = await portalJournal(f.root, newRun);
  assert.equal(laterEvidence.requests, 1);
  assert.notEqual(laterEvidence.accepted.confirmation, firstEvidence.accepted.confirmation);
  assert.notEqual(laterEvidence.attachment, firstEvidence.attachment);
  const active = await f.load();
  assert.equal(active.generation, 1);
  await assert.rejects(companionLab('set-track-auto', { enabled: false, trackIds: [], expectedGeneration: 0 }), /scope changed/);
  const confirmed = active.jobs.filter(job => job.status === 'confirmed_submitted');
  assert.deepEqual(confirmed.map(job => job.jobId), [first, later]);
  for (const job of confirmed) assert.match(job.receiptId, /^receipt:[a-f0-9]{64}$/);
  assert.notEqual(confirmed[0].receiptId, confirmed[1].receiptId);
  const jobs = JSON.parse(await readFile(join(f.root, 'track-auto-store', 'jobs.json'), 'utf8')).jobs;
  for (const id of [first, later]) assert.equal(jobs[id].status, 'applied');
  assert.equal((await companionLab('load', {})).report, null);
  await assert.rejects(f.begin([first]), /already has a Track Auto-submit run/);
  await f.settings(true, f.loaded.tracks.map(track => track.id));
  await shown(outside, 'Fresh consent is required.');
  assert.equal((await portalJournal(f.root, other)).requests, 0);

  const ledger = await readFile(join(f.root, 'track-auto-store', 'live-submissions.json'), 'utf8');
  for (const value of ['avery.replay@example.com', '602-555-0142', 'synthetic-resume.pdf', 'sponsorship_select'])
    assert.equal(ledger.includes(value) || JSON.stringify(active).includes(value), false);
});

for (const change of ['switch off', 'scope removed', 'membership changed', 'draft edited', 'destination edited', 'attachment replaced']) {
  test(`Track Auto-submit refuses activation after ${change}`, { timeout: 30000 }, async t => {
    const f = await fixture(t);
    await f.settings(true);
    const [run] = await f.begin([first]);
    const page = await f.form(run);
    await pauseActivation(page, async () => {
      if (change === 'switch off') await f.settings(false);
      if (change === 'scope removed') await f.settings(true, [f.loaded.tracks[1].id]);
      if (change === 'membership changed') {
        const repo = new NativeJobsRepository(join(f.root, 'track-auto-store'), await submissionLockProvider());
        await repo.claimTransaction(async tx => {
          const job = object(get(object(get(tx.jobs, 'jobs'), 'jobs'), first), 'job');
          set(object(get(job, 'track'), 'track'), 'id', text(f.loaded.tracks[1].id));
          await tx.saveJobs(tx.jobs);
        });
      }
      if (change === 'draft edited') await page.getByLabel('Phone number').fill('602-555-0143');
      if (change === 'destination edited') await page.locator('form').evaluate(form => { form.action = '/different-destination'; });
      if (change === 'attachment replaced') await page.getByLabel('Resume', { exact: true }).setInputFiles({
        name: 'synthetic-resume.pdf', mimeType: 'application/pdf', buffer: Buffer.from('different fictional attachment'),
      });
    });
    await prepare(page);
    await shown(page, ['draft edited', 'destination edited', 'attachment replaced'].includes(change)
      ? 'changed after Review' : 'setting, Job Track, or job changed');
    const entry = (await f.load()).jobs[0];
    assert.equal(entry.status, 'stopped');
    assert.equal(entry.receiptId, undefined);
    assert.equal((await portalJournal(f.root, run)).requests, 0);
  });
}

test('an unused browser activation ticket expires without sending or pausing another job', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  await f.settings(true);
  const [run, other] = await f.begin([first, later]);
  const page = await f.form(run);
  let activationRequests = 0;
  await page.route('**/__qa/track-auto/finish', async route => {
    if (route.request().postDataJSON().result === 'activated') activationRequests++;
    await route.abort();
  });
  await prepare(page);
  await shown(page, 'The activation expired before sending.');
  assert.equal(activationRequests, 1);
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  const [expired] = (await f.load()).jobs;
  assert.equal(expired.status, 'stopped');
  assert.equal(expired.reason, 'activation_expired');
  assert.equal(expired.receiptId, undefined);
  assert.equal((await verifyPortalRun(f.root, run)).status, 'stopped');
  const waiting = await f.form(other);
  await prepare(waiting);
  await shown(waiting, 'Fictional application submitted.');
  assert.equal((await portalJournal(f.root, other)).requests, 1);
  await page.reload();
  await prepare(page);
  await shown(page, 'The activation expired before sending.');
  assert.equal(activationRequests, 1);
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  assert.equal((await f.canonicalJobs())[first].status, 'awaiting_review');
  assert.equal((await f.canonicalJobs())[later].status, 'applied');
  assert.deepEqual(await companionLab('end', {}), { ended: true });
});

for (const fault of ['wrong_bytes', 'unverified_upload']) {
  test(`Track Auto-submit sends zero final requests with ${fault}`, { timeout: 30000 }, async t => {
    const f = await fixture(t, fault === 'unverified_upload' ? fault : undefined);
    await f.settings(true);
    const [run] = await f.begin([first]);
    const page = await f.form(run);
    await page.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
    await page.getByText('Fictional answers and résumé loaded.', { exact: true }).waitFor();
    if (fault === 'wrong_bytes') await page.getByLabel('Resume', { exact: true }).setInputFiles({
      name: 'synthetic-resume.pdf', mimeType: 'application/pdf', buffer: Buffer.from('different fictional attachment'),
    });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'The fictional portal did not verify the résumé.' }).waitFor();
    assert.equal((await portalJournal(f.root, run)).requests, 0);
    assert.equal((await portalJournal(f.root, run)).attachment, null);
    const [job] = (await f.load()).jobs;
    assert.equal(job.status, 'review_pending');
    assert.equal(job.receiptId, undefined);
  });
}

test('an unrelated positive response cannot confirm this submission attempt', { timeout: 30000 }, async t => {
  const f = await fixture(t, 'unrelated_reply');
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  await prepare(page);
  await shown(page, 'Verify submission status.');
  const [uncertain] = (await f.load()).jobs;
  assert.equal(uncertain.status, 'submission_uncertain');
  assert.equal(uncertain.receiptId, undefined);
  const journal = await portalJournal(f.root, run);
  assert.equal(journal.requests, 1);
  assert.ok(journal.accepted.confirmation);
  const verified = await verifyPortalRun(f.root, run);
  assert.equal(verified.status, 'confirmed_submitted');
  assert.match(verified.receiptId, /^receipt:[a-f0-9]{64}$/);
  assert.equal((await portalJournal(f.root, run)).requests, 1);
});

test('a required answer cleared during Continue never enters Review or reaches the portal', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  const requested = [];
  page.on('request', request => {
    if (request.url().includes('/__qa/track-auto/')) requested.push(new URL(request.url()).pathname);
  });
  await page.route('**/track-auto.js', async route => {
    await page.getByLabel('First name', { exact: true }).clear();
    await route.continue();
  }, { times: 1 });
  await page.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await shown(page, 'Fictional answers and résumé loaded.');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByText('First name is required', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Application form', exact: true }).waitFor();
  assert.deepEqual(requested, []);
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  assert.equal((await f.load()).jobs[0].status, 'review_pending');
  assert.equal((await f.canonicalJobs())[first].status, 'saved');
});

test('ending a Track session closes unused browser preconnections', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  const [run] = await f.begin([first]);
  const url = new URL(run.url);
  const socket = createConnection({ host: url.hostname, port: Number(url.port) });
  try {
    await once(socket, 'connect');
    const closed = once(socket, 'close');
    // A rejected shutdown must leave the replay and its pending connection alone.
    const refused = await fetch(run.url + '/__qa/shutdown', { method: 'POST' });
    assert.equal(refused.status, 404);
    await refused.text();
    assert.equal(socket.destroyed, false);
    assert.deepEqual(await companionLab('end', {}), { ended: true });
    await closed;
    assert.equal((await companionLab('load', {})).session, null);
  } finally {
    socket.destroy();
  }
});

for (const stage of ['unopened', 'reviewed']) {
  test(`ending a never-sent ${stage} draft allows the same canonical job in a new session`, { timeout: 30000 }, async t => {
    const f = await fixture(t);
    const [original] = await f.begin([first]);
    if (stage === 'reviewed') {
      const oldForm = await f.form(original);
      await prepare(oldForm);
      await shown(oldForm, 'Auto-submit is off.');
    }
    const before = (await f.canonicalJobs())[first];
    assert.equal(before.status, stage === 'reviewed' ? 'awaiting_review' : 'saved');
    assert.equal((await portalJournal(f.root, original)).requests, 0);
    await companionLab('end', {});
    assert.equal((await companionLab('load', {})).session, null);
    const [retried] = await f.begin([first]);
    const stored = (await f.canonicalJobs())[first];
    assert.notEqual(retried.runId, original.runId);
    assert.deepEqual([stored.id, stored.createdAt, stored.track], [before.id, before.createdAt, before.track]);
    assert.equal(stored.url, retried.url + '/');
    assert.equal(stored.status, 'saved');
    const page = await f.form(retried);
    await f.settings(true);
    await prepare(page);
    await shown(page, 'Fictional application submitted.');
    assert.equal((await portalJournal(f.root, retried)).requests, 1);
    await companionLab('end', {});
    await assert.rejects(f.begin([first]), /already has a Track Auto-submit run/);
  });
}

test('failure preparing the second job leaves the first job available to prepare', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  const tracks = new JobTracksService(f.repo);
  const fieldTrack = f.loaded.tracks.find(track => track.name === 'Fictional Field Engineering');
  await tracks.update(fieldTrack.id, fromJSON(1), fromJSON({ enabled: false }));
  await assert.rejects(f.begin([first, field]), /Enable the fictional Job Tracks/);
  assert.equal((await companionLab('load', {})).session, null);
  assert.deepEqual((await f.load()).jobs, []);
  assert.deepEqual(await f.canonicalJobs(), {});

  const [retried] = await f.begin([first]);
  const page = await f.form(retried);
  await f.settings(true);
  await prepare(page);
  await shown(page, 'Fictional application submitted.');
  assert.equal((await portalJournal(f.root, retried)).requests, 1);
});

test('an interrupted publication cannot claim a send and its canonical job remains reusable', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  const store = await openTrackAutoStore(f.root);
  const orphan = { runId: 'qa-run-20261206-1bad0000', jobId: first, origin: 'http://127.0.0.1:9' };
  await assert.rejects(store.prepare([orphan], new Set(), async () => {
    throw new Error('publication interrupted');
  }), /publication interrupted/);
  assert.equal((await f.canonicalJobs())[first].url, orphan.origin + '/');
  await assert.rejects(store.claim(orphan, 'unused-proof'), /unpublished/);
  const [run] = await f.begin([first]);
  assert.equal((await f.canonicalJobs())[first].url, run.url + '/');
  assert.deepEqual((await f.load()).jobs.map(({ runId, status }) => ({ runId, status })), [
    { runId: orphan.runId, status: 'stopped' },
    { runId: run.runId, status: 'review_pending' },
  ]);
});

test('selected cover letter blocks Track Auto-submit before a claim, and résumé-only Review can send', { timeout: 30000 }, async t => {
  const f = await fixture(t);
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  const attempts = [];
  page.on('request', request => {
    if (request.url().includes('/__qa/track-auto/')) attempts.push(new URL(request.url()).pathname);
  });
  await page.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await shown(page, 'Fictional answers and résumé loaded.');
  const cover = page.getByLabel('Cover letter', { exact: true });
  await cover.setInputFiles({ name: 'fictional-cover.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Fictional cover letter') });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Track Auto-submit supports only the résumé.' }).waitFor();
  assert.deepEqual(attempts, []);
  assert.equal((await portalJournal(f.root, run)).requests, 0);
  assert.equal((await f.load()).jobs[0].receiptId, undefined);
  assert.equal((await f.canonicalJobs())[first].status, 'saved');
  await cover.setInputFiles([]);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await shown(page, 'Fictional application submitted.');
  assert.equal((await portalJournal(f.root, run)).requests, 1);
  assert.match((await f.load()).jobs[0].receiptId, /^receipt:/);
  assert.equal((await f.canonicalJobs())[first].status, 'applied');
});

test('ordinary cleanup and evaluation preserve exact accepted evidence while the Track hold is active', { timeout: 30000 }, async t => {
  const f = await fixture(t, 'drop_reply');
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  await prepare(page);
  await shown(page, 'Verify submission status.');
  const accepted = await portalJournal(f.root, run);
  assert.equal(accepted.requests, 1);
  await assert.rejects(cleanup(run.runId), /Verify submission status/);
  await assert.rejects(evaluate(run.runId), /Submission Lab/);
  assert.deepEqual(await portalJournal(f.root, run), accepted);
  delete process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT;
  const [next] = (await f.begin([later])).filter(entry => entry.jobId === later);
  const waiting = await f.form(next);
  await prepare(waiting);
  await shown(waiting, 'Verify the previous submission before continuing.');
  assert.equal((await portalJournal(f.root, next)).requests, 0);
  assert.match((await verifyPortalRun(f.root, run)).receiptId, /^receipt:/);
  await shown(waiting, 'Fictional application submitted.');
  assert.equal((await portalJournal(f.root, run)).requests, 1);
  assert.equal((await portalJournal(f.root, next)).requests, 1);
});

for (const change of ['status', 'destination', 'identity', 'deletion']) {
  test(`exact evidence records a receipt and preserves an owner ${change}`, { timeout: 30000 }, async t => {
    const f = await fixture(t, 'drop_reply');
    await f.settings(true);
    const [run] = await f.begin([first]);
    const page = await f.form(run);
    await prepare(page);
    await shown(page, 'Verify submission status.');
    const before = (await f.canonicalJobs())[first];
    if (change === 'status') await new JobTransitionsService(f.repo).transition(first, 'closed', BigInt(before.revision), text('not_interested'));
    if (change === 'destination') await new JobsService(f.repo).update(first,
      fromJSON({ url: run.url + '/different' }), BigInt(before.revision));
    if (change === 'identity') await new JobsService(f.repo).update(first,
      fromJSON({ company: 'Different fictional employer' }), BigInt(before.revision));
    if (change === 'deletion') {
      const trash = new TrashService(f.repo);
      const trashed = await trash.trashJob(first, BigInt(before.revision));
      await trash.deleteJob(first, int(get(trashed, 'revision')));
    }
    const edited = (await f.canonicalJobs())[first];
    assert.notDeepEqual(edited, before);
    assert.match((await verifyPortalRun(f.root, run)).receiptId, /^receipt:/);
    assert.deepEqual((await f.canonicalJobs())[first], edited);
    assert.equal((await portalJournal(f.root, run)).requests, 1);
  });
}

test('fixture owner ends both process leases before removing an uncertain run', { timeout: 30000 }, async t => {
  const f = await fixture(t, 'drop_reply');
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  await prepare(page);
  await shown(page, 'Verify submission status.');
  const provider = await submissionLockProvider();
  const handles = await Promise.all(['replay', 'portal'].map(role =>
    open(join(f.root, run.runId, `.track-${role}-process.lock`), 'r+')));
  try {
    for (const handle of handles) assert.equal(provider.tryLock(handle.fd), false);
    await stopOwnedTrackFixture(f.root);
    for (const handle of handles) assert.equal(provider.tryLock(handle.fd), true);
    await assert.rejects(fetch(run.url, { signal: AbortSignal.timeout(2000) }));
    assert.equal((await portalJournal(f.root, run)).requests, 1);
  } finally {
    await Promise.all(handles.map(handle => handle.close()));
  }
});

test('an alternate approved fixture form cannot send the uncertain Track job', { timeout: 30000 }, async t => {
  const f = await fixture(t, 'drop_reply');
  await f.settings(true);
  const [run] = await f.begin([first]);
  const page = await f.form(run);
  await prepare(page);
  await shown(page, 'Verify submission status.');
  await companionLab('set-approval', { enabled: true });
  const alternate = await prepareRun(submissionFixture, submissionScenario, submissionMode, first, true);
  try {
    const form = await f.form({ url: new URL(alternate.url).origin });
    await transition(alternate.runId, 'started');
    await prepare(form);
    await transition(alternate.runId, 'reviewed');
    const preview = await previewSubmissionBatch([alternate.runId], true);
    await approveSubmissionBatch(preview.batchId, preview.batchRevision);
    const result = await executeSubmissionBatch(preview.batchId);
    assert.equal(result.jobs[0].status, 'needs_attention');
    assert.equal(result.jobs[0].receiptId, undefined);
    await assert.rejects(readFile(join(f.root, alternate.runId, 'synthetic-portal-acceptance.json')), { code: 'ENOENT' });
    assert.equal((await portalJournal(f.root, run)).requests, 1);
    assert.equal((await f.load()).jobs[0].status, 'submission_uncertain');
  } finally {
    await cleanup(alternate.runId);
  }
});
