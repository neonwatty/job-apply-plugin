import { createHash } from 'node:crypto';

export const fixtureTrackPolicyKey = 'fixture-track-auto';
export const liveSubmissionJobKey = (id: string) => 'job-' + createHash('sha256').update(id).digest('hex');

export type FixtureAutoSendHistory = { entries?: readonly { status: string }[]; normalJobs?: readonly string[] };

/** Consult both durable fixture lanes while holding the canonical Store lock. */
export async function hasUnresolvedFixtureAutoSend(
  ledger: { read(key: string): Promise<unknown> }, history: FixtureAutoSendHistory,
) {
  // A Lab claim alone has issued no browser ticket. An armed entry may already have reached the portal.
  if (history.entries?.some(entry => entry.status === 'armed' || entry.status === 'submission_uncertain')) return true;
  for (const id of history.normalJobs ?? []) {
    const record = await ledger.read(liveSubmissionJobKey(id)) as { normalFixture?: string; status?: string } | null;
    if (record?.normalFixture && record.status !== 'confirmed') return true;
  }
  return false;
}
