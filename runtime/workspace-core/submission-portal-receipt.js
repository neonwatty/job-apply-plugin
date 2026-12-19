import { createHash } from 'node:crypto';
import { validateJob } from '../contracts/workspace/jobs.js';
import { get, int, integer, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { liveSubmissionJobKey } from './fixture-auto-send-hold.js';
export function receipt(jobId, action, storeUpdated) {
    const receiptId = 'receiptId' in action ? action.receiptId
        : `receipt:${createHash('sha256').update(`${jobId}:${action.claimId}`).digest('hex')}`;
    return { status: 'confirmed_submitted', evidence: 'agent_observed_portal_confirmation',
        receiptId, storeUpdated };
}
export async function saveApplied(tx, id, job, now) {
    const at = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
    set(job, 'status', text('applied'));
    set(job, 'closedOutcome', null);
    set(job, 'revision', integer(int(get(job, 'revision')) + 1n));
    set(job, 'updatedAt', text(at));
    set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', text(at));
    validateJob(id, job);
    await tx.saveJobs(tx.jobs);
}
const greenhouseHosts = new Set(['job-boards.greenhouse.io', 'boards.greenhouse.io']);
/** Validate the agent's positive readback from the exact Greenhouse confirmation page. */
export function greenhouseRecoveryObservation(input, posting, employer, now) {
    const rejected = () => new JobsError('an observed confirmation for the exact Greenhouse posting is required');
    if (!input || Array.isArray(input) || typeof input !== 'object'
        || Object.keys(input).sort().join(',') !== 'formAbsent,notice,observedAt,url')
        throw rejected();
    const { formAbsent, notice, observedAt, url } = input;
    if (formAbsent !== true || typeof notice !== 'string' || typeof observedAt !== 'string' || typeof url !== 'string')
        throw rejected();
    const normalize = (text) => text.trim().replace(/\s+/gu, ' ').toLowerCase();
    const timestamp = Date.parse(observedAt);
    if (!Number.isFinite(timestamp) || timestamp > now || new Date(timestamp).toISOString() !== observedAt
        || !employer.trim() || normalize(notice) !== normalize(`Thank you for applying to ${employer}!`))
        throw rejected();
    const expected = new URL(posting);
    if (expected.protocol !== 'https:' || expected.username || expected.password || expected.port
        || !greenhouseHosts.has(expected.hostname) || !/^\/[a-z0-9._-]+\/jobs\/[0-9]+$/iu.test(expected.pathname)
        || url !== expected.origin + expected.pathname + '/confirmation')
        throw rejected();
    return { observedAt, proof: [url, normalize(notice)] };
}
export async function recordGreenhouseRecovery(tx, ledger, target, observation, now) {
    const { jobId, jobRevision, job, targetFingerprint } = target;
    const { observedAt, proof } = greenhouseRecoveryObservation(observation, string(get(job, 'normalizedUrl')) ?? '', string(get(job, 'company')) ?? '', now);
    const confirmation = 'sha256:' + createHash('sha256').update(JSON.stringify(['browser-recovery', proof])).digest('hex');
    const key = liveSubmissionJobKey(jobId), stored = await ledger.read(key);
    if (stored?.targetFingerprint !== targetFingerprint)
        throw new JobsError('no matching uncertain submission to reconcile');
    const prior = 'receiptId' in stored && stored.browserRecovery?.confirmation === confirmation ? stored : null;
    const current = int(get(job, 'revision')), status = string(get(job, 'status')), expected = BigInt(jobRevision);
    if (prior && status === 'applied' && (current === expected || current === expected + 1n))
        return receipt(jobId, prior, true);
    if (current !== expected || status !== 'awaiting_review')
        throw new JobsError('job review is no longer current');
    const recovered = prior ?? await preserveRecoveryReceipt(ledger, key, stored, confirmation, observedAt, target);
    await saveApplied(tx, jobId, job, now);
    return receipt(jobId, recovered, true);
}
async function preserveRecoveryReceipt(ledger, key, previous, confirmation, observedAt, { jobId, targetFingerprint }) {
    if (previous.status !== 'uncertain' || previous.normalFixture || !/^[a-f0-9]{64}$/.test(previous.claimId))
        throw new JobsError('no matching uncertain submission to reconcile');
    const approval = previous.claimedAt === undefined ? await ledger.read(`approval-${previous.approvalId}`) : null;
    // Legacy approvals may be claimed at any time before expiry. Only an
    // observation at or after expiry is guaranteed to follow an undated claim.
    const earliest = previous.claimedAt === undefined ? approval?.expiresAt : previous.claimedAt;
    if (typeof earliest !== 'number' || !Number.isSafeInteger(earliest) || Date.parse(observedAt) < earliest)
        throw new JobsError('the portal observation must be newer than the previous attempt began');
    const receiptId = 'receipt:' + createHash('sha256').update(`${jobId}:${previous.claimId}:${confirmation}`).digest('hex');
    const recovered = { status: 'confirmed', targetFingerprint, receiptId,
        browserRecovery: { previousAttempt: previous, confirmation, observedAt } };
    await ledger.write(key, recovered);
    return recovered;
}
