import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { canonicalFixtureSubmissionObservation } from '../runtime/workspace-core/submission-fingerprint.js';
import { exec } from './normal_handoff_browser_support.mjs';
import { installNormalPackage, normalHarness } from './normal_handoff_store_support.mjs';
import { fictionalFacts, fictionalResume } from './normal_handoff_portal_support.mjs';
import { portalJournal, verifyPortalRun } from './track_auto_portal_support.mjs';

async function prepareReview(fixture, jobId, setup, initialFill = false, options = {}) {
  const { cli, file, browser, portal, executable } = fixture;
  const url = portal.origin + '/jobs/' + jobId;
  const { job } = await cli('task', 'intake', '--input',
    await file({ url, role: 'Fictional Systems Engineer', company: 'Fictional Engineering', ats: 'greenhouse' }));
  const selected = await cli('task', 'select', '--id', jobId, '--expected-revision', String(job.revision), '--owner-confirmed');
  const { attempt } = await cli('attempt', 'start', '--id', jobId, '--owner', 'Fictional session',
    '--expected-revision', String(selected.job.revision));
  assert.equal(attempt.job.id, jobId);
  options.onAttempt?.(attempt);
  if (initialFill) {
    const authority = await cli('store', 'application-authority-status');
    await cli('store', 'application-authority-set', '--expected-revision', String(authority.revision), '--input',
      await file({ runId: setup.run.runId, mode: 'autofill_to_review', jobIds: [jobId], sensitiveAnswerRefs: [], durationMinutes: 10 }));
  }
  await browser.operate('open', { jobId, url });
  const initial = await browser.operate('inspect', { jobId });
  const { decision } = await cli('attempt', 'authority-evaluate', '--input', await file({
    destinationUrl: url, operations: ['fill_canonical_profile', 'upload_managed_resume', 'navigate_non_final'],
    answerRefs: [], sensitiveAnswerRefs: [], interrupts: { missingOrUncertainData: false, captcha: false, mfa: false,
      emailVerification: false, providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false },
  }));
  assert.equal(decision.authorized, true);
  for (const [field, value] of Object.entries(fictionalFacts)) assert.equal((await browser.operate('fill', { jobId, field, value })).verified, true);
  assert.equal((await browser.operate('upload', { jobId, resumeId: attempt.resume.id, resumeRevision: attempt.resume.revision,
    path: attempt.resume.path })).accepted, true);
  const advanced = await browser.operate('continue', { jobId });
  if (['missing', 'consent'].includes(jobId)) {
    assert.equal(advanced.atReview, false);
    assert.equal((await browser.operate('inspect', { jobId })).freshConsent, jobId === 'consent');
    await assert.rejects(browser.operate('submit', { jobId, jobRevision: String(attempt.job.revision) }), /complete current review/);
    await cli('attempt', 'handoff', '--status', 'needs_info', '--input', await file({ status: 'active' }));
    return;
  }
  assert.equal(advanced.atReview, true);
  const current = await browser.operate('inspect', { jobId });
  const input = await file({ attemptRevision: attempt.job.revision, platformFamily: 'greenhouse', observationRevision: current.observationRevision,
    complete: true, inventories: [{ controls: initial.controlInventory }, { controls: current.controlInventory }],
    verifiedStates: current.verifiedStates, finalControlState: current.finalControlState, adapterState: 'accessible',
    uploadCapability: 'available', validationErrorControlIds: [] });
  const { stdout } = await exec(process.execPath, [join(executable, '..', 'readiness-packet.mjs'), '--input', input]);
  const packet = JSON.parse(stdout);
  assert.equal(packet.readiness.status, 'ready');
  const handoffPacket = { status: 'review', readinessInput: packet.readinessInput, attemptRevision: attempt.job.revision,
    ...(portal.existingTab ? { fixtureReviewAck: current.fixtureReviewAck } : {}) };
  const shouldBind = await options.beforeHandoff?.({ attempt, handoffPacket }) ?? true;
  const handoff = await cli('attempt', 'handoff', '--status', 'awaiting_review', '--input',
    await file(handoffPacket));
  assert.equal(handoff.event, 'handed_off');
  if (portal.existingTab) assert.equal(handoff.trackReviewBound, shouldBind);
  const saved = await cli('store', 'job-get', '--id', jobId);
  assert.equal(saved.status, 'awaiting_review');
  return String(saved.revision);
}

test('packaged fictional HTTPS handoff uses the ordinary router and exact Track outcome', { timeout: 150_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'normal-handoff-test-'));
  let fixture;
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    fixture = await normalHarness(directory, plugin, ['waiting', 'later', 'held', 'after', 'outside', 'missing', 'consent', 'post-check']);
    const setup = await fixture.seed(['waiting', 'later', 'held', 'after', 'missing', 'consent', 'post-check']);
    await fixture.launch();
    assert.equal(await fixture.toggle().isChecked(), false);
    let waitingResume;
    const waiting = await prepareReview(fixture, 'waiting', setup, true, { onAttempt: attempt => { waitingResume = attempt.resume; } });
    const submit = (jobId, jobRevision) => fixture.browser.operate('submit', { jobId, jobRevision });
    const count = jobId => fixture.portal.records.get(jobId).requests;
    await assert.rejects(submit('waiting', waiting), error => /Track Auto-submit is off/.test(error.stderr));
    assert.equal(count('waiting'), 0);
    await fixture.selectTrack();
    await fixture.setOptIn(true);
    await fixture.browser.operate('fill', { jobId: 'waiting', field: 'phone', value: '2025550143' });
    assert.deepEqual(await submit('waiting', waiting), { status: 'stopped', reason: 'review_changed' });
    const direct = async () => fixture.cli('submission', 'track-send', '--input', await fixture.file({
      jobId: 'waiting', jobRevision: waiting, ...await fixture.browser.testCurrentReview('waiting'),
    }));
    await assert.rejects(direct(), error => /browser review or accepted attachment changed/.test(error.stderr));
    assert.equal(count('waiting'), 0);
    await fixture.browser.operate('fill', { jobId: 'waiting', field: 'phone', value: fictionalFacts.phone });
    await fixture.browser.clearTestAttachment('waiting');
    await fixture.browser.operate('upload', { jobId: 'waiting', resumeId: waitingResume.id,
      resumeRevision: waitingResume.revision, path: waitingResume.path });
    assert.notEqual((await fixture.browser.testCurrentReview('waiting')).attachment.acceptance,
      fixture.browser.testReview('waiting').attachment.acceptance);
    await assert.rejects(direct(), error => /browser review or accepted attachment changed/.test(error.stderr));
    assert.equal(count('waiting'), 0);
    fixture.browser.restoreFrozenTestAttachment('waiting');
    await fixture.browser.restoreTestAttachment('waiting');
    const first = await submit('waiting', waiting);
    assert.equal(first.status, 'confirmed_submitted');
    assert.match(first.receiptId, /^receipt:/);
    assert.equal(count('waiting'), 1);
    const later = await prepareReview(fixture, 'later', setup);
    await fixture.setOptIn(false);
    await assert.rejects(submit('later', later), error => /Track Auto-submit is off/.test(error.stderr));
    assert.equal(count('later'), 0);
    await fixture.setOptIn(true);
    fixture.browser.setBeforeActivation(page => page.locator('#phone').fill('2025550143'));
    assert.deepEqual(await submit('later', later), { status: 'stopped', reason: 'review_changed' });
    fixture.browser.setBeforeActivation(undefined);
    assert.equal(count('later'), 0);
    await fixture.browser.operate('fill', { jobId: 'later', field: 'phone', value: fictionalFacts.phone });
    fixture.browser.setBeforeActivation(page => page.locator('form').evaluate(form => { form.action = '/jobs/waiting/submit'; }));
    assert.deepEqual(await submit('later', later), { status: 'stopped', reason: 'review_changed' });
    fixture.browser.setBeforeActivation(undefined);
    await assert.rejects(submit('later', later), /destination changed/);
    // The fixture owner restores the review in the test; sending remains an exact one-use operation.
    await fixture.browser.restoreTestDestination('later');
    fixture.browser.setBeforeActivation(page => page.locator('#upload').evaluate(field => { field.value = ''; }));
    assert.deepEqual(await submit('later', later), { status: 'stopped', reason: 'review_changed' });
    fixture.browser.setBeforeActivation(undefined);
    assert.equal(count('later'), 0);
    await fixture.browser.restoreTestAttachment('later');
    for (const replacementId of ['replacement-submit', 'submit']) {
      let original, replaced;
      fixture.browser.setAfterReviewCheck(async (jobId, page) => {
        assert.equal(jobId, 'later');
        original = await page.locator('#submit').elementHandle();
        replaced = await original.evaluate((button, id) => {
          const replacement = button.cloneNode(true);
          replacement.id = id;
          button.replaceWith(replacement);
          return replacement.isConnected && !button.isConnected && replacement.textContent === button.textContent;
        }, replacementId);
      });
      assert.deepEqual(await submit('later', later), { status: 'stopped', reason: 'review_changed' });
      fixture.browser.setAfterReviewCheck(undefined);
      assert.equal(replaced, true);
      assert.equal(count('later'), 0);
      assert.equal((await fixture.cli('submission', 'inspect', '--id', 'later')).status, 'no_agent_attempt');
      assert.equal((await fixture.cli('store', 'job-get', '--id', 'later')).status, 'awaiting_review');
      await original.evaluate((button, id) => document.getElementById(id).replaceWith(button), replacementId);
      await original.dispose();
    }
    assert.equal((await submit('later', later)).status, 'confirmed_submitted');
    assert.equal(count('later'), 1);
    const held = await prepareReview(fixture, 'held', setup);
    const profile = await fixture.cli('store', 'profile-inspect');
    await fixture.cli('store', 'profile-patch', '--expected-revision', String(profile.revision), '--source', 'user',
      '--input', await fixture.file({ applicationPreferences: { submitAfterApproval: true } }));
    const exactManual = await fixture.browser.manualSelection('held', held, fixture.file);
    const manualPacket = await fixture.file({ jobs: [exactManual] });
    const preview = await fixture.cli('submission', 'preview', '--input', manualPacket);
    const approved = await fixture.cli('submission', 'approve', '--preview', preview.previewId, '--input', manualPacket, '--owner-confirmed');
    fixture.portal.behaviors.set('held', 'lost');
    assert.equal((await submit('held', held)).status, 'verify_submission_status');
    assert.equal(count('held'), 1);
    await fixture.restart();
    await fixture.setOptIn(false);
    await fixture.setOptIn(true);
    await fixture.verifyAttention();
    assert.equal((await fixture.cli('store', 'job-get', '--id', 'held')).status, 'awaiting_review');
    const after = await prepareReview(fixture, 'after', setup);
    assert.equal((await submit('after', after)).status, 'verify_previous');
    assert.equal(count('after'), 0);
    await assert.rejects(fixture.cli('submission', 'claim', '--approval', approved.approvalId,
      '--input', await fixture.file(exactManual)), error => /verify submission status before another attempt/.test(error.stderr));
    fixture.portal.behaviors.set('held', 'wrong-proof');
    assert.equal((await fixture.cli('submission', 'track-verify', '--id', 'held')).status, 'verify_submission_status');
    assert.equal((await submit('after', after)).status, 'verify_previous');
    fixture.portal.behaviors.delete('held');
    const outside = await prepareReview(fixture, 'outside', setup, true);
    await assert.rejects(submit('outside', outside), error => /outside the selected Track scope/.test(error.stderr));
    assert.equal(count('outside'), 0);
    const prior = await fixture.cli('submission', 'inspect', '--id', 'held');
    assert.equal(prior.status, 'verify_submission_status');
    const manual = await fixture.browser.submitManual('outside', outside, fixture.file);
    assert.equal(manual.status, 'confirmed_submitted');
    assert.equal(count('outside'), 1);
    const proof = await fixture.cli('submission', 'track-verify', '--id', 'held');
    assert.equal(proof.status, 'confirmed_submitted');
    assert.equal((await fixture.cli('store', 'job-get', '--id', 'held')).status, 'applied');
    assert.equal((await fixture.cli('submission', 'track-verify', '--id', 'held')).receiptId, proof.receiptId);
    assert.equal(count('held'), 1);
    assert.equal((await submit('after', after)).status, 'confirmed_submitted');
    assert.equal(count('after'), 1);
    for (const id of ['missing', 'consent']) {
      fixture.portal.behaviors.set(id, id);
      await prepareReview(fixture, id, setup);
      assert.equal(count(id), 0);
    }
    const postCheck = 'post-check';
    const postCheckRevision = await prepareReview(fixture, postCheck, setup);
    const completeUpload = await fixture.browser.deferTestUpload(postCheck);
    let changedAfterCheck = false;
    fixture.browser.setAfterReviewCheck(async jobId => {
      assert.equal(jobId, postCheck);
      await completeUpload();
      const currentAttachment = (await fixture.browser.testCurrentReview(jobId)).attachment;
      const frozen = fixture.browser.testReview(jobId).attachment;
      assert.equal(currentAttachment.digest, frozen.digest);
      assert.notEqual(currentAttachment.acceptance, frozen.acceptance);
      changedAfterCheck = true;
    });
    assert.deepEqual(await submit(postCheck, postCheckRevision), { status: 'stopped', reason: 'review_changed' });
    fixture.browser.setAfterReviewCheck(undefined);
    assert.equal(changedAfterCheck, true);
    assert.equal(count(postCheck), 0);
    assert.equal((await fixture.cli('submission', 'inspect', '--id', postCheck)).status, 'no_agent_attempt');
    assert.equal((await fixture.cli('store', 'job-get', '--id', postCheck)).status, 'awaiting_review');
    t.diagnostic(JSON.stringify({ off: 0, editedWaitingDraft: 0, suppliedHttpsReplacement: 0, sameBytesNewAcceptance: 0,
      sameBytesReplacementAfterFinalCheck: 0, replacedFinalControl: 0, replacedFinalControlWithSameId: 0,
      waiting: 1, later: 1, revoked: 0, changed: 0, changedDestination: 0, changedAttachment: 0, lost: 1, whileHeld: 0,
      wrongProof: 0, unselectedTrack: 0, manualDuplicate: 0, unrelatedManual: 1, originalAfterProof: 1, nextAfterProof: 1, missing: 0, consent: 0 }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

test('HTTP handoff requires the exact bound fictional Store, origin and posting', { timeout: 150_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'normal-handoff-http-test-'));
  let fixture;
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    const formChanges = [
      ['button-type', '#submit', 'type', 'button'],
      ['field-name', '#phone', 'name', 'alternate-phone'],
      ['field-validity-name', '#phone', 'name', 'checkValidity'],
      ['field-query-name', '#phone', 'name', 'querySelectorAll'],
      ['form-method', 'form', 'method', 'get'],
      ['submit-method', '#submit', 'formmethod', 'get'],
    ];
    const jobs = ['waiting', 'replacement', 'pre-handoff', 'retry', ...formChanges.map(([id]) => id)];
    fixture = await normalHarness(directory, plugin, jobs, { loopbackHttp: true, existingTab: true });
    const setup = await fixture.seed(jobs);
    await fixture.launch();
    const jobRevision = await prepareReview(fixture, 'waiting', setup, true);
    await fixture.selectTrack();
    await fixture.setOptIn(true);
    const observation = { destination: fixture.portal.origin + '/jobs/waiting', complete: true, jobIdentity: 'waiting',
      finalControl: { id: 'submit', label: 'Submit application', enabled: true },
      controls: [{ id: 'name', kind: 'text', value: fictionalFacts.name }] };
    const packet = { jobId: 'waiting', jobRevision, observation };
    const privateInput = await fixture.file(packet);
    await assert.rejects(fixture.cli('submission', 'fingerprint', '--input', privateInput),
      error => /exact observed form values are required/.test(error.stderr));

    const trackPacket = { ...packet, attachment: { resumeId: setup.resume.id, resumeRevision: setup.resume.revision,
      digest: 'sha256:' + 'a'.repeat(64), acceptance: 'b'.repeat(64) } };
    const boundInput = await fixture.file(trackPacket);
    const { JOB_APPLY_NORMAL_HANDOFF_FIXTURE: _binding, ...unbound } = fixture.env;
    await assert.rejects(exec(process.execPath, [fixture.executable, 'submission', '--root', fixture.root, 'track-send',
      '--input', boundInput], { env: unbound }), error => /only in the bound fictional fixture/.test(error.stderr));

    for (const destination of ['http://127.0.0.1:1/jobs/waiting', fixture.portal.origin + '/jobs/replacement'])
      assert.throws(() => canonicalFixtureSubmissionObservation({ ...observation, destination }, observation.destination),
        /exact observed form values are required/);
    assert.equal(fixture.portal.records.get('waiting').requests, 0);
    const attachment = { resumeId: setup.resume.id, resumeRevision: setup.resume.revision,
      digest: 'sha256:' + createHash('sha256').update(fictionalResume).digest('hex') };
    const currentReview = await fixture.file({ jobId: 'waiting', jobRevision, attachment });
    const send = () => fixture.cli('submission', 'track-send', '--input', currentReview);
    await fixture.browser.operate('fill', { jobId: 'waiting', field: 'phone', value: '2025550143' });
    const injected = fixture.browser.testReview('waiting');
    injected.observation.controls.find(field => field.id === 'phone').value = '2025550143';
    const substitute = await fixture.file({ jobId: 'waiting', jobRevision, ...injected });
    await assert.rejects(fixture.cli('submission', 'track-send', '--input', substitute),
      error => /invalid submission request/.test(error.stderr));
    assert.deepEqual(await send(), { status: 'stopped', reason: 'review_changed' });
    assert.equal(fixture.portal.records.get('waiting').requests, 0);
    await fixture.browser.operate('fill', { jobId: 'waiting', field: 'phone', value: fictionalFacts.phone });
    await fixture.browser.changeTestSubmitDestination('waiting', '/jobs/replacement/submit');
    assert.deepEqual(await send(), { status: 'stopped', reason: 'review_changed' });
    assert.equal(fixture.portal.records.get('waiting').requests, 0);
    assert.equal(fixture.portal.records.get('replacement').requests, 0);
    assert.equal((await fixture.cli('submission', 'inspect', '--id', 'waiting')).status, 'no_agent_attempt');
    assert.equal((await fixture.cli('store', 'job-get', '--id', 'waiting')).status, 'awaiting_review');
    await fixture.browser.changeTestSubmitDestination('waiting', null);
    const confirmed = await send();
    assert.equal(confirmed.status, 'confirmed_submitted');
    assert.equal(fixture.portal.records.get('waiting').requests, 1);
    for (const [id, selector, name, value] of formChanges) {
      const revision = await prepareReview(fixture, id, setup);
      const input = await fixture.file({ jobId: id, jobRevision: revision, attachment });
      const submit = () => fixture.cli('submission', 'track-send', '--input', input);
      const restore = await fixture.browser.changeTestFormAttribute(id, selector, name, value);
      assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' }, id);
      assert.deepEqual(await restore(), { requests: 0, navigations: 0 }, id);
      assert.deepEqual(fixture.portal.records.get(id), { requests: 0, accepted: null }, id);
      assert.equal((await fixture.cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt', id);
      assert.equal((await fixture.cli('store', 'job-get', '--id', id)).status, 'awaiting_review', id);
      assert.equal((await submit()).status, 'confirmed_submitted', id);
      assert.equal(fixture.portal.records.get(id).requests, 1, id);
      t.diagnostic(id + ': zero requests and navigations after change, one accepted send after restoration');
    }
    async function replaceReviewedPage(jobId, resume) {
      const original = fixture.browser.testReview(jobId);
      await fixture.browser.disconnectTestPage(jobId);
      await fixture.browser.operate('open', { jobId, url: fixture.portal.origin + '/jobs/' + jobId });
      for (const [field, value] of Object.entries(fictionalFacts)) await fixture.browser.operate('fill', { jobId, field, value });
      await fixture.browser.operate('upload', { jobId, resumeId: resume.id, resumeRevision: resume.revision, path: resume.path });
      assert.equal((await fixture.browser.operate('continue', { jobId })).atReview, true);
      const review = await fixture.browser.operate('inspect', { jobId });
      assert.deepEqual(fixture.browser.testReview(jobId).observation, original.observation);
      return review.fixtureReviewAck;
    }
    let acquiredResume;
    const replacing = 'replacement';
    const previousRevision = await prepareReview(fixture, replacing, setup, false, { onAttempt: attempt => { acquiredResume = attempt.resume; } });
    await replaceReviewedPage(replacing, acquiredResume);
    const replacement = await fixture.file({ jobId: replacing, jobRevision: previousRevision, attachment });
    await assert.rejects(fixture.cli('submission', 'track-send', '--input', replacement),
      error => /exact browser review is unavailable/.test(error.stderr));
    assert.equal(fixture.portal.records.get(replacing).requests, 0);
    assert.equal((await fixture.cli('store', 'job-get', '--id', replacing)).status, 'awaiting_review');
    const before = 'pre-handoff';
    const beforeRevision = await prepareReview(fixture, before, setup, false, { beforeHandoff: async ({ attempt, handoffPacket }) => {
      assert.notEqual(await replaceReviewedPage(before, attempt.resume), handoffPacket.fixtureReviewAck);
      return false;
    } });
    await assert.rejects(fixture.cli('submission', 'track-send', '--input',
      await fixture.file({ jobId: before, jobRevision: beforeRevision, attachment })),
      error => /exact browser review was not retained for this handoff/.test(error.stderr));
    assert.equal(fixture.portal.records.get(before).requests, 0);

    const retry = 'retry';
    const retryRevision = await prepareReview(fixture, retry, setup, false, { beforeHandoff: async ({ attempt, handoffPacket }) => {
      await assert.rejects(fixture.cli('attempt', 'handoff', '--status', 'awaiting_review', '--input',
        await fixture.file({ ...handoffPacket, readinessInput: null })));
      assert.equal(fixture.portal.records.get(retry).requests, 0);
      const newAck = await replaceReviewedPage(retry, attempt.resume);
      assert.notEqual(newAck, handoffPacket.fixtureReviewAck);
      handoffPacket.fixtureReviewAck = newAck;
    } });
    const retryOutcome = await fixture.cli('submission', 'track-send', '--input',
      await fixture.file({ jobId: retry, jobRevision: retryRevision, attachment }));
    assert.equal(retryOutcome.status, 'confirmed_submitted');
    assert.equal(fixture.portal.records.get(retry).requests, 1);
    await fixture.portal.close();
    assert.deepEqual(await fixture.cli('submission', 'track-verify', '--id', 'waiting'), confirmed);
    assert.equal(fixture.portal.records.get('waiting').requests, 1);
    t.diagnostic(JSON.stringify({ ordinaryHttp: 0, unboundHttp: 0, wrongOrigin: 0, wrongPosting: 0, editedReview: 0,
      suppliedReplacement: 0, identicalReplacementTab: 0, replacedBeforeHandoff: 0, failedReadiness: 0, recoveredWithNewReview: 1,
      changedEffectiveDestination: 0, alternatePostingRequests: 0, exactBoundHttp: 1, confirmedWhilePortalOffline: 1 }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

test('the normal fixture checks the native lock before starting resources', async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'normal-handoff-lock-preflight-'));
  try {
    const helper = new URL('./normal_handoff_store_support.mjs', import.meta.url).href;
    const run = `
      const { normalHarness } = await import(process.argv[1]);
      const root = process.argv[2];
      try {
        const fixture = await normalHarness(root, root, ['waiting'], { loopbackHttp: true, browserless: true });
        await fixture.dispose();
      } catch (error) { console.error(error.message); process.exitCode = 1; }
    `;
    await assert.rejects(exec(process.execPath, ['--input-type=module', '--eval', run, helper, directory], { timeout: 5000 }),
      error => error.code === 1 && error.stderr.trim() === 'Packaged native lock directory is unavailable');
    assert.deepEqual(await readdir(directory), []);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('the existing Chrome launcher preserves a caller-owned binding file', async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'normal-handoff-collision-'));
  try {
    const binding = join(directory, 'binding.json');
    const original = '{"ownedBy":"caller"}\n';
    await writeFile(binding, original, { mode: 0o600, flag: 'wx' });
    const { CI: _ci, ...env } = process.env;
    const launcher = fileURLToPath(new URL('../tools/local-normal-handoff-existing-chrome.mjs', import.meta.url));
    await assert.rejects(exec(process.execPath, [launcher, binding], { env, timeout: 5000 }), /EEXIST/);
    assert.equal(await readFile(binding, 'utf8'), original);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

async function prepareLabReview(form) {
  await form.getByRole('button', { name: 'Load fictional answers and résumé', exact: true }).click();
  await form.getByText('Fictional answers and résumé loaded.', { exact: true }).waitFor();
  await form.getByRole('button', { name: 'Continue', exact: true }).click();
  await form.getByRole('heading', { name: 'Review application', exact: true }).waitFor();
}

test('both automatic fixture paths honor one durable hold in a shared Store', { timeout: 150_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'shared-auto-send-'));
  let fixture;
  const release = Promise.withResolvers();
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    fixture = await normalHarness(directory, plugin, ['uncertain', 'waiting', 'manual', 'revoked'], { labFault: 'drop_reply' });
    const setup = await fixture.seed(['uncertain', 'waiting', 'manual', 'revoked']);
    const labTrack = await fixture.cli('store', 'track-create', '--input', await fixture.file({ name: 'Fictional Engineering' }));
    await fixture.launch();
    const settings = await fixture.labRequest('track-settings');
    await fixture.labRequest('set-track-auto', { enabled: true, trackIds: [setup.track.id, labTrack.id], expectedGeneration: settings.generation });
    const uncertain = await prepareReview(fixture, 'uncertain', setup);
    const waiting = await prepareReview(fixture, 'waiting', setup);
    const manual = await prepareReview(fixture, 'manual', setup);
    const revoked = await prepareReview(fixture, 'revoked', setup);
    const { revision } = await fixture.cli('store', 'profile-inspect');
    await fixture.cli('store', 'profile-patch', '--expected-revision', String(revision), '--source', 'user',
      '--input', await fixture.file({ applicationPreferences: { submitAfterApproval: true } }));
    const submit = (jobId, jobRevision) => fixture.browser.operate('submit', { jobId, jobRevision });
    const ordinaryCount = jobId => fixture.portal.records.get(jobId).requests;
    const { runs: [labRun] } = await fixture.labRequest('start-track-auto', { jobIds: ['greenhouse-demo'] });
    const labForm = await fixture.browser.settingsPage(labRun.url);
    const shown = text => labForm.getByRole('status').filter({ hasText: text }).waitFor({ timeout: 12000 });
    const priorClaim = Promise.withResolvers();
    await labForm.route('**/__qa/track-auto/activate', async route => {
      priorClaim.resolve(route.request().postDataJSON().claimId);
      await release.promise;
      await route.continue();
    }, { times: 1 });
    await prepareLabReview(labForm);
    assert.match(await priorClaim.promise, /^[a-f0-9-]{36}$/);
    assert.equal((await fixture.labRequest()).trackAuto.jobs[0].status, 'claimed');
    fixture.portal.behaviors.set('uncertain', 'lost');
    assert.equal((await submit('uncertain', uncertain)).status, 'verify_submission_status');
    assert.equal(ordinaryCount('uncertain'), 1);
    const refusedActivation = labForm.waitForResponse(response => response.url().endsWith('/__qa/track-auto/activate'));
    release.resolve();
    assert.deepEqual(await (await refusedActivation).json(), { status: 'waiting', reason: 'verify_previous' });
    await shown('Verify the previous submission before continuing.');
    assert.equal((await portalJournal(fixture.lab, labRun)).requests, 0);
    await fixture.restart();
    await fixture.setOptIn(false);
    await fixture.setOptIn(true);
    assert.equal((await fixture.labRequest()).trackAuto.jobs[0].reason, 'verify_previous');
    assert.equal((await portalJournal(fixture.lab, labRun)).requests, 0);
    assert.equal((await fixture.browser.submitManual('manual', manual, fixture.file)).status, 'confirmed_submitted');
    assert.equal(ordinaryCount('manual'), 1);

    fixture.portal.behaviors.delete('uncertain');
    assert.equal((await fixture.cli('submission', 'track-verify', '--id', 'uncertain')).status, 'confirmed_submitted');
    await shown('Verify submission status.');
    const labAccepted = await portalJournal(fixture.lab, labRun);
    assert.equal(labAccepted.requests, 1);
    assert.ok(labAccepted.accepted.confirmation);
    assert.equal((await submit('waiting', waiting)).status, 'verify_previous');
    assert.equal(ordinaryCount('waiting'), 0);
    await fixture.restart();
    await fixture.setOptIn(false);
    await fixture.setOptIn(true);
    assert.equal((await submit('waiting', waiting)).status, 'verify_previous');
    assert.equal(ordinaryCount('waiting'), 0);
    const verified = await verifyPortalRun(fixture.lab, labRun);
    assert.equal(verified.status, 'confirmed_submitted');
    assert.match(verified.receiptId, /^receipt:/);
    assert.equal((await submit('waiting', waiting)).status, 'confirmed_submitted');
    assert.equal(ordinaryCount('waiting'), 1);
    assert.equal(ordinaryCount('uncertain'), 1);
    assert.deepEqual(await portalJournal(fixture.lab, labRun), labAccepted);

    await fixture.labRequest('set-approval', { enabled: true });
    const { runs: [manualRun] } = await fixture.labRequest('start', { jobIds: ['sample-forward-deployed-engineer'] });
    const manualForm = await fixture.browser.settingsPage(manualRun.url);
    await prepareLabReview(manualForm);
    await fixture.labRequest('check-reviews', {});
    const { batchId, batchRevision } = await fixture.labRequest('preview', {});
    await fixture.labRequest('approve', { batchId, batchRevision, ownerConfirmed: true });
    const lock = await open(join(fixture.lab, batchId, '.batch.lock'), 'r+');
    assert.equal(fixture.provider.tryLock(lock.fd), true);
    const manualExecution = fixture.labRequest('execute', { batchId });
    void manualExecution.catch(() => {});
    try {
      await fixture.reloadSettings();
      assert.equal(await fixture.toggle().isChecked(), true);
      await fixture.setOptIn(false);
      assert.equal((await fixture.labRequest('track-settings')).enabled, false);
    } finally {
      fixture.provider.unlock(lock.fd);
      await lock.close();
    }
    const approvedReport = await manualExecution;
    assert.equal(approvedReport.jobs[0].status, 'confirmed_submitted');
    assert.ok(JSON.parse(await readFile(join(fixture.lab, manualRun.runId, 'synthetic-portal-acceptance.json'), 'utf8')).claimId);
    await assert.rejects(submit('revoked', revoked), error => /Track Auto-submit is off/.test(error.stderr));
    assert.equal(ordinaryCount('revoked'), 0);
    t.diagnostic(JSON.stringify({ labPriorClaimDuringOrdinaryHold: 0, labWhileOrdinaryHeldAfterRestart: 0,
      ordinaryUncertainAccepted: 1, unrelatedManualWhileHeld: 1, labAcceptedAfterOrdinaryVerification: 1,
      ordinaryWhileLabHeld: 0, ordinaryWhileLabHeldAfterRestart: 0, ordinaryAfterLabVerification: 1,
      settingsRevokedWhileManualBatchLocked: true, ordinaryAfterRevocation: 0, approvedManualAfterRevocation: 1 }));
  } finally {
    release.resolve();
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});
