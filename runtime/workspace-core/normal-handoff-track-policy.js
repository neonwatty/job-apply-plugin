import { fromJSON, get, int, object, string, JobsError } from '../contracts/workspace/values.js';
import { getTrackState } from './job-tracks.js';
import { fixtureTrackPolicyKey } from './fixture-auto-send-hold.js';
export const normalHandoffTrackPolicyKey = fixtureTrackPolicyKey;
export async function normalTrackPolicy(ledger) {
    const policy = await ledger.read(normalHandoffTrackPolicyKey);
    if (policy && (typeof policy.enabled !== 'boolean' || !Array.isArray(policy.trackIds)
        || policy.trackIds.some(id => typeof id !== 'string')
        || policy.entries !== undefined && (!Array.isArray(policy.entries) || policy.entries.some(entry => typeof entry?.status !== 'string'))
        || policy.normalJobs !== undefined && (!Array.isArray(policy.normalJobs) || policy.normalJobs.some(id => typeof id !== 'string'))
        || policy.normalReviews !== undefined && (!Array.isArray(policy.normalReviews) || policy.normalReviews.some(review => !review
            || Object.keys(review).length !== 5 || typeof review.jobId !== 'string' || !/^https?:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(review.origin)
            || !/^[a-f0-9]{64}$/.test(review.reference) || !/^[1-9][0-9]{0,29}$/.test(review.attemptRevision)
            || !/^[1-9][0-9]{0,29}$/.test(review.jobRevision)))))
        throw new JobsError('fictional Track Auto-submit settings are unavailable');
    return policy ?? { enabled: false, trackIds: [], generation: 0, entries: [] };
}
export function requireNormalTrack(policy, jobs, job) {
    if (policy.enabled !== true || !Array.isArray(policy.trackIds))
        throw new JobsError('Track Auto-submit is off');
    const assignment = get(job, 'track');
    const membership = assignment === null ? object(fromJSON({}), 'no track') : object(assignment, 'job track');
    const id = string(get(membership, 'id'));
    const tracks = object(get(getTrackState(jobs), 'tracks'), 'Job Tracks');
    const raw = id && get(tracks, id);
    if (!id || !raw || !policy.trackIds.includes(id) || get(object(raw, 'Job Track'), 'enabled') !== true
        || !['clear', 'approved'].includes(string(get(membership, 'decision')) ?? '') || int(get(membership, 'revision')) === null)
        throw new JobsError('the job is outside the selected Track scope');
}
export async function rememberNormalTrackJob(ledger, policy, jobId) {
    if (!policy.normalJobs?.includes(jobId)) {
        (policy.normalJobs ??= []).push(jobId);
        await ledger.write(normalHandoffTrackPolicyKey, policy);
    }
}
