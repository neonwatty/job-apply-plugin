import { get, int, object, string } from '../contracts/workspace/values.js';
import { matchesNormalHandoffPosting } from './normal-handoff-fixture.js';
import { normalHandoffTrackPolicyKey, normalTrackPolicy } from './normal-handoff-track-policy.js';
export class NormalHandoffReview {
    fixture;
    repository;
    ledger;
    constructor(fixture, repository, ledger) {
        this.fixture = fixture;
        this.repository = repository;
        this.ledger = ledger;
    }
    get browser() { return this.fixture.browser; }
    async begin(jobId, attemptRevision, destination) {
        if (destination !== this.fixture.origin + '/jobs/' + jobId)
            return false;
        const response = await this.fixture.request('begin-review', { jobId, attemptRevision: String(attemptRevision) }).catch(() => null);
        return response === true;
    }
    async capture(jobId, revision, acknowledgment) {
        const attemptRevision = String(revision), jobRevision = String(revision + 1n);
        const reference = await this.fixture.request('bind-review', { jobId, attemptRevision, jobRevision, acknowledgment }).catch(() => null);
        if (typeof reference !== 'string' || !/^[a-f0-9]{64}$/.test(reference))
            return null;
        return { jobId, attemptRevision, jobRevision, reference, origin: this.fixture.origin };
    }
    async retain(review) {
        return this.repository.claimTransaction(async (tx) => {
            const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), review.jobId);
            if (raw === null)
                return false;
            const job = object(raw, 'job');
            if (String(int(get(job, 'revision'))) !== review.jobRevision || string(get(job, 'status')) !== 'awaiting_review'
                || review.origin !== this.fixture.origin || get(job, 'deletedAt') !== null
                || !matchesNormalHandoffPosting(this.fixture, review.jobId, string(get(job, 'url')), string(get(job, 'ats'))))
                return false;
            const session = tx.sessions.find(entry => string(get(entry, 'applicationId')) === review.jobId);
            const readiness = session && get(session, 'readiness');
            if (!readiness || String(int(get(object(readiness, 'readiness'), 'attemptRevision'))) !== review.attemptRevision)
                return false;
            const policy = await normalTrackPolicy(this.ledger);
            policy.normalReviews = [...(policy.normalReviews ?? []).filter(item => item.jobId !== review.jobId), review];
            await this.ledger.write(normalHandoffTrackPolicyKey, policy);
            return true;
        });
    }
}
