import { createHash } from 'node:crypto';
import { validateJob } from '../contracts/workspace/jobs.js';
import { get, int, integer, object, set, text, JobsError } from '../contracts/workspace/values.js';
import type { Document } from '../contracts/workspace/values.js';
import type { ClaimTransaction } from './claims.js';

export function receipt(jobId: string, action: { claimId: string } | { receiptId: string }, storeUpdated: boolean) {
  const receiptId = 'receiptId' in action ? action.receiptId
    : `receipt:${createHash('sha256').update(`${jobId}:${action.claimId}`).digest('hex')}`;
  return { status: 'confirmed_submitted' as const, evidence: 'agent_observed_portal_confirmation' as const,
    receiptId, storeUpdated };
}

export async function saveApplied(tx: ClaimTransaction, id: string, job: Document, now: number) {
  const at = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  set(job, 'status', text('applied'));
  set(job, 'closedOutcome', null);
  set(job, 'revision', integer(int(get(job, 'revision'))! + 1n));
  set(job, 'updatedAt', text(at));
  set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', text(at));
  validateJob(id, job);
  await tx.saveJobs(tx.jobs);
}

const greenhouseHosts = new Set(['job-boards.greenhouse.io', 'boards.greenhouse.io']);

/** Validate the agent's positive readback from the exact Greenhouse confirmation page. */
export function greenhouseRecoveryObservation(input: unknown, posting: string, employer: string, now: number) {
  const rejected = () => new JobsError('an observed confirmation for the exact Greenhouse posting is required');
  if (!input || Array.isArray(input) || typeof input !== 'object'
    || Object.keys(input).sort().join(',') !== 'formAbsent,notice,observedAt,url') throw rejected();
  const { formAbsent, notice, observedAt, url } = input as Record<string, unknown>;
  if (formAbsent !== true || typeof notice !== 'string' || typeof observedAt !== 'string' || typeof url !== 'string')
    throw rejected();
  const normalize = (text: string) => text.trim().replace(/\s+/gu, ' ').toLowerCase();
  const timestamp = Date.parse(observedAt);
  if (!Number.isFinite(timestamp) || timestamp > now || new Date(timestamp).toISOString() !== observedAt
    || !employer.trim() || normalize(notice) !== normalize(`Thank you for applying to ${employer}!`))
    throw rejected();
  const expected = new URL(posting);
  if (expected.protocol !== 'https:' || expected.username || expected.password || expected.port
    || !greenhouseHosts.has(expected.hostname) || !/^\/[a-z0-9._-]+\/jobs\/[0-9]+$/iu.test(expected.pathname)
    || url !== expected.origin + expected.pathname + '/confirmation') throw rejected();
  return { observedAt, proof: [url, normalize(notice)] };
}
