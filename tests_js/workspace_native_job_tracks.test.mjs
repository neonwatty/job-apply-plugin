import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fromJSON } from '../runtime/contracts/workspace/values.js';
import { initializeJobsFixture, NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { NativeLiveSubmissionLedger } from '../runtime/store/native-live-submission-ledger.js';
import { loadPosixFlockProvider } from '../runtime/store/posix-flock.js';
import { JobsService } from '../runtime/workspace-core/jobs.js';
import { JobTracksService } from '../runtime/workspace-core/job-tracks.js';
import { ClaimsService } from '../runtime/workspace-core/claims.js';
import { LiveSubmissionService } from '../runtime/workspace-core/live-submission.js';
import { canonicalSubmissionObservation, privateSubmissionFingerprint } from '../runtime/workspace-core/submission-fingerprint.js';
import { trackSlot } from '../runtime/workspace-core/job-track-schedule.js';
import { TrackWorkService } from '../runtime/workspace-core/track-work.js';
import { ResumeService } from '../runtime/workspace-core/resumes.js';
import { ResumeFactsService } from '../runtime/workspace-core/resume-facts.js';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { installAttempt, killAttempt } from './native_attempt_support.mjs';
import { plain, read } from './workspace_native_claims_support.mjs';
import { forms, trackAshbyReplay } from './job_track_ashby_replay_support.mjs';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';

const execute = promisify(execFile);
const weekdays = [1, 2, 3, 4, 5];
const daily = { time: '00:00', days: [...weekdays, 6, 7] };

const ashby = n => `https://jobs.ashbyhq.com/fictional/aaaaaaaa-bbbb-cccc-dddd-${String(n).padStart(12, '0')}`;
const observation = (n, compensation, patch = {}) => ({
  job: { url: ashby(n), role: 'Systems Engineer', company: 'Fictional', source: 'linkedin', ats: 'ashby',
    workplaceType: 'hybrid', employmentType: 'full-time', ...patch }, compensation,
});
const hourly = { amount: 150, period: 'hour' };
const packet = (run, observations) => ({ runId: run.run.id, expectedRevision: run.track.revision,
  searchDigest: run.track.searchDigest, coverage: 'partial', observations });
const letterInput = { name: 'Fictional engineering letter', text: 'Dear Hiring Team,\r\n\r\nFictional experience.\r\n\r\nRegards,\r\nExample' };

function requiredLetterObservation(attemptRevision, role = 'textbox') {
  const controls = [...forms.map(({ id, role, required }) => ({ id, role, required })), { id: 'cover-letter', role, required: true }];
  return buildReadinessPacket({
    attemptRevision, platformFamily: 'ashby', observationRevision: 1, complete: true,
    inventories: [{ controls }], verifiedStates: controls.map(({ id, role }) => ({ id, state: role === 'file' ? 'accepted' : 'complete' })),
    adapterState: 'accessible', uploadCapability: 'available', validationErrorControlIds: [], finalControlState: 'available',
  }).readinessInput;
}

test('track slots use the correct local day, weekdays, and DST fold and gap', () => {
  const slot = (schedule, zone, now, prior = null) => trackSlot(fromJSON(schedule), zone, Date.parse(now), prior);
  const phoenix = 'America/Phoenix';
  assert.deepEqual(slot({ time: '08:00', days: weekdays }, phoenix, '2026-11-28T22:00:00Z'),
    { day: '2026-11-30', at: Date.parse('2026-11-30T15:00:00Z'), due: false });
  assert.equal(slot({ time: '02:15', days: [7] }, 'America/New_York', '2026-03-08T07:10:00Z').at, Date.parse('2026-03-08T07:00:00Z'));
  assert.equal(slot({ time: '01:30', days: [7] }, 'America/New_York', '2026-11-01T06:35:00Z').at, Date.parse('2026-11-01T05:30:00Z'));
  assert.equal(slot({ time: '01:30', days: [7] }, 'America/New_York', '2026-11-01T06:35:00Z',
    fromJSON({ day: '2026-11-01', status: 'complete', jobId: null })).due, false);
});

test('installed track router', async t => {
  // Keep one Store across the lifecycle, but bound each stage separately so
  // installed CLI startup time in earlier stages cannot starve recovery.
  const stage = { timeout: 60_000 };
  let router;
  let reviewed;
  // Awaiting t.test() alone does not stop a parent after a failed child.
  let failed;
  t.afterEach(child => { failed = child.passed === false; });

  await t.test('serializes discovery and reaches Review with one approved claim', stage, async () => {
    router = await installedRouter(t);
    reviewed = await discoverAndReview(router);
  });
  if (failed) return;
  await t.test('rechecks approval and search criteria before automatic preparation', stage,
    () => prepareAutomaticMatch(router, reviewed));
  if (failed) return;
  await t.test('requires manual submission and preserves history across restart and rediscovery', stage,
    () => restartAndRediscover(router, reviewed));
  if (failed) return;
  await t.test('recovers edited runs and interrupted claims', stage, () => recoverClaims(router, reviewed));
});

async function installedRouter(t) {
  const fixture = await nativeFixture();
  t.after(async () => {
    try { await killAttempt(join(fixture.root, 'track-store')); }
    finally { await fixture.cleanup(); }
  });
  const root = join(await realpath(fixture.root), 'track-store');
  const installed = dirname(dirname(dirname(await installAttempt(fixture))));
  const app = join(installed, 'apps/companion');
  await mkdir(app, { recursive: true });
  for (const filename of ['command.mjs', 'supervise.mjs', 'writer-route.mjs', 'ensure-standalone.mjs', 'standalone-assets.mjs']) {
    await cp(new URL(`../apps/companion/${filename}`, import.meta.url), join(app, filename));
  }
  await initializeJobsFixture(root);
  const repo = new NativeJobsRepository(root, loadPosixFlockProvider(fixture.receipt.artifact));
  const jobs = new JobsService(repo);
  const tracks = new JobTracksService(repo);
  const caller = join(app, 'command.mjs');
  let inputIndex = 0;
  async function call(surface, command, args = [], input, wantError = false) {
    if (input !== undefined) {
      const path = join(fixture.root, `input-${++inputIndex}.json`);
      await writeFile(path, JSON.stringify(input), { mode: 0o600 });
      args = [...args, '--input', path];
    }
    try {
      const result = await execute(process.execPath, [caller, surface, '--root', root, command, ...args], { timeout: 15000 });
      assert.equal(wantError, false, `unexpected successful ${command}`);
      assert.equal(result.stderr, '');
      return JSON.parse(result.stdout);
    } catch (error) {
      if (!wantError) {
        if (error.stdout) throw new Error(`${command} failed: ${error.stdout.trim()}`, { cause: error });
        throw error;
      }
      assert.equal(error.code, 2, error.stderr || error.stdout);
      return error.stdout ? JSON.parse(error.stdout) : error.stderr;
    }
  }
  async function escapedLetterInput(command, escapedCharacter, ...args) {
    const processResult = execute(process.execPath, [caller, 'store', '--root', root, command, ...args, '--input', '-'],
      { timeout: 15000 });
    processResult.child.stdin.end(`{"name":"Fictional Unicode letter","text":"${escapedCharacter.repeat(20_000)}"}`);
    return JSON.parse((await processResult).stdout);
  }
  const store = (command, args, input, failed) => call('store', command, args, input, failed);
  const setting = (revision, patch) => store('track-settings-set', ['--expected-revision', String(revision)], patch);
  const editProfile = async (command, patch) => store(command,
    ['--expected-revision', String((await store('profile-inspect')).revision), '--source', 'user'], patch);
  const wake = () => store('track-wake');
  const evaluate = input => call('attempt', 'authority-evaluate', [], input);
  return { fixture, root, repo, jobs, tracks, escapedLetterInput, call, store, setting, editProfile, wake, evaluate };
}

async function discoverAndReview({
  fixture, root, repo, jobs, escapedLetterInput, call, store, setting, editProfile, wake, evaluate,
}) {
  const letter = await store('cover-letter-create', [], letterInput);
  assert.equal(letter.text, letterInput.text.replaceAll('\r\n', '\n'));
  const unicodeLetter = await escapedLetterInput('cover-letter-create', String.raw`\u6587`);
  assert.ok(unicodeLetter.text === '文'.repeat(20_000), 'Escaped create input did not round-trip');
  const editedUnicodeLetter = await escapedLetterInput('cover-letter-update', String.raw`\u5b57`,
    '--id', unicodeLetter.id, '--expected-revision', '1');
  assert.equal(editedUnicodeLetter.revision, 2);
  assert.ok(editedUnicodeLetter.text === '字'.repeat(20_000), 'Escaped update input did not round-trip');

  const initialSettings = await setting(0, { timeZone: 'UTC', defaultCoverLetterId: letter.id });
  await editProfile('preferences-set', {
    targetTitles: ['Systems Engineer'], remotePreference: 'hybrid',
  });
  await editProfile('profile-patch', { applicationPreferences: { submitAfterApproval: true } });
  const library = new ResumeService(repo);
  const factLibrary = new ResumeFactsService(repo);
  const syntheticResume = await readFile(new URL('../qa/scenarios/ashby-complete-profile/synthetic-resume.pdf', import.meta.url));
  const resumeBytes = id => Buffer.concat([syntheticResume, Buffer.from(`\n% fictional ${id}\n`)]);
  const confirmedFacts = new Map();
  for (const [id, isDefault] of [['engineering', true], ['consulting', false]]) {
    const resume = plain(await library.import(fromJSON({ id, label: id, default: isDefault }), `${id}.pdf`, resumeBytes(id)));
    const draft = plain(await factLibrary.createDraft(id, fromJSON({ name: 'Fictional Applicant' }), BigInt(resume.revision), null));
    const confirmed = plain(await factLibrary.confirm(id, BigInt(draft.revision), draft.contentRevision));
    confirmedFacts.set(id, { resumeRevision: resume.revision, factRevision: confirmed.revision });
  }
  const first = await store('track-create', [], { name: 'Principal Engineering', searchSchedule: daily,
    search: { remotePreference: 'remote-only', employmentType: 'Full time' } });
  const second = await store('track-create', [], { name: 'Consulting', resumeId: 'consulting', searchSchedule: daily, coverLetterId: 'none',
    search: { compensation: { amount: 120, period: 'hour' } } });
  assert.equal(first.effectiveResumeId, 'engineering');
  assert.deepEqual(first.effectiveCoverLetter, { id: letter.id, name: letter.name, revision: 1 });
  assert.equal(second.effectiveCoverLetter, undefined);
  assert.deepEqual(second.effectiveSearch.targetTitles, ['Systems Engineer']);
  const searches = [await wake(), await wake()];
  assert.deepEqual(searches.map(row => row.action), ['search', 'search']);
  assert.equal((await wake()).action, 'none');
  const older = plain(await jobs.create(fromJSON({ id: 'untracked', url: ashby(9) })));
  const records = searches.map(run => {
    const engineering = run.track.id === first.id;
    const workplaceType = engineering ? 'remote' : 'hybrid';
    return packet(run, [
      observation(1, hourly, { workplaceType, ...(engineering ? {} : { url: `${ashby(1)}/application`, source: 'hn' }) }),
      engineering ? observation(2, hourly, { workplaceType }) : observation(3, hourly, { workplaceType, url: `${ashby(3)}/application` }),
      observation(9, hourly, { workplaceType }),
      ...(engineering ? [observation(6, hourly, { workplaceType: 'on-site' })] :
        [observation(4, { amount: 200000, period: 'year' }), observation(5, null),
          observation(11, hourly, { workplaceType: 'remote' })]),
    ]);
  });
  const discovered = await Promise.all(searches.map((run, i) => store('track-discover', ['--id', run.track.id], records[i])));
  assert.equal(discovered.reduce((sum, result) => sum + result.saved, 0), 5);
  assert.equal(discovered.reduce((sum, result) => sum + result.needsApproval, 0), 2);
  const original = await store('job-list');
  assert.deepEqual(original.find(job => job.id === older.id), older);
  assert.equal(original.filter(job => [ashby(1), `${ashby(1)}/application`].includes(job.url)).length, 1);
  assert.equal(original.find(job => job.url === ashby(2)).track.decision, 'clear');
  assert.equal(original.find(job => job.url === ashby(5)).track.reason, 'compensation');
  assert.equal(original.some(job => job.url === ashby(6)), false);
  assert.equal(original.find(job => job.url === ashby(11)).track.reason, 'workplace');
  assert.deepEqual(await store('track-discover', ['--id', searches[0].track.id], records[0]), discovered[0]);
  assert.deepEqual(await store('job-list'), original);
  assert.equal((await store('job-list', ['--track-id', second.id])).every(job => job.track.id === second.id), true);

  await store('track-update', ['--id', first.id, '--expected-revision', '1'], { searchSchedule: null, preparationSchedule: daily });
  await store('track-update', ['--id', second.id, '--expected-revision', '1'], { searchSchedule: null, preparationSchedule: daily });
  assert.equal((await wake()).action, 'none');
  const consulting = original.find(job => job.url === `${ashby(3)}/application`);
  const sharedAnswer = await store('answer-put', [], { question: 'Are you authorized to work in the United States?', value: 'Yes', state: 'confirmed' });
  const approved = await store('track-approve', ['--id', consulting.id, '--expected-revision', String(consulting.revision)]);
  assert.equal(approved.track.decision, 'approved');
  await store('track-update', ['--id', second.id, '--expected-revision', '2'], {
    search: { targetTitles: ['Consulting Director'], compensation: { amount: 120, period: 'hour' } },
  });
  const selection = await wake();
  assert.equal(selection.action, 'preparation');
  assert.equal(selection.run.jobId, consulting.id);
  assert.equal((await wake()).action, 'none');
  const start = ['--id', consulting.id, '--owner', 'Scheduled review', '--expected-revision', String(approved.revision),
    '--track-run', selection.run.id];
  const results = await Promise.allSettled([call('attempt', 'start', start), call('attempt', 'start', start)]);
  const attempts = results.filter(result => result.status === 'fulfilled');
  assert.equal(attempts.length, 1);
  const acquired = attempts[0].value;
  assert.equal(acquired.event, 'acquired');
  assert.equal(acquired.attempt.resume.id, 'consulting');
  assert.equal(acquired.attempt.coverLetter, undefined);
  assert.deepEqual(await readFile(acquired.attempt.resume.path), resumeBytes('consulting'));
  const evaluation = { destinationUrl: consulting.url, operations: ['upload_managed_resume'],
    answerRefs: [sharedAnswer.key], sensitiveAnswerRefs: [], interrupts: { missingOrUncertainData: false, captcha: false, mfa: false,
      emailVerification: false, providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false,
      ambiguity: false, finalAction: false } };
  assert.equal((await evaluate(evaluation)).decision.authorized, true);
  assert.equal((await evaluate({ ...evaluation, operations: ['paste_cover_letter'] })).decision.reasonCode, 'cover_letter_unavailable');
  assert.equal((await evaluate({ ...evaluation, destinationUrl: ashby(55) })).decision.reasonCode, 'unexpected_destination');
  assert.equal((await evaluate({ ...evaluation, interrupts: { ...evaluation.interrupts, finalAction: true } })).decision.authorized, false);
  assert.equal((await evaluate({ ...evaluation, sensitiveAnswerRefs: ['sensitive'] })).decision.authorized, false);
  const readinessInput = await trackAshbyReplay(fixture.root, acquired.attempt,
    async operations => (await evaluate({ ...evaluation, operations })).decision);
  const reviewed = await call('attempt', 'handoff', ['--status', 'awaiting_review'], {
    status: 'review', readinessInput, answerKeys: [sharedAnswer.key],
  });
  assert.equal(reviewed.status, 'awaiting_review');
  assert.equal((await read(root, 'coordinator.json')).claim, null);
  assert.equal((await read(root, 'jobs.json')).metadata.applicationRuns.activeRunId, null);
  const list = await store('track-list');
  assert.equal(list.tracks.find(track => track.id === second.id).stages.preparation.lastRun.summary.resumeId, 'consulting');

  return {
    letter, initialSettings, confirmedFacts, resumeBytes, first, second,
    older, consulting, sharedAnswer, evaluation,
  };
}

async function prepareAutomaticMatch({
  fixture, root, tracks, call, store, setting, editProfile, wake, evaluate,
}, { letter, initialSettings, resumeBytes, first, sharedAnswer, evaluation }) {
  // A queued clear match can become eligible, then be fenced before acquisition.
  const automaticSettings = await setting(initialSettings.revision, { requireApproval: false });
  await editProfile('preferences-set', { targetTitles: ['Engineering Director'] });
  assert.equal((await wake()).action, 'none');
  await editProfile('preferences-set', { targetTitles: ['Systems Engineer'] });
  const automatic = await wake();
  assert.equal(automatic.run.trackId, first.id);
  const startAutomatic = ['--id', automatic.run.jobId, '--owner', 'Scheduled review',
    '--expected-revision', String(automatic.run.jobRevision), '--track-run', automatic.run.id];
  const approvalSettings = await setting(automaticSettings.revision, { requireApproval: true });
  assert.equal((await call('attempt', 'start', startAutomatic, undefined, true)).ok, false);
  assert.equal((await read(root, 'coordinator.json')).claim, null);
  assert.equal(plain(await tracks.list()).settings.requireApproval, true);
  const restarted = new TrackWorkService(new NativeJobsRepository(root, loadPosixFlockProvider(fixture.receipt.artifact)));
  assert.equal(plain(await restarted.wake()).action, 'none');
  await setting(approvalSettings.revision, { requireApproval: false });
  const beforeCriteriaChange = await wake();
  assert.equal(beforeCriteriaChange.run.trackId, first.id);
  await editProfile('preferences-set', { targetTitles: ['Engineering Director'] });
  assert.equal((await call('attempt', 'start', ['--id', beforeCriteriaChange.run.jobId, '--owner', 'Scheduled review',
    '--expected-revision', String(beforeCriteriaChange.run.jobRevision), '--track-run', beforeCriteriaChange.run.id],
    undefined, true)).ok, false);
  assert.equal((await wake()).action, 'none');
  const invalidated = (await store('track-list')).tracks.find(track => track.id === first.id).stages.preparation.lastRun;
  assert.equal(invalidated.jobId, null);
  assert.equal(invalidated.status, 'blocked');
  await editProfile('preferences-set', { targetTitles: ['Systems Engineer'] });
  const ready = await wake();
  assert.notEqual(ready.run.id, beforeCriteriaChange.run.id);
  const auto = await call('attempt', 'start', ['--id', ready.run.jobId, '--owner', 'Scheduled review',
    '--expected-revision', String(ready.run.jobRevision), '--track-run', ready.run.id]);
  assert.equal(auto.attempt.resume.id, 'engineering');
  assert.deepEqual(auto.attempt.coverLetter, letter);
  assert.deepEqual(await readFile(auto.attempt.resume.path), resumeBytes('engineering'));
  const evaluateAuto = async operations => (await evaluate({
    ...evaluation, destinationUrl: `${auto.attempt.job.url}/application`, operations,
  })).decision;
  assert.equal((await call('attempt', 'handoff', ['--status', 'awaiting_review'], {
    status: 'review', readinessInput: requiredLetterObservation(auto.attempt.job.revision), answerKeys: [],
  }, true)).ok, false);
  assert.equal((await evaluateAuto(['paste_cover_letter'])).authorized, true);
  const updateArgs = ['--id', letter.id, '--expected-revision', String(letter.revision)];
  const letterChange = { ...letterInput, text: 'Dear Hiring Team,\n\nRevised fictional experience.\n\nRegards,\nExample' };
  assert.equal((await store('cover-letter-update', updateArgs, letterChange)).revision, 2);
  assert.match(await store('cover-letter-update', updateArgs, letterInput, true), /cover letter revision conflict/);
  assert.equal((await evaluateAuto(['paste_cover_letter'])).reasonCode, 'cover_letter_unavailable');
  const automaticReadiness = await trackAshbyReplay(fixture.root, auto.attempt, evaluateAuto);
  assert.equal((await call('attempt', 'handoff', ['--status', 'awaiting_review'], {
    status: 'review', readinessInput: automaticReadiness, answerKeys: [sharedAnswer.key],
  })).status, 'awaiting_review');
  assert.equal((await store('job-get', ['--id', ready.run.jobId])).trackPreparation.coverLetter, undefined);
  assert.equal((await read(root, 'coordinator.json')).claim, null);
  assert.equal((await wake()).action, 'none');
  const answer = await store('answer-get', ['--key', sharedAnswer.key]);
  assert.deepEqual(answer.trackNames, ['Consulting', 'Principal Engineering']);
  assert.equal(Object.keys((await read(root, 'answers.json')).answers).length, 1);
}

async function restartAndRediscover({
  fixture, root, repo, call, store, wake,
}, { confirmedFacts, second, consulting }) {
  const scheduledReview = await store('job-get', ['--id', consulting.id]);
  assert.equal(scheduledReview.trackPreparation.resumeId, 'consulting');
  const sameInputs = confirmedFacts.get('consulting');
  const submissionRun = await store('application-run-start', ['--resume-id', 'consulting',
    '--expected-resume-revision', String(sameInputs.resumeRevision), '--expected-fact-revision', String(sameInputs.factRevision),
    '--owner-confirmed'], { jobIds: [consulting.id] });
  const ledger = new NativeLiveSubmissionLedger(root);
  const submission = new LiveSubmissionService(repo, ledger);
  assert.equal((await submission.status()).enabled, true);
  const reviewedJob = { jobId: consulting.id, jobRevision: String(scheduledReview.revision) };
  const form = { complete: true, destination: consulting.url, jobIdentity: 'Synthetic Engineer',
    finalControl: { id: 'submit', label: 'Submit application', enabled: true },
    controls: [{ id: 'attachment', kind: 'file', value: ['consulting.pdf'] }] };
  await assert.rejects(submission.fingerprint({ ...reviewedJob, observation: form }), /requires manual submission/);
  const fingerprintKey = 'a'.repeat(64);
  await ledger.write('review-fingerprint-key', { key: fingerprintKey });
  const reviewFingerprint = privateSubmissionFingerprint(canonicalSubmissionObservation(form), fingerprintKey,
    reviewedJob.jobId, reviewedJob.jobRevision);
  await assert.rejects(submission.preview({ jobs: [{ ...reviewedJob, reviewFingerprint }] }), /requires manual submission/);
  assert.deepEqual(await submission.inspect(consulting.id), { status: 'no_agent_attempt' });
  await store('application-run-complete', ['--run-id', submissionRun.runId, '--expected-revision', String(submissionRun.revision)]);
  const engineering = confirmedFacts.get('engineering');
  const ordinary = await store('application-run-start', ['--resume-id', 'engineering',
    '--expected-resume-revision', String(engineering.resumeRevision), '--expected-fact-revision', String(engineering.factRevision),
    '--owner-confirmed'], { jobIds: [consulting.id] });
  const restart = await call('attempt', 'restart-review', ['--id', consulting.id, '--owner', 'Ordinary review',
    '--expected-revision', String(scheduledReview.revision), '--owner-confirmed-not-submitted']);
  assert.equal(restart.attempt.resume.id, 'engineering');
  assert.equal((await store('job-get', ['--id', consulting.id])).trackPreparation, undefined);
  const ordinaryReadiness = await trackAshbyReplay(fixture.root, restart.attempt, async () => ({ authorized: true }));
  const rereview = await call('attempt', 'handoff', ['--status', 'awaiting_review'], {
    status: 'review', readinessInput: ordinaryReadiness, answerKeys: [],
  });
  assert.equal(rereview.status, 'awaiting_review');
  await store('application-run-complete', ['--run-id', ordinary.runId, '--expected-revision', String(ordinary.revision)]);
  const alreadyReviewed = await store('job-get', ['--id', consulting.id]);
  assert.equal(alreadyReviewed.trackPreparation, undefined);
  assert.equal((await store('track-list')).tracks.find(track => track.id === second.id).stages.preparation.lastRun.status, 'complete');
  const applied = await store('job-transition', ['--id', consulting.id, '--status', 'applied',
    '--expected-revision', String(alreadyReviewed.revision), '--user-confirmed']);
  const priorHistory = await readFile(join(root, 'applications.jsonl'));
  const rediscovery = await store('track-create', [], { name: 'Overlap test', searchSchedule: daily });
  const finalSearch = await wake();
  assert.equal(finalSearch.track.id, rediscovery.id);
  assert.deepEqual(await store('track-discover', ['--id', rediscovery.id], packet(finalSearch, [
    observation(3, hourly, { url: `${ashby(3)}?utm_source=rediscovery`, source: 'hn' }),
  ])),
    { saved: 0, needsApproval: 0, skipped: 1, coverage: 'partial' });
  assert.deepEqual(await store('job-get', ['--id', consulting.id]), applied);
  assert.deepEqual(await readFile(join(root, 'applications.jsonl')), priorHistory);
}

async function recoverClaims({
  root, repo, jobs, call, store, editProfile, wake,
}, { first, older }) {
  // The owner can edit and complete an ordinary application run after a scheduled claim.
  const recoveryTracks = [];
  for (const number of [7, 8]) {
    const track = await store('track-create', [], { name: `Recovery track ${number}`, searchSchedule: daily, coverLetterId: 'none' });
    recoveryTracks.push(track);
    const search = await wake();
    assert.equal(search.track.id, track.id);
    const result = await store('track-discover', ['--id', track.id], packet(search, [observation(number, hourly)]));
    assert.equal(result.saved, 1);
  }
  for (const track of recoveryTracks) {
    await store('track-update', ['--id', track.id, '--expected-revision', String(track.revision)],
      { searchSchedule: null, preparationSchedule: daily });
  }
  const selected = await wake();
  assert.equal(selected.action, 'preparation');
  const otherTrack = recoveryTracks.find(track => track.id !== selected.run.trackId);
  const claim = await call('attempt', 'start', ['--id', selected.run.jobId, '--owner', 'Scheduled recovery',
    '--expected-revision', String(selected.run.jobRevision), '--track-run', selected.run.id]);
  for (const role of ['textbox', 'file']) {
    assert.equal((await call('attempt', 'handoff', ['--status', 'awaiting_review'], {
      status: 'review', readinessInput: requiredLetterObservation(claim.attempt.job.revision, role), answerKeys: [],
    }, true)).ok, false);
  }
  const active = await store('application-run-status');
  const edited = await store('application-run-update', ['--run-id', active.runId, '--expected-revision', String(active.revision)],
    { jobIds: [selected.run.jobId, older.id] });
  const blocked = await call('attempt', 'handoff', ['--status', 'needs_info'], {
    status: 'active', attemptRevision: claim.attempt.job.revision, handoffChecklist: ['cover_letter'],
  });
  assert.equal(blocked.status, 'needs_info');
  assert.deepEqual((await read(root, `sessions/${selected.run.jobId}.json`)).handoffChecklist, ['cover_letter']);
  assert.deepEqual(await store('application-run-status'), edited);
  const ownerSelected = await store('task-select', ['--id', older.id, '--expected-revision', String(older.revision), '--owner-confirmed']);
  const manual = await call('attempt', 'start', ['--id', older.id, '--owner', 'Ordinary review',
    '--expected-revision', String(ownerSelected.job.revision)]);
  assert.equal(manual.event, 'acquired');
  await call('attempt', 'handoff', ['--status', 'needs_info'], { status: 'active' });
  await store('application-run-complete', ['--run-id', edited.runId, '--expected-revision', String(edited.revision)]);
  assert.equal((await read(root, 'coordinator.json')).claim, null);
  const status = (await store('track-list')).tracks.find(row => row.id === selected.run.trackId).stages.preparation.lastRun;
  assert.equal(status.status, 'blocked');
  assert.equal(status.summary.outcome, 'attempt_not_completed');
  const later = await wake();
  assert.equal(later.action, 'preparation');
  assert.equal(later.run.trackId, otherTrack.id);

  const interrupted = new ClaimsService({
    claimTransaction: action => repo.claimTransaction(tx => action({
      ...tx, commit: async () => { throw new Error('synthetic interruption before acquisition'); },
    })),
  });
  await assert.rejects(interrupted.acquire(later.run.jobId, fromJSON('Scheduled recovery'), BigInt(later.run.jobRevision), later.run.id),
    /synthetic interruption before acquisition/);
  const retryable = await store('job-get', ['--id', later.run.jobId]);
  assert.equal(retryable.status, 'ready');
  assert.equal(retryable.track.decision, 'clear');
  assert.equal(retryable.track.revision, retryable.revision);
  assert.equal((await read(root, 'coordinator.json')).claim, null);

  await editProfile('profile-patch', { preferences: 'Legacy preferences fixture' });
  const workspace = plain(await jobs.workspace());
  assert.ok(workspace.jobTracks.tracks.some(track => track.id === first.id));
  assert.ok(workspace.jobs.some(job => job.id === older.id));
  const savedTrack = (await store('track-list')).tracks.find(track => track.id === first.id);
  assert.equal(savedTrack.effectiveSearch.targetTitles, undefined);
  assert.equal(savedTrack.effectiveSearch.remotePreference, 'remote-only');
}
