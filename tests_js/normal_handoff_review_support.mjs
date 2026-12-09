import assert from 'node:assert/strict';
import { join } from 'node:path';
import { exec } from './normal_handoff_browser_support.mjs';

export function assertCarriedFieldStates(carried, currentStates) {
  const current = new Map(currentStates.map(state => [state.id, state.fingerprint]));
  for (const [id, fingerprint] of carried) {
    assert.ok(current.has(id), `carried field state disappeared: ${id}`);
    assert.equal(current.get(id), fingerprint, `carried field state changed: ${id}`);
  }
}

export async function prepareReview(fixture, jobId, setup, initialFill = false, options = {}) {
  const { cli, file, browser, portal, executable } = fixture;
  const url = portal.origin + '/jobs/' + jobId;
  const { platformFamily } = portal;
  const { job } = await cli('task', 'intake', '--input',
    await file({ url, role: 'Fictional Systems Engineer', company: 'Fictional Engineering', ats: platformFamily }));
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
  if (options.onInitialForm) options.onInitialForm(initial);
  const carriedState = new Map(initial.observedStateFingerprints.map(state => [state.id, state.fingerprint]));
  async function recordCurrentState(allowedChangedIds = []) {
    const observation = await browser.operate('inspect', { jobId });
    const current = new Map(observation.observedStateFingerprints.map(state => [state.id, state.fingerprint]));
    for (const [id, fingerprint] of carriedState) {
      assert.ok(current.has(id), `carried field state disappeared: ${id}`);
      if (!allowedChangedIds.includes(id)) assert.equal(current.get(id), fingerprint, `carried field state changed: ${id}`);
    }
    for (const state of observation.observedStateFingerprints) carriedState.set(state.id, state.fingerprint);
    return observation;
  }
  async function authorize(operations, answerRefs = []) {
    const { decision } = await cli('attempt', 'authority-evaluate', '--input', await file({
      destinationUrl: url, operations, answerRefs, sensitiveAnswerRefs: [],
      interrupts: { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
        providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false },
    }));
    assert.equal(decision.authorized, true);
  }
  await authorize(['fill_canonical_profile', 'upload_managed_resume', 'navigate_non_final']);
  const facts = await cli('store', 'resume-facts-get', '--resume-id', attempt.resume.id);
  assert.equal(facts.state, 'confirmed');
  assert.equal(facts.current, true);
  await options.beforeFirstField?.(browser, jobId);
  const contactFields = options.contactFields ?? ['name', 'email', 'phone'].map(field => [field, field]);
  for (const [field, fact] of contactFields) {
    assert.equal((await browser.operate('fill', { jobId, field, value: facts.facts[fact] })).verified, true);
    await recordCurrentState([field]);
    await options.afterFieldRecorded?.(field, browser, jobId);
  }
  assert.equal((await browser.operate('upload', { jobId, resumeId: attempt.resume.id, resumeRevision: attempt.resume.revision,
    path: attempt.resume.path })).accepted, true);
  await recordCurrentState(['resume']);
  async function fillAnswers() {
    for (const [field, key] of options.answers ?? []) {
      const seen = await browser.operate('inspect', { jobId });
      assert.ok(seen.controlInventory.some(control => control.id === field && control.required));
      if (options.checkRequired) assert.equal((await browser.operate('continue', { jobId })).atReview, false);
      await authorize(['fill_confirmed_answer'], [key]);
      const answer = await cli('store', 'answer-reveal', '--key', key);
      assert.equal(answer.state, 'confirmed');
      assert.equal((await browser.operate('fill', { jobId, field, value: answer.value })).verified, true);
      await recordCurrentState([field]);
    }
  }
  if (options.answersOnFirstPage) await fillAnswers();
  await options.beforeContinue?.(browser, jobId);
  let advanced = await browser.operate('continue', { jobId });
  await recordCurrentState();
  if (options.answers && !options.answersOnFirstPage) {
    assert.equal(advanced.atReview, false);
    assert.equal((await browser.operate('inspect', { jobId })).stage, 'Role questions');
    await fillAnswers();
    advanced = await browser.operate('continue', { jobId });
    await recordCurrentState();
  }
  if (['missing', 'consent'].includes(jobId)) {
    assert.equal(advanced.atReview, false);
    assert.equal((await browser.operate('inspect', { jobId })).freshConsent, jobId === 'consent');
    await assert.rejects(browser.operate('submit', { jobId, jobRevision: String(attempt.job.revision) }), /complete current review/);
    await cli('attempt', 'handoff', '--status', 'needs_info', '--input', await file({ status: 'active' }));
    return;
  }
  assert.equal(advanced.atReview, true);
  const current = await browser.operate('inspect', { jobId });
  assertCarriedFieldStates(carriedState, current.observedStateFingerprints);
  const input = await file({ attemptRevision: attempt.job.revision, platformFamily, observationRevision: current.observationRevision,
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
