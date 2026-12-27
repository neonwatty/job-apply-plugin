import { randomUUID } from 'node:crypto';
import { claimExpired, claimHeartbeatSeconds, claimLeaseSeconds, heartbeatClaim, makeClaim, publicClaim, requireClaim, requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { buildClaimSession, validateClaimHandoff } from '../contracts/workspace/claim-session.js';
import { validateReviewRestartEvidence } from '../contracts/workspace/review-restart.js';
import { safeId, validateJob } from '../contracts/workspace/jobs.js';
import { strip } from '../contracts/workspace/job-url.js';
import { copy, fromJSON, get, has, int, integer, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { preflightJobRecord, reviewedInputsFingerprint } from './job-preflight.js';
import { consumeAutofillAuthority } from '../contracts/workspace/application-authority.js';
import { effectiveAuthority } from './application-authority.js';
import { pendingChallenge, reselectedChallenge } from './challenge-recovery.js';
import { boundCoverLetter, isScheduledRun, reviewedCoverLetter, scheduledOperation, stageTrackPreparation } from './track-preparation.js';
import { approvedScreeningSources, requireScreeningSourcesRevision } from './screening-sources.js';
const doc = (value) => object(fromJSON(value), 'claim result');
function latestFacts(tx, resumeId) {
    const setValue = tx.facts ? get(object(get(tx.facts, 'sets'), 'resume fact sets'), resumeId) : null;
    const versions = setValue === null ? null : get(object(setValue, 'resume fact set'), 'versions');
    return Array.isArray(versions) && versions.length ? object(versions[versions.length - 1], 'resume facts') : null;
}
export class OptionalFieldReviewError extends JobsError {
    controlIds;
    constructor(controlIds) {
        super('review optional fields before handoff');
        this.controlIds = controlIds;
    }
}
// Preflight already verified the selected résumé and fact revision under this lock.
// Only the host can attest to field meaning, permission and visible readback.
export function checkOptionalFields(readiness, packet, facts, skips) {
    const blanks = get(readiness, 'optionalUnansweredControlIds');
    const sources = new Map([
        ['linkedin', 'linkedInUrl'], ['github', 'githubUrl'], ['portfolio', 'portfolioUrl'], ['website', 'websiteUrl'],
    ]);
    const pending = new Set(blanks.map(item => string(item)));
    const observation = object(get(packet, 'observation'), 'observation');
    for (const entry of get(observation, 'controls')) {
        const control = object(entry, 'control');
        if (!pending.has(string(get(control, 'controlId'))))
            continue;
        if (string(get(control, 'state')) !== 'missing'
            || int(get(control, 'observationRevision')) !== int(get(readiness, 'observationRevision')))
            throw new JobsError('optional control needs fresh verification');
    }
    const reasons = ['owner_declined', 'not_authorized', 'not_applicable', 'no_value', 'ask_at_review'];
    for (const [key, value] of skips.entries()) {
        const id = string(key), reason = string(value);
        if (!pending.has(id) || !reasons.includes(reason ?? ''))
            throw new JobsError('invalid optional field decision');
        const field = id.replace(/\.[0-9]+$/u, '').replace(/^(links|profile|contact|social)\./u, '').replace(/[._-]?url$/u, '');
        const source = sources.get(field);
        if (reason === 'no_value' && source && facts && string(get(facts, source))?.trim())
            continue;
        pending.delete(id);
    }
    if (pending.size)
        throw new OptionalFieldReviewError([...pending]);
}
function activeJob(jobs, id, error = 'job does not exist') {
    const value = get(object(get(jobs, 'jobs'), 'jobs'), id);
    if (value === null || get(object(value, 'job'), 'deletedAt') !== null)
        throw new JobsError(error);
    return object(value, 'job');
}
function owner(value) {
    const label = string(value);
    if (label === null || !strip(label))
        throw new JobsError('owner label must be a non-empty string');
}
function transitioned(job, target, at) {
    const result = copy(job);
    set(result, 'status', text(target));
    set(result, 'closedOutcome', null);
    set(result, 'revision', integer(int(get(job, 'revision')) + 1n));
    set(result, 'updatedAt', text(at));
    if (has(result, 'inputSelection'))
        set(object(get(result, 'inputSelection'), 'input selection'), 'jobRevision', get(result, 'revision'));
    return validateJob(string(get(job, 'id')), result);
}
function projectJob(job) {
    const result = doc({});
    for (const field of ['id', 'role', 'company', 'location', 'workplaceType', 'employmentType', 'status', 'priority', 'revision', 'createdAt', 'updatedAt'])
        if (has(job, field))
            set(result, field, get(job, field));
    return result;
}
function operation(kind, job, at, eventName, status, claim) {
    const operationId = randomUUID(), id = string(get(job, 'id'));
    const event = doc({ schemaVersion: 1, eventId: `coordinator-${operationId}`, applicationId: id, event: eventName, status, answerKeys: [], at });
    for (const field of ['company', 'role', 'ats'])
        if (string(get(job, field)) !== null)
            set(event, field, get(job, field));
    const result = doc({ kind, operationId, jobId: id, at });
    set(result, 'historyEvent', event);
    set(result, 'resultClaim', claim);
    if (kind !== 'recover') {
        set(result, 'sourceStatus', get(job, 'status'));
        set(result, 'targetStatus', text(status));
        set(result, 'expectedRevision', get(job, 'revision'));
    }
    return result;
}
// Check under the Store lock before starting work. An absent reader or an
// incomplete lookup cannot establish that no submission attempt exists.
async function checkRecoveryDelivery(tx, id) {
    const submissions = await tx.readLiveSubmissions?.([id]);
    if (submissions?.get(id) !== null || tx.history.some(event => string(get(event, 'applicationId')) === id && ['event', 'status'].some(field => ['completed', 'submitted', 'confirmed_submitted', 'applied'].includes(string(get(event, field)) ?? '')))) {
        throw new JobsError('verify submission status before recovering this application');
    }
}
export class ClaimsService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')) {
        this.repository = repository;
        this.now = now;
    }
    status() {
        return this.repository.claimTransaction(async (tx) => set(doc({ leaseSeconds: claimLeaseSeconds, heartbeatSeconds: claimHeartbeatSeconds }), 'claim', publicClaim(get(tx.coordinator, 'claim'), this.now())));
    }
    confirmInput(id, resumeId, expectedJob, expectedResume, expectedFacts, confirmed) {
        safeId(id);
        safeId(resumeId);
        if (!confirmed)
            throw new JobsError('resume and facts require owner confirmation in chat');
        return this.repository.claimTransaction(async (tx) => {
            const job = activeJob(tx.jobs, id);
            if (int(get(job, 'revision')) !== expectedJob)
                throw new JobsError('job revision conflict');
            if (!['saved', 'needs_info', 'ready'].includes(string(get(job, 'status'))))
                throw new JobsError('job cannot change its input selection');
            requireJobUnclaimed(tx.coordinator, id);
            const resumeValue = get(object(get(tx.resumes, 'resumes'), 'resumes'), resumeId);
            if (resumeValue === null)
                throw new JobsError('resume does not exist');
            const resume = object(resumeValue, 'resume');
            if (get(resume, 'deletedAt') !== null || string(get(resume, 'storageKind')) !== 'managed'
                || int(get(resume, 'revision')) !== expectedResume)
                throw new JobsError('resume revision conflict');
            const observation = await tx.files.observation(resume);
            if (!observation.exists || observation.digest !== string(get(resume, 'digest')))
                throw new JobsError('resume file changed');
            const latest = latestFacts(tx, resumeId);
            if (!latest || int(get(latest, 'revision')) !== expectedFacts || string(get(latest, 'state')) !== 'confirmed'
                || string(get(latest, 'contentRevision')) !== string(get(resume, 'contentRevision')))
                throw new JobsError('confirmed resume facts are unavailable or stale');
            const next = copy(job), now = this.now();
            set(next, 'resumeId', text(resumeId));
            set(next, 'revision', integer(expectedJob + 1n));
            set(next, 'updatedAt', text(now));
            const selection = doc({ resumeId, contentRevision: string(get(resume, 'contentRevision')),
                factRevision: null, jobRevision: null, confirmedAt: now });
            set(selection, 'factRevision', integer(expectedFacts));
            set(selection, 'jobRevision', integer(expectedJob + 1n));
            set(next, 'inputSelection', selection);
            validateJob(id, next);
            set(object(get(tx.jobs, 'jobs'), 'jobs'), id, next);
            set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', text(now));
            await tx.saveJobs(tx.jobs);
            const result = doc({ resumeId });
            set(result, 'factRevision', integer(expectedFacts));
            set(result, 'jobRevision', integer(expectedJob + 1n));
            return set(result, 'job', projectJob(next));
        });
    }
    select(id, expectedRevision, confirmed) {
        safeId(id);
        if (confirmed !== true)
            throw new JobsError('task selection requires owner confirmation');
        if (typeof expectedRevision !== 'bigint')
            throw new JobsError('task selection requires an exact revision');
        return this.repository.claimTransaction(async (tx) => {
            const job = activeJob(tx.jobs, id, 'task selection job is unavailable');
            if (int(get(job, 'revision')) !== expectedRevision)
                throw new JobsError('task selection revision conflict');
            requireJobUnclaimed(tx.coordinator, id);
            if (!['saved', 'needs_info', 'ready'].includes(string(get(job, 'status'))))
                throw new JobsError('task selection job is unavailable');
            await checkRecoveryDelivery(tx, id);
            if (get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true)
                throw new JobsError('task selection preflight failed');
            if (string(get(job, 'status')) === 'ready')
                return set(doc({ action: 'noop' }), 'job', projectJob(job));
            const updated = transitioned(job, 'ready', this.now());
            set(object(get(tx.jobs, 'jobs'), 'jobs'), id, updated);
            set(object(get(tx.jobs, 'metadata'), 'jobs.metadata'), 'updatedAt', get(updated, 'updatedAt'));
            await tx.saveJobs(tx.jobs);
            return set(doc({ action: 'ready' }), 'job', projectJob(updated));
        });
    }
    acquire(id, ownerLabel, expectedRevision, trackRunId) {
        safeId(id);
        owner(ownerLabel);
        return this.repository.claimTransaction(async (tx) => {
            const current = get(tx.coordinator, 'claim');
            if (current !== null)
                throw new JobsError(claimExpired(object(current, 'claim'), this.now()) ? 'expired claim requires explicit same-job recovery' : 'another live job claim already exists');
            let job = activeJob(tx.jobs, id);
            if (int(get(job, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            // Scheduled preparation owns a separate reservation and never sends.
            // An ordinary restart or acquisition must clear the delivery check.
            if (!trackRunId)
                await checkRecoveryDelivery(tx, id);
            const now = this.now();
            let letter = null;
            if (trackRunId) {
                const slot = await stageTrackPreparation(tx, job, trackRunId, now);
                letter = boundCoverLetter(tx.jobs, slot);
                if (string(get(job, 'status')) === 'saved') {
                    job = transitioned(job, 'ready', now);
                    // The job inputs are unchanged if preparation stops before acquiring a claim.
                    set(object(get(job, 'track'), 'job track assignment'), 'revision', get(job, 'revision'));
                    set(object(get(tx.jobs, 'jobs'), 'jobs'), id, job);
                }
                set(slot, 'jobRevision', get(job, 'revision'));
                set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', text(now));
                await tx.saveJobs(tx.jobs);
            }
            else if (isScheduledRun(tx.jobs))
                throw new JobsError('scheduled job requires its exact preparation run');
            if (string(get(job, 'status')) !== 'ready')
                throw new JobsError('only a ready job can be acquired');
            const preflight = await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs);
            if (get(preflight, 'ready') !== true)
                throw new JobsError('job is not ready');
            const { claim, token } = makeClaim(id, ownerLabel, now);
            const resume = copy(object(get(object(get(tx.resumes, 'resumes'), 'resumes'), string(get(preflight, 'resumeId'))), 'resume'));
            set(resume, 'path', string(get(resume, 'storageKind')) === 'managed' ? text(tx.files.path(resume)) : get(resume, 'path'));
            await tx.commit(operation('acquire', job, now, 'job-started', 'in_progress', claim));
            const result = doc({ token });
            set(result, 'job', transitioned(job, 'in_progress', now));
            set(result, 'resume', resume);
            if (letter !== null)
                set(result, 'coverLetter', letter);
            return set(result, 'claim', publicClaim(claim, this.now()));
        });
    }
    restart(id, ownerLabel, expectedRevision) {
        safeId(id);
        owner(ownerLabel);
        if (typeof expectedRevision !== 'bigint' || expectedRevision < 1n)
            throw new JobsError('job revision is invalid');
        return this.repository.claimTransaction(async (tx) => {
            const current = get(tx.coordinator, 'claim');
            if (current !== null)
                throw new JobsError(claimExpired(object(current, 'claim'), this.now()) ? 'expired claim requires explicit same-job recovery' : 'another live job claim already exists');
            const job = activeJob(tx.jobs, id);
            if (int(get(job, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            if (string(get(job, 'status')) !== 'awaiting_review')
                throw new JobsError('review restart requires an awaiting_review job');
            const session = tx.sessions.find(item => string(get(item, 'applicationId')) === id) ?? null;
            await checkRecoveryDelivery(tx, id);
            const event = validateReviewRestartEvidence(job, session, tx.history);
            const preflight = await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs);
            const rawResume = get(object(get(tx.resumes, 'resumes'), 'resumes'), string(get(preflight, 'resumeId')) ?? '');
            if (get(preflight, 'ready') !== true || rawResume === null || string(get(object(rawResume, 'resume'), 'storageKind')) !== 'managed')
                throw new JobsError('job is not ready with a current managed resume');
            const resume = copy(object(rawResume, 'resume'));
            set(resume, 'path', text(tx.files.path(resume)));
            const now = this.now(), { claim, token } = makeClaim(id, ownerLabel, now);
            // The prior review remains immutable evidence; new progress belongs to the new revision.
            await tx.commit(operation('review_restart', job, now, event, 'in_progress', claim));
            const result = doc({ token });
            set(result, 'job', transitioned(job, 'in_progress', now));
            set(result, 'resume', resume);
            return set(result, 'claim', publicClaim(claim, this.now()));
        });
    }
    heartbeat(id, token, expectedRevision) {
        return this.repository.claimTransaction(async (tx) => {
            const claim = requireClaim(tx.coordinator, tx.jobs, id, token, this.now());
            if (expectedRevision !== undefined && int(get(activeJob(tx.jobs, id), 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            const updated = heartbeatClaim(claim, this.now());
            await tx.saveCoordinator(set(doc({ schemaVersion: 1 }), 'claim', updated));
            return set(doc({}), 'claim', publicClaim(updated, this.now()));
        });
    }
    recover(id, ownerLabel) {
        safeId(id);
        owner(ownerLabel);
        return this.repository.claimTransaction(async (tx) => {
            const old = get(tx.coordinator, 'claim');
            if (old === null || string(get(object(old, 'claim'), 'jobId')) !== id)
                throw new JobsError('explicit recovery must name the expired claimed job');
            const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
            if (raw === null || string(get(object(raw, 'job'), 'status')) !== 'in_progress')
                throw new JobsError('expired claim job is not in progress');
            if (!claimExpired(object(old, 'claim'), this.now()))
                throw new JobsError('live claim cannot be recovered');
            const job = object(raw, 'job'), now = this.now(), { claim, token } = makeClaim(id, ownerLabel, now);
            await tx.commit(operation('recover', job, now, 'claim-recovered', 'in_progress', claim));
            const result = doc({ token });
            set(result, 'job', job);
            return set(result, 'claim', publicClaim(claim, this.now()));
        });
    }
    resetExpired(id, expectedRevision, resetApproved) {
        safeId(id);
        if (resetApproved !== true)
            throw new JobsError('expired attempt reset requires owner approval');
        return this.repository.claimTransaction(async (tx) => {
            const now = this.now(), claim = get(tx.coordinator, 'claim');
            if (claim === null || string(get(object(claim, 'claim'), 'jobId')) !== id)
                throw new JobsError('expired attempt reset must name the claimed job');
            if (!claimExpired(object(claim, 'claim'), now))
                throw new JobsError('live claim cannot be reset');
            const job = activeJob(tx.jobs, id);
            if (int(get(job, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            if (string(get(job, 'status')) !== 'in_progress')
                throw new JobsError('expired claim job is not in progress');
            // Reset only releases the expired lock. Ordinary selection and acquisition
            // independently check delivery so other jobs can still proceed.
            await tx.commit(operation('expire', job, now, 'job-blocked', 'needs_info', null));
            return set(doc({ claim: null }), 'job', projectJob(transitioned(job, 'needs_info', now)));
        });
    }
    progress(id, token, incoming) {
        return this.repository.claimTransaction(async (tx) => {
            requireClaim(tx.coordinator, tx.jobs, id, token, this.now());
            if (get(await preflightJobRecord(activeJob(tx.jobs, id), tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true)
                throw new JobsError('confirmed application inputs changed');
            const session = this.session(tx, activeJob(tx.jobs, id), incoming);
            if (string(get(session, 'status')) !== 'active')
                throw new JobsError('claim progress session must remain active');
            await tx.saveSession(session);
            return session;
        });
    }
    screeningSources(id, token, expectedRevision, expectedSourceRevision, approvedKeys) {
        return this.repository.claimTransaction(async (tx) => {
            requireClaim(tx.coordinator, tx.jobs, id, token, this.now());
            if (int(get(activeJob(tx.jobs, id), 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            return approvedScreeningSources(tx.profile, expectedSourceRevision, approvedKeys);
        });
    }
    handoff(id, token, status, incoming, expectedRevision, trackRunId, coverLetterPasteGranted = false) {
        if (!['needs_info', 'awaiting_review'].includes(status))
            throw new JobsError('claimed handoff status is unsupported');
        return this.repository.claimTransaction(async (tx) => {
            requireClaim(tx.coordinator, tx.jobs, id, token, this.now());
            const job = activeJob(tx.jobs, id);
            const slot = status === 'awaiting_review' && trackRunId
                ? scheduledOperation(tx.jobs, tx.profile, tx.resumes, job, trackRunId, this.now()) : null;
            const preflight = status === 'awaiting_review'
                ? await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs) : null;
            if (preflight && get(preflight, 'ready') !== true)
                throw new JobsError('confirmed application inputs changed');
            if (int(get(job, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            const review = copy(incoming);
            const skips = preflight && has(review, 'optionalFieldSkips')
                ? object(get(review, 'optionalFieldSkips'), 'optional field decisions') : doc({});
            if (preflight)
                review.delete(text('optionalFieldSkips'));
            const now = this.now(), session = this.session(tx, job, review, now);
            validateClaimHandoff(session, incoming, status, get(job, 'revision'));
            if (preflight) {
                const packet = object(get(incoming, 'readinessInput'), 'readiness input');
                const latest = latestFacts(tx, string(get(preflight, 'resumeId')));
                checkOptionalFields(object(get(session, 'readiness'), 'readiness'), packet, latest ? object(get(latest, 'facts'), 'confirmed facts') : null, skips);
                if (has(packet, 'screeningSources')) {
                    const context = object(get(packet, 'screeningSources'), 'screening sources attestation');
                    requireScreeningSourcesRevision(tx.profile, context);
                }
            }
            const op = operation('handoff', job, now, status === 'needs_info' ? 'job-blocked' : 'reviewed', status, null);
            if (slot !== null) {
                const letter = reviewedCoverLetter(tx.jobs, slot, incoming, coverLetterPasteGranted);
                if (letter !== null)
                    set(op, 'coverLetter', letter);
            }
            if (status === 'awaiting_review') {
                const reviewedInputs = reviewedInputsFingerprint(tx.jobs, tx.resumes);
                if (reviewedInputs !== null)
                    set(session, 'reviewedInputsFingerprint', text(reviewedInputs));
                const authority = consumeAutofillAuthority(tx.authority, id, now);
                if (authority !== null)
                    set(op, 'applicationAuthority', authority);
            }
            set(op, 'session', session);
            await tx.commit(op);
            const result = doc({ claim: null });
            set(result, 'job', transitioned(job, status, now));
            return set(result, 'session', session);
        });
    }
    session(tx, job, incoming, now = this.now()) {
        const id = string(get(job, 'id'));
        const existing = tx.sessions.find(session => string(get(session, 'applicationId')) === id);
        const authority = pendingChallenge(existing) ? effectiveAuthority(tx, now) : null;
        const retainChallenge = authority !== null && string(get(authority, 'mode')) !== 'guided'
            && get(authority, 'jobIds').some(item => string(item) === id);
        return buildClaimSession(id, incoming, { now, attemptRevision: get(job, 'revision'), ats: get(job, 'ats'),
            reselectedChallenge: retainChallenge && existing ? reselectedChallenge(tx, job, existing) : undefined,
            existing: existing ?? null, answers: tx.answers, retainChallenge });
    }
}
