import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { plain, read, readyPacket, setup, snapshot } from './workspace_native_claims_support.mjs';
import { fromJSON, text } from '../runtime/contracts/workspace/values.js';
import { ApplicationAuthorityService } from '../runtime/workspace-core/application-authority.js';
import { applicationSignInStatus } from '../runtime/workspace-core/application-sign-in.js';
import { ApplicationRunsService } from '../runtime/workspace-core/application-runs.js';
import { AttemptAuthority } from '../runtime/cli/attempt-authority.js';
import { JobTracksService } from '../runtime/workspace-core/job-tracks.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';
import { ResumeFactsService } from '../runtime/workspace-core/resume-facts.js';
import { TrackDiscoveryService } from '../runtime/workspace-core/track-discovery.js';
import { TrackWorkService } from '../runtime/workspace-core/track-work.js';

const posting = 'https://example.invalid/job';
const grant = { mode: 'autofill_to_review', jobIds: ['job'], sensitiveAnswerRefs: [],
  durationMinutes: 2, runId: 'run-fixture' };
const fill = { destinationUrl: posting, operations: ['fill_canonical_profile'], answerRefs: [], sensitiveAnswerRefs: [],
  interrupts: { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
    providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false } };
const observed = { state: 'present', draftIntact: true, authorityRevision: 1 };
const request = { ...fill, operations: ['solve_captcha'], interrupts: { ...fill.interrupts, captcha: true }, challenge: observed };
const resume = { ...fill, challenge: { ...observed, state: 'cleared' } };
const pending = { status: 'active', pendingFields: [{ question: 'Private question?', state: 'missing' }],
  handoffChecklist: ['resume_upload', 'required_question', 'required_question'] };
const handoff = (code = 'captcha-required', action = 'captcha') => ({
  status: 'active', blockers: [{ type: 'browser_handoff', code }], handoffChecklist: [action] });

async function configure(fixture, name, { queue = false, enabled = true, campaign = false } = {}) {
  const state = await setup(fixture, name);
  const now = () => state.clock.now;
  const profile = new ProfileService(state.repository, now);
  if (enabled) await profile.patch(fromJSON({ applicationPreferences: { allowCaptcha: true } }), 1n, 'user');
  const authority = new ApplicationAuthorityService(state.repository, now);
  if (!queue) await new ApplicationRunsService(state.repository, now).update(grant.runId, 1n, fromJSON({ jobIds: ['job'] }));
  await state.claims.select('job', 1n, true);
  const active = plain(await authority.set(fromJSON({ ...grant, ...(campaign ? { mode: 'campaign_to_review' } : {}) }), 0n));
  return { ...state, now, profile, authority, active };
}

async function acquire(state, revision = 2n) {
  const acquired = plain(await state.claims.acquire('job', text('Fixture'), revision));
  const check = async packet => plain(await new ApplicationAuthorityService(state.repository, state.now)
    .evaluate(fromJSON({ ...packet, jobId: 'job', claimToken: acquired.token })));
  return { ...acquired, check };
}

test('challenge recovery binds the current claim, original grant, exact posting and intact draft', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());

  await t.test('the broker requires fresh evidence, blocks replay and releases only the challenge step', async t => {
    const state = await configure(fixture, 'broker');
    const broker = new AttemptAuthority(state.claims, {}, state.authority);
    t.after(() => broker.close());
    await broker.acquire(fromJSON({ command: 'start', id: 'job', owner: 'Fixture', expectedRevision: 2 }));
    const dispatch = async input => plain((await broker.dispatch(fromJSON(input))).response);
    const check = async evaluation => (await dispatch({ command: 'authority-evaluate', evaluation })).decision;
    await dispatch({ command: 'progress', session: pending });
    const before = await snapshot(state.root);
    const { challenge, ...missing } = request;
    for (const packet of [missing, resume, { ...request, challenge: { ...challenge, draftIntact: false } },
      { ...request, challenge: { ...challenge, authorityRevision: 2 } }, { ...request, destinationUrl: posting + '?id=other' }]) {
      assert.equal((await check(packet)).authorized, false);
    }
    assert.deepEqual(await snapshot(state.root), before);
    const allowed = await check(request);
    assert.equal(allowed.authorized, true);
    assert.deepEqual(allowed.operations, request.operations);
    assert.equal(allowed.revision, state.active.revision);
    await dispatch({ command: 'progress', session: { status: 'active', pendingFields: [], handoffChecklist: [] } });
    const waiting = await read(state.root, 'sessions/job.json');
    assert.equal(waiting.browserHandoff.reasonCode, 'captcha-required');
    assert.equal(waiting.pendingFields.length, 1);
    assert.deepEqual(waiting.handoffChecklist, pending.handoffChecklist);
    await assert.rejects(dispatch({ command: 'handoff', status: 'awaiting_review',
      session: { status: 'review', readinessInput: readyPacket(3), handoffChecklist: [] } }), /agent-attested readiness/);
    for (const packet of [request, fill, { ...resume, challenge: { ...resume.challenge, draftIntact: false } },
      { ...resume, destinationUrl: 'https://example.invalid/other' }, { ...resume, answerRefs: ['unknown'] }]) {
      assert.equal((await check(packet)).authorized, false);
    }
    assert.deepEqual(await read(state.root, 'sessions/job.json'), waiting);
    assert.equal((await check(resume)).authorized, true);
    assert.equal((await check(resume)).authorized, false);
    assert.equal((await check({ ...fill, destinationUrl: posting + '/next-page' })).authorized, true);
    await dispatch({ command: 'handoff', status: 'needs_info', session: { status: 'active' } });
    const final = await read(state.root, 'sessions/job.json');
    assert.deepEqual(final.pendingFields, waiting.pendingFields);
    assert.deepEqual(final.handoffChecklist, pending.handoffChecklist);
    assert.equal(plain(await state.claims.status()).claim, null);
    assert.doesNotMatch(JSON.stringify(final), /Private question|PRIVATE-|example.invalid|claimToken|draftIntact/);
  });

  await t.test('verified clearance with no remaining actions ends at manual Review', async () => {
    const state = await configure(fixture, 'review-only');
    const { check, token } = await acquire(state);
    assert.equal((await check(request)).authorized, true);
    const cleared = { ...resume, operations: [] };
    assert.equal((await check({ ...cleared, answerRefs: ['unrelated'] })).authorized, false);
    const decision = await check(cleared);
    assert.equal(decision.authorized, true);
    assert.deepEqual(decision.operations, []);
    assert.equal((await check({ ...fill, interrupts: { ...fill.interrupts, finalAction: true } })).authorized, false);
    const result = plain(await state.claims.handoff('job', text(token), 'awaiting_review', fromJSON({
      status: 'review', handoffChecklist: [], readinessInput: readyPacket(3) }), 3n));
    assert.equal(result.job.status, 'awaiting_review');
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  for (const reason of ['permission-revoked', 'authority-revoked', 'grant-expired', 'grant-replaced', 'posting-edited']) {
    await t.test(reason + ' leaves the handoff intact', async () => {
      const state = await configure(fixture, reason);
      const first = await acquire(state);
      assert.equal((await first.check(request)).authorized, true);
      await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(handoff()), 3n);
      let revision = 4;
      if (reason === 'posting-edited') {
        revision = plain(await state.jobs.update('job', fromJSON({ url: posting + '-changed' }), 4n)).revision;
      }
      await state.claims.select('job', BigInt(revision), true);
      const next = await acquire(state, BigInt(revision + 1));
      if (reason === 'permission-revoked') await state.profile.patch(fromJSON({
        applicationPreferences: { allowCaptcha: false } }), 2n, 'user');
      if (reason === 'authority-revoked') await state.authority.revoke(1n);
      if (reason === 'grant-expired') state.clock.now = state.active.expiresAt;
      if (reason === 'grant-replaced') await state.authority.set(fromJSON(grant), 1n);
      const before = await snapshot(state.root);
      assert.equal((await next.check({ ...resume, destinationUrl: next.job.url })).authorized, false);
      assert.deepEqual(await snapshot(state.root), before);
      await state.claims.handoff('job', text(next.token), 'needs_info', fromJSON(handoff()), BigInt(next.job.revision));
      assert.equal(plain(await state.claims.status()).claim, null);
    });
  }

  for (const [name, options] of [['campaign', { campaign: true }], ['multi-job-run', { queue: true }]]) {
    await t.test(name + ' cannot use even an owner-enabled single-job challenge preference', async () => {
      const state = await configure(fixture, name, options);
      const { check, token } = await acquire(state);
      assert.equal((await check(fill)).authorized, true);
      assert.equal((await check(request)).authorized, false);
      await state.claims.handoff('job', text(token), 'needs_info', fromJSON(handoff()), 3n);
      assert.equal(plain(await state.authority.progress()).nextJob, null);
      assert.equal(plain(await state.claims.status()).claim, null);
    });
  }

  await t.test('replacing the grant cannot approve an interrupted attempt, even with its new revision', async () => {
    const state = await configure(fixture, 'replacement');
    const { check, token } = await acquire(state);
    assert.equal((await check(request)).authorized, true);
    const fresh = plain(await state.authority.set(fromJSON(grant), 1n));
    assert.equal((await check({ ...resume, challenge: { ...resume.challenge, authorityRevision: fresh.revision } })).authorized, false);
    await state.claims.handoff('job', text(token), 'needs_info', fromJSON(handoff()), 3n);
  });

  await t.test('an expired campaign does not reinstall a resolved challenge during Guided review', async () => {
    const state = await configure(fixture, 'expired-guided', { campaign: true, enabled: false });
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(handoff()), 3n);
    state.clock.now = state.active.expiresAt;
    assert.equal(plain(await state.authority.status()).mode, 'guided');
    await state.claims.select('job', 4n, true);
    const next = await acquire(state, 5n);
    await state.claims.handoff('job', text(next.token), 'awaiting_review', fromJSON({
      status: 'review', handoffChecklist: [], readinessInput: readyPacket(6) }), 6n);
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  await t.test('a stale profile falls back to Guided for review as well as status', async () => {
    const state = await configure(fixture, 'stale-guided', { campaign: true, enabled: false });
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(handoff()), 3n);
    await state.profile.patch(fromJSON({ applicationPreferences: { preferredBrowser: 'chrome' } }), 1n, 'user');
    assert.equal(plain(await state.authority.status()).status, 'stale');
    await state.claims.select('job', 4n, true);
    const next = await acquire(state, 5n);
    assert.equal((await next.check(resume)).authorized, false);
    await state.claims.handoff('job', text(next.token), 'awaiting_review', fromJSON({
      status: 'review', handoffChecklist: [], readinessInput: readyPacket(6) }), 6n);
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  await t.test('fresh form evidence lets a manual step replace a completed upload', async () => {
    const state = await configure(fixture, 'accepted-upload');
    const { token } = await acquire(state);
    await state.claims.progress('job', text(token), fromJSON({ handoffChecklist: ['resume_upload'] }));
    const result = plain(await state.claims.handoff('job', text(token), 'needs_info', fromJSON({
      ...handoff('login-required', 'sign_in'), readinessInput: readyPacket(3),
    }), 3n));
    assert.equal(result.session.readiness.assertions['required-uploads-accepted'], 'passed');
    assert.deepEqual(result.session.handoffChecklist, ['sign_in']);
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  await t.test('a full revised checklist releases the claim without restoring a completed upload', async () => {
    const state = await configure(fixture, 'full');
    const { token } = await acquire(state);
    const questions = Array(31).fill('required_question');
    await state.claims.progress('job', text(token), fromJSON({ handoffChecklist: ['resume_upload', ...questions] }));
    const remaining = ['sign_in', ...questions];
    const result = plain(await state.claims.handoff('job', text(token), 'needs_info',
      fromJSON({ ...handoff('login-required'), handoffChecklist: remaining }), 3n));
    assert.deepEqual(result.session.handoffChecklist, remaining);
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  await t.test('a Guided CAPTCHA reminder on an existing question can be cleared after reselection', async () => {
    const state = await configure(fixture, 'question-first');
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(pending), 3n);
    await state.authority.revoke(1n);
    const status = plain(await applicationSignInStatus(state.repository, 'job', 4n));
    await applicationSignInStatus(state.repository, 'job', 4n, undefined, 'captcha', status.sessionRevision);
    const saved = await read(state.root, 'sessions/job.json');
    assert.equal(saved.browserHandoff.reasonCode, 'captcha-required');
    assert.ok(saved.handoffChecklist.includes('sign_in_captcha'));
    await state.claims.select('job', 4n, true);
    const fresh = plain(await state.authority.set(fromJSON(grant), 2n));
    const next = await acquire(state, 5n);
    const decision = await next.check({ ...resume, challenge: { ...resume.challenge, authorityRevision: fresh.revision } });
    assert.equal(decision.authorized, true);
    const reviewed = await read(state.root, 'sessions/job.json');
    assert.deepEqual(reviewed.handoffChecklist, pending.handoffChecklist);
    assert.deepEqual(reviewed.pendingFields, saved.pendingFields);
    await state.claims.handoff('job', text(next.token), 'needs_info', fromJSON({ status: 'active' }), 6n);
  });

  await t.test('changing a reminder does not establish challenge clearance or discard the form', async () => {
    const state = await configure(fixture, 'changed-reminder');
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(pending), 3n);
    await state.authority.revoke(1n);
    for (const reason of ['captcha', 'profile']) {
      const status = plain(await applicationSignInStatus(state.repository, 'job', 4n));
      await applicationSignInStatus(state.repository, 'job', 4n, undefined, reason, status.sessionRevision);
      const saved = await read(state.root, 'sessions/job.json');
      assert.equal(saved.browserHandoff.reasonCode, 'captcha-required');
      assert.deepEqual(saved.handoffChecklist, [...pending.handoffChecklist, 'sign_in_' + reason]);
      assert.equal(saved.pendingFields.length, 1);
    }
    await state.claims.select('job', 4n, true);
    const fresh = plain(await state.authority.set(fromJSON(grant), 2n));
    const next = await acquire(state, 5n);
    const verified = { ...resume, challenge: { ...resume.challenge, authorityRevision: fresh.revision } };
    assert.equal((await next.check(verified)).authorized, false);
    await state.claims.progress('job', text(next.token), fromJSON({ handoffChecklist: pending.handoffChecklist }));
    assert.equal((await next.check(fill)).authorized, false);
    assert.equal((await next.check(verified)).authorized, true);
    await state.claims.handoff('job', text(next.token), 'needs_info', fromJSON({ status: 'active' }), 6n);
  });

  for (const reminder of ['captcha', 'sign_in_captcha']) {
    await t.test('progress preserves owner clearance for a reselected ' + reminder + ' handoff', async () => {
      const state = await configure(fixture, reminder, { campaign: true, queue: true, enabled: false });
      const first = await acquire(state);
      await state.claims.handoff('job', text(first.token), 'needs_info',
        fromJSON(handoff('captcha-required', reminder)), 3n);
      await state.claims.select('job', 4n, true);
      const next = await acquire(state, 5n);
      await state.claims.progress('job', text(next.token), fromJSON({ status: 'active', handoffChecklist: [] }));
      assert.equal((await next.check(fill)).authorized, false);
      assert.equal((await next.check(resume)).authorized, true);
      assert.deepEqual((await read(state.root, 'sessions/job.json')).handoffChecklist, []);
      await state.claims.handoff('job', text(next.token), 'awaiting_review', fromJSON({
        status: 'review', readinessInput: readyPacket(6) }), 6n);
    });
  }

  await t.test('a reselected campaign job can resume ordinary filling after owner clearance with challenges off', async () => {
    const state = await configure(fixture, 'manual-campaign', { campaign: true, queue: true, enabled: false });
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(handoff()), 3n);
    assert.equal(plain(await state.authority.progress()).nextJob, null);
    await state.claims.select('job', 4n, true);
    const next = await acquire(state, 5n);
    assert.equal((await next.check(request)).authorized, false);
    assert.equal((await next.check(fill)).authorized, false);
    assert.equal((await next.check(resume)).authorized, true);
    assert.equal((await next.check(fill)).authorized, true);
    await state.claims.handoff('job', text(next.token), 'awaiting_review', fromJSON({
      status: 'review', readinessInput: readyPacket(6) }), 6n);
    assert.equal(plain(await state.claims.status()).claim, null);
  });

  await t.test('a new manual gate replaces resolved sign-in while preserving unrelated pending work', async () => {
    const state = await configure(fixture, 'two-gates', { campaign: true, queue: true, enabled: false });
    const first = await acquire(state);
    await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON({
      ...handoff('login-required', 'sign_in'), handoffChecklist: ['sign_in', 'required_question'],
    }), 3n);
    await state.claims.select('job', 4n, true);
    const second = await acquire(state, 5n);
    await state.claims.progress('job', text(second.token), fromJSON({ step: 'questions' }));
    const parked = plain(await state.claims.handoff('job', text(second.token), 'needs_info', fromJSON(handoff()), 6n));
    assert.deepEqual(parked.session.handoffChecklist, ['captcha', 'required_question']);
    await state.claims.select('job', 7n, true);
    const third = await acquire(state, 8n);
    assert.equal((await third.check(resume)).authorized, true);
    assert.deepEqual((await read(state.root, 'sessions/job.json')).handoffChecklist, ['required_question']);
    await state.claims.handoff('job', text(third.token), 'needs_info', fromJSON({ status: 'active' }), 9n);
  });
});

test('offline fictional form preserves draft and attachment during manual challenge recovery', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  for (const scenario of ['disabled', 'unsupported', 'expired', 'interrupted', 'cleared', 'posting-changed']) {
    await t.test(scenario, async t => {
      const state = await configure(fixture, scenario, { enabled: scenario !== 'disabled' });
      const first = await acquire(state);
      const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
      t.after(() => page.close());
      await page.route('**/*', route => route.request().url() === posting
        ? route.fulfill({ contentType: 'text/html', body: '<form><textarea></textarea><input type=file><output></output></form>' })
        : route.abort());
      await page.goto(posting);
      await page.locator('textarea').fill('Synthetic draft');
      await page.locator('input').setInputFiles(first.resume.path);
      const form = await page.locator('form').elementHandle();
      await page.evaluate(() => {
        window.writes = window.submits = 0;
        document.addEventListener('input', () => window.writes++);
        document.addEventListener('change', () => window.writes++);
        document.addEventListener('submit', event => { event.preventDefault(); window.submits++; });
      });
      const intact = () => page.evaluate(async original => original === document.querySelector('form')
        && document.querySelector('textarea').value === 'Synthetic draft'
        && await document.querySelector('input').files[0].text() === 'PRIVATE-RESUME'
        && window.writes === 0 && window.submits === 0, form);
      await state.claims.progress('job', text(first.token), fromJSON(pending));
      const label = page.locator('output');
      await label.evaluate((node, value) => { node.textContent = value; }, scenario);
      const status = await label.innerText();
      const flags = { ...request.interrupts, unsupportedControls: status === 'unsupported',
        ambiguity: status === 'interrupted' || status === 'expired' };
      const blocked = await first.check({ ...(status === 'disabled' ? request : fill), interrupts: flags });
      assert.equal(blocked.authorized, false);
      const parked = plain(await state.claims.handoff('job', text(first.token), 'needs_info', fromJSON(handoff()), 3n));
      assert.equal(parked.job.status, 'needs_info');
      assert.equal(plain(await state.claims.status()).claim, null);
      assert.deepEqual(parked.session.handoffChecklist, ['captcha', ...pending.handoffChecklist]);
      assert.equal(parked.session.pendingFields.length, 1);
      assert.equal(await intact(), true);
      if (!['cleared', 'posting-changed'].includes(scenario)) return;
      await label.evaluate(node => { node.textContent = 'owner-cleared'; });
      if (scenario === 'posting-changed') await page.evaluate(() => history.replaceState(null, '', '/other'));
      await state.claims.select('job', 4n, true);
      const next = await acquire(state, 5n);
      assert.equal(next.resume.contentRevision, first.resume.contentRevision);
      assert.equal((await next.check(fill)).authorized, false);
      const decision = await next.check({ ...resume, destinationUrl: page.url(),
        challenge: { ...resume.challenge, draftIntact: await intact() } });
      assert.equal(decision.authorized, scenario === 'cleared');
      if (scenario === 'posting-changed') assert.equal(decision.reasonCode, 'unexpected_destination');
      const last = plain(await state.claims.handoff('job', text(next.token), 'needs_info', fromJSON({ status: 'active' }), 6n));
      assert.deepEqual(last.session.pendingFields, parked.session.pendingFields);
      assert.deepEqual(last.session.handoffChecklist, scenario === 'cleared' ? pending.handoffChecklist : parked.session.handoffChecklist);
      assert.equal(plain(await state.claims.status()).claim, null);
      assert.equal(await intact(), true);
    });
  }
});

test('scheduled work parks login and challenge jobs, releases each claim and continues only to Review', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const pages = [];
  const state = await setup(fixture, 'scheduled');
  const { repository, root, claims } = state;
  const now = () => state.clock.now;
  await new ApplicationRunsService(repository, now).complete(grant.runId, 1n);
  await new ProfileService(repository, now).patch(fromJSON({ applicationPreferences: { allowCaptcha: true,
    requireManualSignIn: false, allowGoogleSignIn: true, shareGoogleProfile: true,
    approvedGoogleAccounts: ['fixture@example.invalid'] } }), 1n, 'user');
  const facts = new ResumeFactsService(repository, now);
  const draft = plain(await facts.createDraft('resume', fromJSON({ name: 'Fixture' }), 1n, null));
  await facts.confirm('resume', BigInt(draft.revision), draft.contentRevision);
  const daily = { days: [1, 2, 3, 4, 5, 6, 7], time: '00:00' };
  const tracks = new JobTracksService(repository, now);
  const work = new TrackWorkService(repository, now);
  const discovery = new TrackDiscoveryService(repository, now);
  await tracks.settings(fromJSON(0), fromJSON({ timeZone: 'UTC' }));
  const track = plain(await tracks.create(fromJSON({ name: 'Fictional', searchSchedule: daily,
    search: { targetTitles: ['Engineer'] } })));
  const search = plain(await work.wake());
  // Synthetic Ashby-format strings are only passed to the local track validator.
  const observations = [1, 2, 3].map(index => ({ job: {
    url: 'https://jobs.ashbyhq.com/fictional/aaaaaaaa-bbbb-cccc-dddd-00000000000' + index,
    role: 'Engineer', company: 'Fictional', ats: 'ashby', source: 'linkedin' }, compensation: null }));
  const found = plain(await discovery.ingest(track.id, fromJSON({ runId: search.run.id, expectedRevision: 1,
    searchDigest: search.track.searchDigest, coverage: 'partial', observations })));
  assert.equal(found.saved, 3);
  for (const job of Object.values((await read(root, 'jobs.json')).jobs)) {
    if (job.track) await discovery.approve(job.id, fromJSON(job.revision));
  }
  await tracks.update(track.id, fromJSON(1), fromJSON({ searchSchedule: null, preparationSchedule: daily }));
  const authority = new ApplicationAuthorityService(repository, now);
  const started = new Set();
  for (const [index, gate] of ['login-required', 'captcha-required', null].entries()) {
    state.clock.now = '2026-09-' + (10 + index) + 'T12:00:00Z';
    const selection = plain(await new TrackWorkService(repository, now).wake());
    assert.equal(selection.action, 'preparation');
    const { id, jobId, jobRevision } = selection.run;
    assert.equal(started.has(jobId), false);
    started.add(jobId);
    const claim = plain(await claims.acquire(jobId, text('Scheduled fixture'), BigInt(jobRevision), id));
    const runId = (await read(root, 'jobs.json')).metadata.applicationRuns.activeRunId;
    await authority.set(fromJSON({ ...grant, jobIds: [jobId], runId }), BigInt(index));
    const evaluate = async (packet, trackRunId) => plain(await authority.evaluate(fromJSON({
      ...packet, destinationUrl: claim.job.url, jobId, claimToken: claim.token }), trackRunId));
    assert.equal((await evaluate({ ...fill, operations: ['fill_canonical_profile', 'upload_managed_resume'] }, id)).authorized, true);
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
    await page.setContent('<form><textarea id="draft" required></textarea><input id="attachment" type="file" required>' +
      '<button>Submit</button></form><script>window.submits=0; document.onsubmit=e=>{e.preventDefault(); window.submits++}</script>');
    await page.locator('textarea').fill('Fictional draft');
    await page.locator('input').setInputFiles(claim.resume.path);
    pages.push(page);
    const challenge = { ...request, challenge: { ...observed, authorityRevision: index + 1 } };
    assert.equal((await evaluate(challenge, id)).authorized, false);
    assert.equal((await evaluate(challenge)).authorized, false);
    const token = text(claim.token);
    const revision = claim.job.revision;
    if (gate) {
      const saved = plain(await claims.progress(jobId, token, fromJSON({ ...pending, step: 'questions' })));
      const action = gate === 'login-required' ? 'sign_in' : 'captcha';
      const parked = plain(await claims.handoff(jobId, token, 'needs_info', fromJSON(handoff(gate, action)), BigInt(revision), id));
      assert.equal(parked.job.status, 'needs_info');
      assert.deepEqual(parked.session.pendingFields, saved.pendingFields);
      assert.deepEqual(parked.session.handoffChecklist, [action, ...pending.handoffChecklist]);
      assert.equal(parked.session.browserHandoff.reasonCode, gate);
      assert.equal(parked.session.step, 'questions');
    } else {
      const controls = await page.locator('textarea, input').evaluateAll(fields => fields.map(field => ({
        id: field.id, role: field.type === 'file' ? 'file' : 'textbox', required: field.required })));
      const { readinessInput } = buildReadinessPacket({ attemptRevision: revision, platformFamily: 'ashby',
        observationRevision: 1, complete: true, inventories: [{ controls }], verifiedStates: [
          { id: 'draft', state: await page.locator('textarea').inputValue() ? 'complete' : 'missing' },
          { id: 'attachment', state: await page.locator('input').evaluate(field => field.files.length) ? 'accepted' : 'missing' },
        ], adapterState: 'accessible', uploadCapability: 'available', validationErrorControlIds: [],
        finalControlState: await page.locator('button').isVisible() ? 'available' : 'unavailable' });
      const reviewed = plain(await claims.handoff(jobId, token, 'awaiting_review', fromJSON({
        status: 'review', readinessInput }), BigInt(revision), id));
      assert.equal(reviewed.job.status, 'awaiting_review');
    }
    assert.equal(plain(await claims.status()).claim, null);
    assert.equal(plain(await work.wake()).action, 'none');
  }
  state.clock.now = '2026-09-13T12:00:00Z';
  assert.equal(plain(await work.wake()).action, 'none');
  const jobs = (await read(root, 'jobs.json')).jobs;
  assert.deepEqual([...started].map(id => jobs[id].status), ['needs_info', 'needs_info', 'awaiting_review']);
  for (const page of pages) {
    assert.equal(await page.locator('textarea').inputValue(), 'Fictional draft');
    assert.equal(await page.locator('input').evaluate(field => field.files[0].text()), 'PRIVATE-RESUME');
    assert.equal(await page.evaluate(() => window.submits), 0);
  }
  assert.equal((await repository.claimTransaction(async tx => tx.history.map(plain)))
    .filter(event => event.event === 'job-started').length, 3);
});
