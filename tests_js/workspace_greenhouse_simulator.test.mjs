import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { NativeLiveSubmissionLedger } from '../runtime/store/native-live-submission-ledger.js';
import { NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { liveSubmissionJobKey } from '../runtime/workspace-core/live-submission.js';
import { greenhouseAnswerKey, greenhouseAnswers, seedGreenhouseAnswers } from './normal_handoff_greenhouse_variant.mjs';
import { fictionalFacts, fictionalResume } from './normal_handoff_portal_support.mjs';
import { assertCarriedFieldStates, prepareReview } from './normal_handoff_review_support.mjs';
import { installNormalPackage, normalHarness } from './normal_handoff_store_support.mjs';

// Match the installed-package run. Share the plugin, never the Store, portal or browser.
let plugin = process.env.JOB_WORKSPACE_TEST_ROOT;
if (plugin === undefined) {
  let packageRoot;
  after(async () => {
    if (packageRoot) await rm(packageRoot, { recursive: true, force: true });
  });
  // Allow the 30s locked install and 90s Companion build plus copying and cleanup.
  before(async t => {
    const started = performance.now();
    packageRoot = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-package-'));
    plugin = (await installNormalPackage(packageRoot, { assembledOnly: true })).plugin;
    t.diagnostic(`Greenhouse package setup ${Math.round(performance.now() - started)}ms`);
  }, { timeout: 150_000 });
}

const hash = value => createHash('sha256').update(value).digest('hex');
const variant = Object.freeze({
  approval: 'remote', waiting: 'onsite', later: 'remote', unselected: 'remote',
  uncertain: 'onsite', held: 'remote', 'manual-held': 'onsite',
});
const primaryTrack = 'Normal Handoff Engineering';
const controlTrack = 'Empty Simulator Track';

test('per-field observations stop when carried values change or disappear', () => {
  const carried = new Map([['contact.phone', 'phone-proof'], ['resume.file', 'resume-proof']]);
  assert.throws(() => assertCarriedFieldStates(carried, [
    { id: 'contact.phone', fingerprint: 'changed-phone-proof' }, { id: 'resume.file', fingerprint: 'resume-proof' },
  ]), /carried field state changed/);
  assert.throws(() => assertCarriedFieldStates(carried, [{ id: 'contact.phone', fingerprint: 'phone-proof' }]),
    /carried field state disappeared/);
  const optional = new Map([['contact.optional', 'blank-and-unverified']]);
  assert.throws(() => assertCarriedFieldStates(optional, [{ id: 'contact.optional', fingerprint: 'now-verified' }]),
    /carried field state changed/);
  assert.throws(() => assertCarriedFieldStates(optional, []), /carried field state disappeared/);
});

test('a previously verified field changed, cleared, or removed before Review never reaches the send path', { timeout: 120_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-progressive-state-'));
  let fixture;
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    const ids = ['changed-earlier', 'cleared-earlier', 'removed-earlier', 'changed-before-first-fill'];
    fixture = await normalHarness(directory, plugin, ids, { greenhouseVariant: Object.fromEntries(ids.map(id => [id, 'remote'])) });
    const setup = await fixture.seed(ids);
    await seedGreenhouseAnswers(fixture);
    await fixture.launch();
    for (const [id, action, expected] of [
      [ids[0], 'change', /carried field state changed: name/],
      [ids[1], 'clear', /carried field state changed: name/],
      [ids[2], 'remove', /carried field state disappeared: name/],
    ]) {
      await assert.rejects(prepareReview(fixture, id, setup, true, {
        afterFieldRecorded: async (field, browser, jobId) => {
          if (field === 'phone') await browser.operate('fixture-mutate', { jobId, field: 'name', action });
        },
      }), expected);
      assert.deepEqual(fixture.portal.records.get(id), { requests: 0, acceptedCount: 0, accepted: null }, id);
      assert.equal((await fixture.cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
      await fixture.cli('attempt', 'handoff', '--status', 'needs_info', '--input', await fixture.file({ status: 'active' }));
    }
    await assert.rejects(prepareReview(fixture, ids[3], setup, true, {
      beforeFirstField: (browser, jobId) => browser.operate('fixture-mutate', { jobId, field: 'email', action: 'change' }),
    }), /carried field state changed: email/);
    assert.deepEqual(fixture.portal.records.get(ids[3]), { requests: 0, acceptedCount: 0, accepted: null });
    assert.equal((await fixture.cli('submission', 'inspect', '--id', ids[3])).status, 'no_agent_attempt');
    t.diagnostic(JSON.stringify({ earlierFieldMutations: { changed: 0, cleared: 0, removed: 0, changedBeforeFirstFill: 0 }, submissions: 0, attemptClaims: 0 }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

async function approve({ browser, cli, file }, id, revision) {
  const item = await browser.manualSelection(id, revision, file);
  const input = await file({ jobs: [item] });
  const preview = await cli('submission', 'preview', '--input', input);
  assert.equal(preview.status, 'awaiting_approval');
  return { input, preview, confirm: () => cli('submission', 'approve', '--preview', preview.previewId, '--input', input, '--owner-confirmed') };
}

test('the multistep fictional Greenhouse simulator exercises both installed approval paths', { timeout: 180_000 }, async t => {
  const started = performance.now();
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-simulator-'));
  let fixture;
  try {
    const ids = Object.keys(variant);
    fixture = await normalHarness(directory, plugin, ids, { greenhouseVariant: variant });
    const { browser, cli, file, portal } = fixture;
    const setup = await fixture.seed(['waiting', 'later', 'uncertain', 'held']);
    await cli('store', 'track-create', '--input', await file({ name: controlTrack }));
    await seedGreenhouseAnswers(fixture);
    await fixture.launch();
    assert.equal(await fixture.toggle().isChecked(), false);
    assert.deepEqual(await cli('submission', 'status'), { enabled: false });
    await fixture.enableManualApproval();
    assert.deepEqual(await cli('submission', 'status'), { enabled: true });

    const revisions = new Map();
    async function review(id, initialFill = false, checkRequired = false) {
      const mode = variant[id];
      const answers = Object.keys(greenhouseAnswers[mode]).map(field => [field, greenhouseAnswerKey(mode, field)]);
      const revision = await prepareReview(fixture, id, setup, initialFill, {
        answers, checkRequired,
        onInitialForm: form => assert.deepEqual(form.visualMaskIds, ['phone']),
      });
      assert.deepEqual((await browser.operate('inspect', { jobId: id })).visualMaskIds, []);
      revisions.set(id, revision);
    }
    const journal = async id => (JSON.parse(await readFile(portal.journal, 'utf8')))[id];
    const counters = async id => {
      const { requests, acceptedCount } = await journal(id);
      return { requests, acceptedCount };
    };
    const send = async id => cli('submission', 'track-send', '--input', await file({
      jobId: id, jobRevision: revisions.get(id), ...browser.testReview(id),
    }));
    async function didNotSend(id) {
      assert.deepEqual(await counters(id), { requests: 0, acceptedCount: 0 }, id);
      assert.equal((await cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'awaiting_review');
    }
    const repository = new NativeJobsRepository(fixture.root, fixture.provider);
    const ledger = new NativeLiveSubmissionLedger(fixture.root);
    async function confirmed(id, result) {
      const row = await journal(id);
      assert.deepEqual(await counters(id), { requests: 1, acceptedCount: 1 }, id);
      assert.equal(row.accepted.jobId, id);
      assert.equal(row.accepted.attachmentDigest, 'sha256:' + hash(fictionalResume));
      const expected = { ...fictionalFacts, ...greenhouseAnswers[variant[id]] };
      const entries = Object.keys(expected).sort().map(field => [field, expected[field]]);
      assert.equal(row.answersDigest, 'sha256:' + hash(JSON.stringify(entries)));
      const action = await repository.claimTransaction(() => ledger.read(liveSubmissionJobKey(id)));
      assert.equal(action.confirmation, row.accepted.confirmation);
      assert.equal(action.claimId, row.accepted.attempt);
      assert.equal(result.status, 'confirmed_submitted');
      assert.equal(result.receiptId, 'receipt:' + hash(`${id}:${row.accepted.attempt}`));
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'applied');
    }

    await review('approval', true, true);
    const before = await approve(fixture, 'approval', revisions.get('approval'));
    await didNotSend('approval');
    const originalApproval = await before.confirm();
    await browser.operate('fill', { jobId: 'approval', field: 'timezone', value: 'UTC+00:00' });
    const changed = await approve(fixture, 'approval', revisions.get('approval'));
    await assert.rejects(cli('submission', 'approve', '--preview', before.preview.previewId, '--input', changed.input, '--owner-confirmed'),
      error => /preview changed/.test(error.stderr));
    await assert.rejects(browser.submitApprovedManual('approval', revisions.get('approval'), originalApproval.approvalId, file),
      error => /application changed after approval/.test(error.stderr));
    await didNotSend('approval');
    await browser.operate('fill', { jobId: 'approval', field: 'timezone', value: greenhouseAnswers.remote.timezone });
    const renewed = await (await approve(fixture, 'approval', revisions.get('approval'))).confirm();
    await confirmed('approval', await browser.submitApprovedManual('approval', revisions.get('approval'), renewed.approvalId, file));

    await review('waiting', true);
    await assert.rejects(send('waiting'), error => /Track Auto-submit is off/.test(error.stderr));
    await didNotSend('waiting');
    await fixture.selectTrack();
    await fixture.setTrackSelected(controlTrack, true);
    await fixture.setOptIn(true);
    const waitingReceipt = await send('waiting');
    await confirmed('waiting', waitingReceipt);
    await review('later');
    await browser.operate('fill', { jobId: 'later', field: 'work-mode', value: 'onsite' });
    await browser.operate('fill', { jobId: 'later', field: 'office', value: greenhouseAnswers.onsite.office });
    assert.deepEqual(await send('later'), { status: 'stopped', reason: 'review_changed' });
    await didNotSend('later');
    await browser.operate('fill', { jobId: 'later', field: 'work-mode', value: 'remote' });
    await confirmed('later', await send('later'));
    await review('unselected', true);
    await assert.rejects(send('unselected'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('unselected');

    await review('uncertain');
    portal.behaviors.set('uncertain', 'lost');
    assert.equal((await send('uncertain')).status, 'verify_submission_status');
    const lost = await journal('uncertain');
    assert.deepEqual(await counters('uncertain'), { requests: 1, acceptedCount: 1 });
    assert.ok(lost.accepted.confirmation);
    await review('held');
    assert.equal((await send('held')).status, 'verify_previous');
    await fixture.restart();
    await fixture.verifyAttention();
    assert.equal((await fixture.labRequest('track-settings')).enabled, true);
    assert.deepEqual(await journal('uncertain'), lost);
    assert.equal((await cli('submission', 'inspect', '--id', 'uncertain')).status, 'verify_submission_status');
    assert.equal((await cli('store', 'job-get', '--id', 'uncertain')).status, 'awaiting_review');
    await assert.rejects(send('uncertain'), error => /verify submission status before another attempt/.test(error.stderr));
    assert.deepEqual(await journal('uncertain'), lost);
    assert.equal((await send('held')).status, 'verify_previous');
    await didNotSend('held');
    await review('manual-held', true);
    const unrelated = await (await approve(fixture, 'manual-held', revisions.get('manual-held'))).confirm();
    await confirmed('manual-held', await browser.submitApprovedManual('manual-held', revisions.get('manual-held'), unrelated.approvalId, file));
    assert.equal((await send('held')).status, 'verify_previous');
    await didNotSend('held');
    assert.deepEqual(await cli('submission', 'track-verify', '--id', 'waiting'), waitingReceipt);
    await confirmed('uncertain', await cli('submission', 'track-verify', '--id', 'uncertain'));
    await fixture.reloadSettings();
    await fixture.setTrackSelected(primaryTrack, false);
    assert.equal((await fixture.labRequest('track-settings')).enabled, true);
    await assert.rejects(send('held'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('held');
    assert.deepEqual(await journal('uncertain'), lost);
    t.diagnostic(JSON.stringify({
      portal: Object.fromEntries(await Promise.all(ids.map(async id => [id, await counters(id)]))),
      manualBeforeApproval: 0, changedManualReview: 0, changedConditionalBranch: 0,
      autoWhileHeldAfterRestart: 0, duplicateAfterRestart: 0, revokedScope: 0,
      trackOptIns: 1, trackPerJobApprovals: 0, exactReceiptsVerified: 5,
    }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
    t.diagnostic(`Greenhouse approval journeys ${Math.round(performance.now() - started)}ms`);
  }
});

test('the retained browser fixture binds the multistep review and accepted résumé', { timeout: 90_000 }, async t => {
  const started = performance.now();
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-retained-review-'));
  let fixture;
  try {
    const id = 'retained', mode = 'onsite';
    fixture = await normalHarness(directory, plugin, [id], { loopbackHttp: true, existingTab: true, greenhouseVariant: { [id]: mode } });
    const setup = await fixture.seed([id]);
    await seedGreenhouseAnswers(fixture);
    await fixture.launch();
    const answers = Object.keys(greenhouseAnswers[mode]).map(field => [field, greenhouseAnswerKey(mode, field)]);
    const jobRevision = await prepareReview(fixture, id, setup, true, { answers });
    const attachment = { resumeId: setup.resume.id, resumeRevision: setup.resume.revision, digest: 'sha256:' + hash(fictionalResume) };
    const input = await fixture.file({ jobId: id, jobRevision, attachment });
    const submit = () => fixture.cli('submission', 'track-send', '--input', input);
    const record = () => fixture.portal.records.get(id);
    await assert.rejects(submit(), error => /Track Auto-submit is off/.test(error.stderr));
    assert.equal(record().requests, 0);
    await fixture.selectTrack();
    await fixture.setOptIn(true);
    await fixture.browser.operate('fill', { jobId: id, field: 'office', value: 'Altered fictional office' });
    assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' });
    assert.equal(record().requests, 0);
    assert.equal(record().acceptedCount, 0);
    assert.equal((await fixture.cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
    await fixture.browser.operate('fill', { jobId: id, field: 'office', value: greenhouseAnswers.onsite.office });
    const result = await submit();
    assert.equal(result.status, 'confirmed_submitted');
    assert.equal(record().requests, 1);
    assert.equal(record().acceptedCount, 1);
    assert.equal(record().accepted.attachmentDigest, attachment.digest);
    assert.equal(result.receiptId, 'receipt:' + hash(`${id}:${record().accepted.attempt}`));
    t.diagnostic(JSON.stringify({ beforeOptIn: 0, changedReview: 0, restoredRequests: 1, restoredAccepted: 1 }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
    t.diagnostic(`Greenhouse retained browser ${Math.round(performance.now() - started)}ms`);
  }
});
