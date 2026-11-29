import { activeApplicationRun, currentRunJobIds, validateApplicationRuns } from '../contracts/workspace/application-runs.js';
import { ashbyJobPath, isScheduledAshbyJobUrl } from '../contracts/workspace/ashby-job-url.js';
import { coverLetterControlId } from '../contracts/workspace/cover-letters.js';
import { fromJSON, get, int, integer, object, same, set, string, text, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { ClaimTransaction } from './claims.js';
import { defaultTrackResume, effectiveSearchDigest, effectiveTrackSearch, getTrackState, storedTrack } from './job-tracks.js';
import { preflightJobRecord } from './job-preflight.js';
import { finishTrackRun, requireRunningTrack, trackApplicationId, trackRun } from './track-run-state.js';
import { trackJobEligible } from './track-work.js';
import { coverLetterReference, effectiveTrackCoverLetter, savedCoverLetter } from './cover-letters.js';

const document = (value: unknown): Document => object(fromJSON(value), 'scheduled preparation value');

const profileRevision = (profile: Document): bigint =>
  int(get(object(get(profile, 'metadata'), 'profile metadata'), 'revision')) ?? 1n;

function storedSlot(jobs: Document, job: Document, id: string): { slot: Document; track: Document; settings: Document } {
  const state = getTrackState(jobs), assignment = object(get(job, 'track'), 'job track assignment');
  const trackId = string(get(assignment, 'id'))!;
  const slot = trackRun(state, trackId, 'preparation');
  if (slot === null || string(get(slot, 'id')) !== id || string(get(slot, 'jobId')) !== string(get(job, 'id')))
    throw new JobsError('job track preparation run does not exist');
  return { slot, track: storedTrack(state, trackId), settings: object(get(state, 'settings'), 'job track settings') };
}

/** Set up a single-job native run. The claim broker is still the only acquisition owner. */
export async function stageTrackPreparation(tx: ClaimTransaction, job: Document, id: string, now: string): Promise<Document> {
  if (activeApplicationRun(tx.jobs) !== null) throw new JobsError('an application run is already active');
  const { slot, track, settings } = storedSlot(tx.jobs, job, id);
  requireRunningTrack(slot, track, settings, Date.parse(now));
  const searchDigest = effectiveSearchDigest(effectiveTrackSearch(track, object(get(tx.profile, 'profile'), 'profile.profile')));
  if (get(slot, 'binding') !== null || int(get(slot, 'jobRevision')) !== int(get(job, 'revision'))
    || !trackJobEligible(job, string(get(track, 'id'))!, get(settings, 'requireApproval') === true, searchDigest)
    || !isScheduledAshbyJobUrl(string(get(job, 'url')))) throw new JobsError('job track preparation eligibility revision conflict');
  const metadata = object(get(tx.jobs, 'metadata'), 'jobs metadata');
  const resumes = object(get(tx.resumes, 'resumes'), 'resumes');
  const resumeId = string(get(track, 'resumeId') ?? defaultTrackResume(resumes));
  const resumeValue = resumeId === null ? null : get(resumes, resumeId);
  const resume = resumeValue === null ? null : object(resumeValue, 'resume');
  const setValue = tx.facts && resumeId ? get(object(get(tx.facts, 'sets'), 'resume fact sets'), resumeId) : null;
  const versions = setValue ? get(object(setValue, 'resume fact set'), 'versions') : null;
  const facts = Array.isArray(versions) && versions.length ? object(versions.at(-1)!, 'resume facts') : null;
  const fail = async (reason: string): Promise<never> => {
    finishTrackRun(slot, 'blocked', document({ reason }));
    set(metadata, 'updatedAt', text(now));
    await tx.saveJobs(tx.jobs);
    throw new JobsError('job track preparation preflight failed');
  };
  if (resume === null || get(resume, 'deletedAt') !== null || string(get(resume, 'storageKind')) !== 'managed')
    return fail('managed_resume_required');
  if (facts === null || string(get(facts, 'state')) !== 'confirmed'
    || string(get(facts, 'contentRevision')) !== string(get(resume, 'contentRevision')))
    return fail('confirmed_resume_facts_required');
  const runId = trackApplicationId(slot);
  const selection = document({ resumeId, contentRevision: string(get(resume, 'contentRevision')), factRevision: null, confirmedAt: now });
  set(selection, 'factRevision', get(facts, 'revision'));
  const applicationRun = document({ runId, status: 'active', revision: 1, selection: {},
    queueVersions: [{revision: 1, jobIds: [string(get(job, 'id'))], updatedAt: now}],
    createdAt: now, updatedAt: now, completedAt: null });
  set(applicationRun, 'selection', selection);
  const runs = validateApplicationRuns(metadata) ?? document({ activeRunId: null, runs: {} });
  const indexed = object(get(runs, 'runs'), 'application runs');
  if (get(indexed, runId) !== null) throw new JobsError('job track application run already exists');
  set(indexed, runId, applicationRun);
  set(runs, 'activeRunId', text(runId));
  set(metadata, 'applicationRuns', runs);
  const preflight = await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs);
  if (get(preflight, 'ready') !== true) {
    indexed.delete(text(runId));
    set(runs, 'activeRunId', null);
    return fail('resume_or_profile_preflight_failed');
  }
  const binding = document({});
  set(binding, 'resumeRevision', get(resume, 'revision'));
  set(binding, 'profileRevision', integer(profileRevision(tx.profile)));
  const letter = effectiveTrackCoverLetter(tx.jobs, track, settings);
  if (letter !== null) set(binding, 'coverLetter', coverLetterReference(letter));
  set(slot, 'binding', binding);
  return slot;
}

export function boundCoverLetter(jobs: Document, slot: Document): Document | null {
  const value = get(object(get(slot, 'binding'), 'track binding'), 'coverLetter');
  if (value === null) return null;
  const reference = object(value, 'cover letter reference');
  const letter = savedCoverLetter(jobs, get(reference, 'id'));
  return letter !== null && same(get(letter, 'revision'), get(reference, 'revision')) ? letter : null;
}

/** Read only a fresh, validated live observation for the named cover letter control. */
export function reviewedCoverLetter(jobs: Document, slot: Document, session: Document, pasteGranted: boolean): Document | null {
  const input = object(get(session, 'readinessInput'), 'readiness input');
  const form = object(get(input, 'observedForm'), 'observed form');
  const controls = (get(form, 'controls') as Value[]).map(item => object(item, 'form control'));
  const control = controls.find(item => string(get(item, 'id')) === coverLetterControlId);
  if (!control) return null;
  const observation = object(get(input, 'observation'), 'observation');
  const observed = (get(observation, 'controls') as Value[]).map(item => object(item, 'observed control'))
    .find(item => string(get(item, 'controlId')) === coverLetterControlId);
  const completed = observed !== undefined && string(get(observed, 'state')) === 'complete'
    && same(get(observed, 'observationRevision'), get(input, 'expectedObservationRevision'));
  if (!completed && get(control, 'required') !== true) return null;
  const letter = boundCoverLetter(jobs, slot);
  if (!completed || string(get(control, 'role')) !== 'textbox' || letter === null || !pasteGranted)
    throw new JobsError('cover letter requires owner attention');
  return coverLetterReference(letter);
}

export function isScheduledRun(jobs: Document): boolean {
  const active = activeApplicationRun(jobs);
  if (active === null) return false;
  return object(get(getTrackState(jobs), 'runs'), 'job track runs').entries().some(([, value]) => {
    const slot = object(value, 'job track run');
    return string(get(slot, 'status')) === 'running' && get(slot, 'binding') !== null
      && string(get(active, 'runId')) === trackApplicationId(slot);
  });
}

export function scheduledOperation(jobs: Document, profile: Document, resumes: Document, job: Document, id: string, now: string): Document {
  const { slot, track, settings } = storedSlot(jobs, job, id);
  requireRunningTrack(slot, track, settings, Date.parse(now));
  const active = activeApplicationRun(jobs);
  const binding = get(slot, 'binding');
  if (active === null || string(get(active, 'runId')) !== trackApplicationId(slot) || int(get(active, 'revision')) !== 1n
    || currentRunJobIds(active).length !== 1 || currentRunJobIds(active)[0] !== string(get(job, 'id'))
    || int(get(job, 'revision')) !== int(get(slot, 'jobRevision'))! + 1n || binding === null
    || int(get(object(binding, 'track binding'), 'profileRevision')) !== profileRevision(profile))
    throw new JobsError('job track preparation bindings changed');
  const selection = object(get(active, 'selection'), 'application run selection');
  const resume = get(object(get(resumes, 'resumes'), 'resumes'), string(get(selection, 'resumeId'))!);
  if (resume === null || get(object(resume, 'resume'), 'deletedAt') !== null
    || int(get(object(resume, 'resume'), 'revision')) !== int(get(object(binding, 'track binding'), 'resumeRevision')))
    throw new JobsError('job track resume binding changed');
  return slot;
}

export function sameScheduledDestination(job: Document, value: Value): boolean {
  try {
    if (!isScheduledAshbyJobUrl(string(get(job, 'url')))) return false;
    const expected = new URL(string(get(job, 'url'))!);
    const visible = new URL(string(value) ?? '');
    const path = ashbyJobPath(expected.href)!;
    return visible.origin === expected.origin && !visible.username && !visible.password
      && [path, `${path}/application`].includes(visible.pathname.replace(/\/$/u, ''));
  } catch { return false; }
}
