import { createHash } from 'node:crypto';
export const fixtureTrackPolicyKey = 'fixture-track-auto';
export const liveSubmissionJobKey = (id) => 'job-' + createHash('sha256').update(id).digest('hex');
/** Consult both durable fixture lanes while holding the canonical Store lock. */
export async function hasUnresolvedFixtureAutoSend(ledger, history) {
    // A Lab claim alone has issued no browser ticket. An armed entry may already have reached the portal.
    if (history.entries?.some(entry => entry.status === 'armed' || entry.status === 'submission_uncertain'))
        return true;
    for (const id of history.normalJobs ?? []) {
        const record = await ledger.read(liveSubmissionJobKey(id));
        if (record?.normalFixture && record.status !== 'confirmed')
            return true;
    }
    return false;
}
