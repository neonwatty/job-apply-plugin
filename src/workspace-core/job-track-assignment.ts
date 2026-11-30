import { activeApplicationRun, currentRunJobIds } from '../contracts/workspace/application-runs.js';
import { emptyObject } from '../contracts/workspace/jobs.js';
import { get, fromJSON, int, integer, object, set, string, text } from '../contracts/workspace/values.js';
import type { Document } from '../contracts/workspace/values.js';
import { stamp } from './job-provenance.js';

export interface TrackAssignment {
  id: string;
  protectedJobIds: ReadonlySet<string>;
}

export function trackAssignment(document: Document, id: string, claimedJobId: string | null): TrackAssignment {
  const run = activeApplicationRun(document);
  const protectedJobIds = new Set(run === null ? [] : currentRunJobIds(run));
  if (claimedJobId !== null) protectedJobIds.add(claimedJobId);
  return { id, protectedJobIds };
}

export function existingAssignment(job: Document, assignment: TrackAssignment) {
  const current = get(job, 'track');
  if (current !== null) {
    return string(get(object(current, 'job track assignment'), 'id')) === assignment.id
      ? { action: 'noop' }
      : { action: 'conflict', reason: 'job already belongs to a different track' };
  }
  const id = string(get(job, 'id'))!;
  if (assignment.protectedJobIds.has(id) || get(job, 'inputSelection') !== null
    || !['saved', 'ready'].includes(string(get(job, 'status'))!)) {
    return { action: 'conflict', reason: 'job has an application or handoff to preserve' };
  }
  return { action: 'update', fields: ['track'] };
}

export function assignTrack(job: Document, trackId: string, now: string, existing: boolean): void {
  const revision = int(get(job, 'revision'))! + (existing ? 1n : 0n);
  const current = get(job, 'provenance');
  const provenance = current === null ? emptyObject() : object(current, 'job provenance');
  set(job, 'revision', integer(revision));
  set(job, 'updatedAt', text(now));
  // Assignment changes the criteria on the job. Keep it pending under the existing Store contract.
  set(job, 'track', set(object(fromJSON({ id: trackId, decision: 'uncertain', reason: 'criteria_changed' }), 'job track assignment'),
    'revision', integer(revision)));
  set(job, 'provenance', stamp(provenance, ['track'], 'human', job, now));
}
