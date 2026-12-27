import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { NativeLiveSubmissionLedger } from '../runtime/store/native-live-submission-ledger.js';
import { NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { liveSubmissionJobKey } from '../runtime/workspace-core/live-submission.js';
import { leverAnswerKey, leverAnswers, leverContactFields, leverExpected, leverResume, seedLeverAnswers } from './normal_handoff_lever_variant.mjs';
import { prepareReview } from './normal_handoff_review_support.mjs';
import { installNormalPackage, normalHarness } from './normal_handoff_store_support.mjs';
import { standaloneAssembled } from '../apps/companion/standalone-assets.mjs';
import { prepareRequiredCompanion } from './workspace_next_browser_support.mjs';
import { portalJournal } from './track_auto_portal_support.mjs';

// Native runs share only the standalone build. Each journey assembles its own
// plugin and owns its Store, browser and portal. Release runs supply the plugin.
const installed = process.env.JOB_WORKSPACE_TEST_ROOT;
let companion;
if (installed === undefined) {
  before(async t => {
    const start = performance.now();
    let phase;
    try {
      companion = await prepareRequiredCompanion(process.env, message => { phase = message; });
    } catch (error) {
      const reason = error.killed ? 'killed' : Number.isInteger(error.code) ? 'exit ' + error.code : 'failed';
      assert.fail(`Lever setup: ${phase} (${reason} after ${Math.round(performance.now() - start)}ms)`);
    }
    assert.ok(await standaloneAssembled(join(companion.root, 'apps/companion')), 'Incomplete Lever Companion build');
    t.diagnostic(`Lever Companion setup ${Math.round(performance.now() - start)}ms`);
  });
  after(async () => { await companion?.cleanup(); });
}

async function leverPlugin(directory) {
  if (installed !== undefined) return installed;
  const { plugin } = await installNormalPackage(directory, { assembledOnly: true, companionRoot: companion.root });
  return plugin;
}

const hash = value => createHash('sha256').update(value).digest('hex');
const resumeDigest = 'sha256:' + hash(leverResume);
const confirmedAnswersDigest = 'sha256:' + hash(JSON.stringify(Object.keys(leverExpected).sort().map(field => [field, leverExpected[field]])));
const discovery = 'source.discovery_radio';
const initialOptionalRadio = 'fictional.optional-outreach';
const lateOptionalRadio = 'fictional.late-outreach';
const primaryTrack = 'Normal Handoff Engineering';
const labTrack = 'Fictional Engineering';
const counts = ({ requests, acceptedCount }) => ({ requests, acceptedCount });
const noRequests = { requests: 0, acceptedCount: 0 };
const oneAccepted = { requests: 1, acceptedCount: 1 };

async function reviewLever(fixture, id, setup, manualFill = false, includeOptionalRadio = false) {
  const { browser } = fixture;
  const preparedFixture = includeOptionalRadio ? {
    ...fixture,
    browser: { ...browser, async operate(operation, args) {
      const result = await browser.operate(operation, args);
      if (operation === 'open') await browser.addTestOptionalRadioGroup(id, initialOptionalRadio);
      return result;
    } },
  } : fixture;
  return prepareReview(preparedFixture, id, setup, manualFill, {
    contactFields: leverContactFields, answersOnFirstPage: true,
    beforeHandoff({ handoffPacket }) {
      if (includeOptionalRadio) handoffPacket.optionalFieldSkips = { [initialOptionalRadio]: 'not_authorized' };
    },
    answers: Object.keys(leverAnswers).map(field => [field, leverAnswerKey(field)]), checkRequired: true,
    onInitialForm(form) {
      assert.equal(form.stage, 'Job posting');
      assert.deepEqual(form.controlInventory.find(control => control.id === discovery),
        { id: discovery, role: 'radiogroup', required: true });
      if (includeOptionalRadio) {
        assert.deepEqual(form.controlInventory.find(control => control.id === initialOptionalRadio),
          { id: initialOptionalRadio, role: 'radiogroup', required: false });
        assert.ok(!form.verifiedStates.some(control => control.id === initialOptionalRadio));
      }
    },
  });
}

test('the fictional Lever form exercises both installed approval paths and shares the restart hold', { timeout: 210_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'lever-simulator-'));
  let fixture;
  try {
    const plugin = await leverPlugin(directory);
    const ids = ['manual', 'waiting', 'later', 'unselected', 'lost', 'held', 'manual-held'];
    fixture = await normalHarness(directory, plugin, ids, { platformFamily: 'lever' });
    const { browser, cli, file, portal } = fixture;
    const setup = await fixture.seed(['waiting', 'later', 'lost', 'held']);
    await cli('store', 'track-create', '--input', await file({ name: labTrack }));
    await seedLeverAnswers(fixture);
    await fixture.launch();
    assert.equal(await fixture.toggle().isChecked(), false);
    assert.deepEqual(await cli('submission', 'status'), { enabled: false });
    await fixture.enableManualApproval();
    assert.deepEqual(await cli('submission', 'status'), { enabled: true });

    const revisions = new Map();
    async function review(id, manualFill, includeOptionalRadio) {
      revisions.set(id, await reviewLever(fixture, id, setup, manualFill, includeOptionalRadio));
    }
    const journal = async id => (JSON.parse(await readFile(portal.journal, 'utf8')))[id];
    async function preview(id) {
      const item = await browser.manualSelection(id, revisions.get(id), file);
      const input = await file({ jobs: [item] });
      const result = await cli('submission', 'preview', '--input', input);
      assert.equal(result.status, 'awaiting_approval');
      return { input, approve: () => cli('submission', 'approve', '--preview', result.previewId, '--input', input, '--owner-confirmed') };
    }
    const sendManual = (id, approval) => browser.submitApprovedManual(id, revisions.get(id), approval.approvalId, file);
    const sendTrack = async id => cli('submission', 'track-send', '--input', await file({
      jobId: id, jobRevision: revisions.get(id), ...browser.testReview(id),
    }));
    const fillDiscovery = (jobId, value) => browser.operate('fill', { jobId, field: discovery, value });
    async function didNotSend(id) {
      const row = await journal(id);
      assert.deepEqual(counts(row), noRequests);
      assert.equal(row.accepted, null);
      assert.equal((await cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'awaiting_review');
    }
    const repo = new NativeJobsRepository(fixture.root, fixture.provider);
    const ledger = new NativeLiveSubmissionLedger(fixture.root);
    async function confirmed(id, result) {
      const row = await journal(id);
      assert.deepEqual(counts(row), oneAccepted);
      assert.equal(row.accepted.jobId, id);
      assert.equal(row.accepted.attachmentDigest, resumeDigest);
      assert.equal(row.answersDigest, confirmedAnswersDigest);
      const action = await repo.claimTransaction(() => ledger.read(liveSubmissionJobKey(id)));
      assert.equal(action.claimId, row.accepted.attempt);
      assert.equal(action.confirmation, row.accepted.confirmation);
      assert.equal(result.status, 'confirmed_submitted');
      assert.equal(result.receiptId, 'receipt:' + hash(`${id}:${row.accepted.attempt}`));
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'applied');
    }

    await review('manual', true);
    const initial = await preview('manual');
    await didNotSend('manual');
    const staleApproval = await initial.approve();
    assert.equal((await fillDiscovery('manual', 'Referral')).verified, true);
    await assert.rejects(sendManual('manual', staleApproval), error => /application changed after approval/.test(error.stderr));
    await didNotSend('manual');
    await fillDiscovery('manual', leverAnswers[discovery]);
    await confirmed('manual', await sendManual('manual', await (await preview('manual')).approve()));

    await review('waiting', true);
    await assert.rejects(sendTrack('waiting'), error => /Track Auto-submit is off/.test(error.stderr));
    await didNotSend('waiting');
    await fixture.selectTrack();
    await fixture.setTrackSelected(labTrack, true);
    await fixture.setOptIn(true);
    const binding = join(fixture.binding, 'normal-handoff.json');
    const provisioned = await readFile(binding, 'utf8');
    const { platformFamily, ...wrongFamily } = JSON.parse(provisioned);
    assert.equal(platformFamily, 'lever');
    try {
      await writeFile(binding, JSON.stringify({ ...wrongFamily, version: 2 }));
      await assert.rejects(sendTrack('waiting'), error => /fictional job does not match the portal/.test(error.stderr));
      await didNotSend('waiting');
    } finally { await writeFile(binding, provisioned); }
    const waiting = await sendTrack('waiting');
    await confirmed('waiting', waiting);

    await review('later', false, true);
    await fillDiscovery('later', 'Referral');
    assert.deepEqual(await sendTrack('later'), { status: 'stopped', reason: 'review_changed' });
    await didNotSend('later');
    await fillDiscovery('later', leverAnswers[discovery]);
    const restoreOption = await browser.changeTestFormAttribute('later', `[id="${initialOptionalRadio}-email"]`, 'value', 'mail');
    try {
      assert.deepEqual(await sendTrack('later'), { status: 'stopped', reason: 'review_changed' });
      await didNotSend('later');
    } finally { await restoreOption(); }
    let removeLateGroup;
    browser.setAfterReviewCheck(async jobId => {
      assert.equal(jobId, 'later');
      removeLateGroup = await browser.addTestOptionalRadioGroup(jobId, lateOptionalRadio);
    });
    try {
      assert.deepEqual(await sendTrack('later'), { status: 'stopped', reason: 'review_changed' });
      assert.equal(typeof removeLateGroup, 'function');
      await didNotSend('later');
    } finally {
      browser.setAfterReviewCheck(undefined);
      await removeLateGroup?.();
    }
    await confirmed('later', await sendTrack('later'));
    await review('unselected', true);
    await assert.rejects(sendTrack('unselected'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('unselected');

    await review('lost');
    const manualDuplicate = await preview('lost');
    portal.behaviors.set('lost', 'lost');
    assert.equal((await sendTrack('lost')).status, 'verify_submission_status');
    const original = await journal('lost');
    assert.deepEqual(counts(original), oneAccepted);
    assert.ok(original.accepted.confirmation);
    await review('held');
    assert.equal((await sendTrack('held')).status, 'verify_previous');
    await fixture.restart();
    await fixture.verifyAttention();
    await fixture.reloadSettings();
    await fixture.setOptIn(false);
    await fixture.setOptIn(true);
    assert.equal((await cli('submission', 'inspect', '--id', 'lost')).status, 'verify_submission_status');
    assert.equal((await cli('store', 'job-get', '--id', 'lost')).status, 'awaiting_review');
    await assert.rejects(sendTrack('lost'), error => /verify submission status before another attempt/.test(error.stderr));
    await assert.rejects(cli('submission', 'preview', '--input', manualDuplicate.input),
      error => /verify submission status before another attempt/.test(error.stderr));
    assert.deepEqual(await journal('lost'), original);
    assert.equal((await sendTrack('held')).status, 'verify_previous');
    await didNotSend('held');

    const { runs: [lab] } = await fixture.labRequest('start-track-auto', { jobIds: ['greenhouse-demo'] });
    const labForm = await browser.settingsPage(lab.url);
    await labForm.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
    await labForm.getByText('Fictional answers and résumé loaded.', { exact: true }).waitFor();
    await labForm.getByRole('button', { name: 'Continue', exact: true }).click();
    await labForm.getByText('Verify the previous submission before continuing.', { exact: true }).waitFor();
    assert.equal((await portalJournal(fixture.lab, lab)).requests, 0);

    await review('manual-held', true);
    await confirmed('manual-held', await sendManual('manual-held', await (await preview('manual-held')).approve()));
    portal.behaviors.set('lost', 'wrong-proof');
    assert.deepEqual(await cli('submission', 'track-verify', '--id', 'waiting'), waiting);
    assert.deepEqual(await cli('submission', 'track-verify', '--id', 'lost'), { status: 'verify_submission_status' });
    assert.equal((await sendTrack('held')).status, 'verify_previous');
    await didNotSend('held');
    portal.behaviors.delete('lost');
    await confirmed('lost', await cli('submission', 'track-verify', '--id', 'lost'));
    assert.deepEqual(await journal('lost'), original);

    await labForm.getByText('Fictional application submitted.', { exact: true }).waitFor();
    assert.equal((await portalJournal(fixture.lab, lab)).requests, 1);
    await fixture.reloadSettings();
    await fixture.setTrackSelected(primaryTrack, false);
    assert.equal((await fixture.labRequest('track-settings')).enabled, true);
    await assert.rejects(sendTrack('held'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('held');
    t.diagnostic(JSON.stringify({
      portal: Object.fromEntries(await Promise.all(ids.map(async id => [id, counts(await journal(id))]))),
      beforeManualApproval: 0, staleManual: 0, staleTrack: 0, changedOptionalRadioOption: 0,
      unreviewedRadioAfterFinalCheck: 0, wrongProviderBinding: 0, revokedTrack: 0,
      duplicateTrackAndManualAfterRestart: 0, autoWhileHeldAfterRestart: 0, labWhileHeld: 0, labAfterExactProof: 1,
      holdSurvivedOffOn: true, wrongAttemptVerified: false, trackApprovalsForWaitingAndLater: 0, exactReceipts: 5,
    }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

test('the retained Lever browser requires the exact reviewed radio choice and managed PDF', { timeout: 100_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'lever-retained-review-'));
  let fixture;
  try {
    const plugin = await leverPlugin(directory);
    const jobId = 'retained';
    fixture = await normalHarness(directory, plugin, [jobId], { platformFamily: 'lever', loopbackHttp: true, existingTab: true });
    const setup = await fixture.seed([jobId]);
    await seedLeverAnswers(fixture);
    await fixture.launch();
    const jobRevision = await reviewLever(fixture, jobId, setup, true, true);
    const attachment = { resumeId: setup.resume.id, resumeRevision: setup.resume.revision, digest: resumeDigest };
    const input = await fixture.file({ jobId, jobRevision, attachment });
    const submit = () => fixture.cli('submission', 'track-send', '--input', input);
    await fixture.selectTrack();
    await fixture.setOptIn(true);
    const fill = value => fixture.browser.operate('fill', { jobId, field: discovery, value });
    async function didNotSend() {
      assert.deepEqual(counts(fixture.portal.records.get(jobId)), noRequests);
      assert.equal(fixture.portal.records.get(jobId).accepted, null);
      assert.equal((await fixture.cli('submission', 'inspect', '--id', jobId)).status, 'no_agent_attempt');
      assert.equal((await fixture.cli('store', 'job-get', '--id', jobId)).status, 'awaiting_review');
    }
    await fill('Referral');
    assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' });
    await didNotSend();
    await fill(leverAnswers[discovery]);
    const restoreOption = await fixture.browser.changeTestFormAttribute(jobId, `[id="${initialOptionalRadio}-email"]`, 'value', 'mail');
    try {
      assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' });
      await didNotSend();
    } finally { await restoreOption(); }
    const removeLateGroup = await fixture.browser.addTestOptionalRadioGroup(jobId, lateOptionalRadio);
    try {
      assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' });
      await didNotSend();
    } finally { await removeLateGroup(); }
    const result = await submit();
    const row = fixture.portal.records.get(jobId);
    assert.deepEqual(counts(row), oneAccepted);
    assert.equal(row.accepted.attachmentDigest, resumeDigest);
    assert.equal(row.answersDigest, confirmedAnswersDigest);
    assert.equal(result.status, 'confirmed_submitted');
    assert.equal(result.receiptId, 'receipt:' + hash(`${jobId}:${row.accepted.attempt}`));
    t.diagnostic(JSON.stringify({
      changedRadio: noRequests, changedOptionalRadioOption: noRequests, unreviewedRadio: noRequests, restoredReview: oneAccepted,
    }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});
