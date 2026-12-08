import { get, int, object, string } from '../contracts/workspace/values.js';
import type { ClaimRepository } from './claims.js';
import type { SubmissionLedger } from './live-submission.js';
import { matchesNormalHandoffPosting, type NormalHandoffFixture } from './normal-handoff-fixture.js';
import { normalHandoffTrackPolicyKey, normalTrackPolicy, type NormalReview } from './normal-handoff-track-policy.js';

export class NormalHandoffReview {
  constructor(private readonly fixture: NormalHandoffFixture, private readonly repository: ClaimRepository,
    private readonly ledger: SubmissionLedger) {}

  get browser() { return this.fixture.browser; }

  async begin(jobId: string, attemptRevision: bigint, destination: string | null) {
    if (destination !== this.fixture.origin + '/jobs/' + jobId) return false;
    const response = await this.fixture.request('begin-review', { jobId, attemptRevision: String(attemptRevision) }).catch(() => null);
    return response === true;
  }

  async capture(jobId: string, revision: bigint, acknowledgment?: string): Promise<NormalReview | null> {
    const attemptRevision = String(revision), jobRevision = String(revision + 1n);
    const reference = await this.fixture.request('bind-review', { jobId, attemptRevision, jobRevision, acknowledgment }).catch(() => null);
    if (typeof reference !== 'string' || !/^[a-f0-9]{64}$/.test(reference)) return null;
    return { jobId, attemptRevision, jobRevision, reference, origin: this.fixture.origin };
  }

  async retain(review: NormalReview) {
    return this.repository.claimTransaction(async tx => {
      const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), review.jobId);
      if (raw === null) return false;
      const job = object(raw, 'job');
      if (String(int(get(job, 'revision'))) !== review.jobRevision || string(get(job, 'status')) !== 'awaiting_review'
        || review.origin !== this.fixture.origin || get(job, 'deletedAt') !== null
        || !matchesNormalHandoffPosting(this.fixture, review.jobId, string(get(job, 'url')), string(get(job, 'ats')))) return false;
      const session = tx.sessions.find(entry => string(get(entry, 'applicationId')) === review.jobId);
      const readiness = session && get(session, 'readiness');
      if (!readiness || String(int(get(object(readiness, 'readiness'), 'attemptRevision'))) !== review.attemptRevision) return false;
      const policy = await normalTrackPolicy(this.ledger);
      policy.normalReviews = [...(policy.normalReviews ?? []).filter(item => item.jobId !== review.jobId), review];
      await this.ledger.write(normalHandoffTrackPolicyKey, policy);
      return true;
    });
  }
}
