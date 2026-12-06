import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { companionLab } from '../runtime/qa-replay/companion-lab.js';
import { submissionLockProvider } from '../runtime/qa-replay/submission-boundary.js';
import { NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { get, object, set, text } from '../runtime/contracts/workspace/values.js';

const first = 'greenhouse-demo', later = 'sample-ml-engineer', field = 'sample-forward-deployed-engineer';

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'track-auto-fixture-'));
  const previous = process.env.JOB_APPLY_QA_RUNS_ROOT;
  process.env.JOB_APPLY_QA_RUNS_ROOT = root;
  const browser = await chromium.launch();
  t.after(async () => {
    try { await browser.close(); await companionLab('end', {}).catch(() => {}); }
    finally {
      if (previous === undefined) delete process.env.JOB_APPLY_QA_RUNS_ROOT;
      else process.env.JOB_APPLY_QA_RUNS_ROOT = previous;
      await rm(root, { recursive: true, force: true });
    }
  });
  const load = async () => (await companionLab('load', {})).trackAuto;
  const loaded = await load();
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
  return { root, load, loaded, settings, begin, form };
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
  await prepare(page);
  await shown(page, 'Auto-submit is off.');
  await prepare(outside);

  const finished = page.waitForRequest(request => request.url().endsWith('/__qa/track-auto/finish'));
  await f.settings(true);
  await shown(page, 'Fictional application submitted.');
  const previousEvidence = (await finished).postDataJSON();
  const repeated = await page.evaluate(async packet => (await fetch('/__qa/track-auto/finish', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(packet),
  })).status, previousEvidence);
  assert.equal(repeated, 409);
  await shown(outside, 'outside the selected scope');
  const newRun = (await f.begin([later])).find(item => item.jobId === later);
  const future = await f.form(newRun);
  await prepare(future);
  await shown(future, 'Fictional application submitted.');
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
  });
}

test('an activation with no portal reply is uncertain and blocks another automatic attempt', { timeout: 30000 }, async t => {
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
  await shown(page, 'Verify submission status.');
  assert.equal(activationRequests, 1);
  const waiting = await f.form(other);
  await prepare(waiting);
  await shown(waiting, 'Verify the previous submission before continuing.');
  await f.settings(false);
  await f.settings(true);
  await page.reload();
  await prepare(page);
  await shown(page, 'Verify submission status.');
  assert.equal(activationRequests, 1);
  const [uncertain, unopened] = (await f.load()).jobs;
  assert.equal(uncertain.status, 'submission_uncertain');
  assert.equal(uncertain.receiptId, undefined);
  assert.equal(unopened.status, 'at_review');
  assert.equal(unopened.reason, 'verify_previous');
});
