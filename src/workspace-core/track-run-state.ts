import { fromJSON, get, int, integer, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { TrackStage } from '../contracts/workspace/job-tracks.js';
import { activeApplicationRun, currentRunJobIds, validateApplicationRuns } from '../contracts/workspace/application-runs.js';

export const trackRunKey = (trackId: string, stage: TrackStage): string => `${trackId}:${stage}`;
export const trackApplicationId = (slot: Document): string => `run-${(string(get(slot, 'id'))!).slice('track-run-'.length)}`;

export function trackRun(state: Document, trackId: string, stage: TrackStage): Document | null {
  const raw = get(object(get(state, 'runs'), 'job track runs'), trackRunKey(trackId, stage));
  return raw === null ? null : object(raw, 'job track run');
}

export function setTrackRun(state: Document, trackId: string, stage: TrackStage, run: Document): void {
  set(object(get(state, 'runs'), 'job track runs'), trackRunKey(trackId, stage), run);
}

export function requireRunningTrack(run: Document, track: Document, settings: Document, now: number): void {
  if (get(track, 'enabled') !== true || int(get(run, 'trackRevision')) !== int(get(track, 'revision'))
    || int(get(run, 'settingsRevision')) !== int(get(settings, 'revision')))
    throw new JobsError('job track settings revision conflict');
  if (string(get(run, 'status')) !== 'running' || Date.parse(string(get(run, 'expiresAt'))!) <= now)
    throw new JobsError('job track run is no longer active');
}

export function finishTrackRun(run: Document, status: 'complete' | 'blocked' | 'expired', summary: Value): void {
  set(run, 'status', text(status));
  set(run, 'summary', summary);
}

export function reconcileTrackPreparation(jobs: Document, slot: Document, claimedJobId: string | null, now: string, letter: Value = null): boolean {
  if (string(get(slot, 'status')) !== 'running' || get(slot, 'binding') === null || claimedJobId !== null) return false;
  const id = string(get(slot, 'jobId'))!;
  const active = activeApplicationRun(jobs);
  if (active === null || string(get(active, 'runId')) !== trackApplicationId(slot) || int(get(active, 'revision')) !== 1n
    || currentRunJobIds(active).join('\0') !== id) {
    // A changed or completed run no longer belongs to this scheduled reservation.
    finishTrackRun(slot, 'blocked', object(fromJSON({ outcome: 'attempt_not_completed' }), 'job track preparation summary'));
    return true;
  }
  const raw = get(object(get(jobs, 'jobs'), 'jobs'), id);
  const job = raw === null ? null : object(raw, 'job');
  const status = job === null ? null : string(get(job, 'status'));
  const expires = Date.parse(string(get(slot, 'expiresAt'))!);
  if ((status === 'in_progress' || status === 'ready') && Date.parse(now) < expires) return false;
  const validHandoff = job !== null && int(get(job, 'revision'))! >= int(get(slot, 'jobRevision'))! + 2n;
  const outcome = validHandoff && status === 'awaiting_review' ? 'review'
    : validHandoff && status === 'needs_info' ? 'needs_attention' : 'attempt_not_completed';
  const selection = object(get(active, 'selection'), 'application run selection');
  const summary = object(fromJSON({ outcome }), 'job track preparation summary');
  set(summary, 'resumeId', get(selection, 'resumeId'));
  set(summary, 'resumeRevision', get(object(get(slot, 'binding'), 'track binding'), 'resumeRevision'));
  set(summary, 'factRevision', get(selection, 'factRevision'));
  if (outcome === 'review' && job !== null) {
    const prepared = object(fromJSON({}), 'job track preparation');
    for (const field of ['resumeId', 'resumeRevision', 'factRevision']) set(prepared, field, get(summary, field));
    set(prepared, 'contentRevision', get(selection, 'contentRevision'));
    if (letter !== null) set(prepared, 'coverLetter', letter);
    set(job, 'trackPreparation', prepared);
  }
  finishTrackRun(slot, outcome === 'review' ? 'complete' : 'blocked', summary);
  const runs = validateApplicationRuns(object(get(jobs, 'metadata'), 'jobs metadata'))!;
  set(active, 'status', text('completed'));
  set(active, 'revision', integer(2n));
  set(active, 'completedAt', text(now));
  set(active, 'updatedAt', text(now));
  set(runs, 'activeRunId', null);
  return true;
}
