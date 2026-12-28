import { challengeDenial, pendingChallenge, postingFingerprint, recordChallenge } from './challenge-recovery.js';
import { randomUUID } from 'node:crypto';
import { activeApplicationRun, currentRunJobIds } from '../contracts/workspace/application-runs.js';
import { activeApplicationAuthority, applicationAuthorityInterrupt, applicationAuthorityModes, applicationAuthorityOperations, applicationAuthorityProjection, applicationOrigin, replaceAuthority, validateApplicationAuthority, validateApplicationAuthorityDocument, validateBoundSensitiveAnswer } from '../contracts/workspace/application-authority.js';
import { matchesCampaignUse, matchesGuidedUse } from '../contracts/workspace/guided-answer-use.js';
import { answerRevision, sensitiveAnswer } from '../contracts/workspace/answers.js';
import { claimTime } from '../contracts/workspace/claim-time.js';
import { requireClaim } from '../contracts/workspace/claims.js';
import { coverLetterPasteOperation } from '../contracts/workspace/cover-letters.js';
import { safeId } from '../contracts/workspace/jobs.js';
import { fromJSON, get, has, int, integer, keys, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { preflightJobRecord } from './job-preflight.js';
import { boundCoverLetter, isScheduledRun, sameScheduledDestination, scheduledOperation } from './track-preparation.js';
import { matchesNormalHandoffPosting } from './normal-handoff-fixture.js';
import { normalTrackPolicy, requireNormalTrack } from './normal-handoff-track-policy.js';
const doc = (value) => object(fromJSON(value), 'application authority value');
const positive = (value, label, zero = false) => {
    const result = int(value);
    if (result === null || result < (zero ? 0n : 1n))
        throw new JobsError(`${label} must be ${zero ? 'a non-negative' : 'a positive'} integer`);
    return result;
};
function strings(value, label) {
    if (!Array.isArray(value))
        throw new JobsError(`${label} must be a list`);
    const result = value.map(item => string(item));
    if (result.some(item => !item) || new Set(result).size !== result.length)
        throw new JobsError(`${label} is invalid`);
    return result;
}
function exact(record, fields, label) {
    if (record.size !== fields.length || keys(record).some(key => !fields.includes(key)))
        throw new JobsError(`${label} contains unsupported fields`);
}
function currentAnswer(answers, ref, allowSensitive = false) {
    const raw = get(object(get(answers, 'answers'), 'answers'), ref);
    if (raw === null)
        return null;
    const answer = object(raw, 'answer');
    return get(answer, 'deletedAt') === null && string(has(answer, 'reviewStatus') ? get(answer, 'reviewStatus') : text('accepted')) === 'accepted'
        && (string(get(answer, 'state')) === 'confirmed' || allowSensitive && string(get(answer, 'state')) === 'sensitive') && get(answer, 'value') !== null ? answer : null;
}
function sameCampaignDestination(job, destination) {
    const posting = string(get(job, 'url'));
    const visible = string(destination);
    if (!posting || !visible)
        return false;
    if (visible === posting || sameScheduledDestination(job, destination))
        return true;
    // The application link scrolls to the embedded form on this exact posting.
    if (/^https:\/\/careers\.hubspot\.com\/en\/jobs\/[0-9]+\/[a-z0-9][a-z0-9-]*\/$/u.test(posting))
        return visible === posting + '#grnhse_app';
    return /^https:\/\/careers\.kula\.ai\/[a-z0-9][a-z0-9-]*\/[0-9]+-[a-z0-9][a-z0-9-]*$/u.test(posting)
        && visible === posting + '/apply/';
}
function profileRevision(profile) {
    const metadata = object(get(profile, 'metadata'), 'profile metadata');
    return has(metadata, 'revision') ? positive(get(metadata, 'revision'), 'profile revision') : 1n;
}
function authorityContextIsCurrent(record, jobs, profile) {
    const run = activeApplicationRun(jobs);
    return run !== null && string(get(run, 'runId')) === string(get(record, 'runId'))
        && int(get(run, 'revision')) === int(get(record, 'runRevision'))
        && has(record, 'profileRevision') && int(get(record, 'profileRevision')) === profileRevision(profile);
}
export function effectiveAuthority(tx, now) {
    const projection = applicationAuthorityProjection(tx.authority, now);
    const record = activeApplicationAuthority(tx.authority);
    if (record && string(get(projection, 'mode')) !== 'guided' && !authorityContextIsCurrent(record, tx.jobs, tx.profile)) {
        set(projection, 'mode', text('guided'));
        set(projection, 'status', text('stale'));
    }
    return projection;
}
export class ApplicationAuthorityService {
    repository;
    now;
    normal;
    constructor(repository, now = () => new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z'), normal) {
        this.repository = repository;
        this.now = now;
        this.normal = normal;
    }
    status() {
        return this.repository.applicationAuthorityTransaction(async (tx) => effectiveAuthority(tx, this.now()));
    }
    progress() {
        return this.repository.applicationAuthorityTransaction(async (tx) => {
            const projection = applicationAuthorityProjection(tx.authority, this.now()), record = activeApplicationAuthority(tx.authority);
            const result = doc({ mode: string(get(projection, 'mode')), status: string(get(projection, 'status')),
                revision: null, nextJob: null, counts: { ready: 0, inProgress: 0, needsAttention: 0, awaitingReview: 0, unavailable: 0 }, jobs: [] });
            set(result, 'revision', get(projection, 'revision'));
            if (record === null || string(get(projection, 'mode')) === 'guided')
                return result;
            if (!authorityContextIsCurrent(record, tx.jobs, tx.profile)) {
                set(result, 'mode', text('guided'));
                set(result, 'status', text('stale'));
                return result;
            }
            const records = object(get(tx.jobs, 'jobs'), 'jobs'), jobs = [];
            const counts = object(get(result, 'counts'), 'campaign counts');
            const fields = new Map([['ready', 'ready'], ['in_progress', 'inProgress'], ['needs_info', 'needsAttention'], ['awaiting_review', 'awaitingReview']]);
            let next = null;
            for (const binding of get(record, 'jobBindings')) {
                const id = string(get(object(binding, 'job binding'), 'jobId')), raw = get(records, id);
                const status = raw === null ? 'unavailable' : string(get(object(raw, 'job'), 'status'));
                const key = fields.get(status) ?? 'unavailable';
                set(counts, key, integer(int(get(counts, key)) + 1n));
                const item = doc({ jobId: id, status, revision: null });
                if (raw !== null)
                    set(item, 'revision', get(object(raw, 'job'), 'revision'));
                jobs.push(item);
                if (next === null && status === 'ready')
                    next = item;
            }
            set(result, 'jobs', jobs);
            if (next !== null && string(get(projection, 'status')) === 'active')
                set(result, 'nextJob', next);
            return result;
        });
    }
    set(value, expectedRevision) {
        const input = object(value, 'application authority request');
        exact(input, ['mode', 'runId', 'jobIds', 'sensitiveAnswerRefs', 'durationMinutes'], 'application authority request');
        const mode = string(get(input, 'mode'));
        if (!applicationAuthorityModes.has(mode ?? ''))
            throw new JobsError('application authority mode is invalid');
        const runId = safeId(string(get(input, 'runId'))), ids = strings(get(input, 'jobIds'), 'application authority jobs').map(safeId);
        const sensitiveRefs = strings(get(input, 'sensitiveAnswerRefs'), 'sensitive answer references');
        const duration = positive(get(input, 'durationMinutes'), 'application authority duration');
        if (!ids.length || ids.length > 50 || mode === 'autofill_to_review' && ids.length !== 1 || duration > 1440n) {
            throw new JobsError('application authority scope is invalid');
        }
        return this.repository.applicationAuthorityTransaction(async (tx) => {
            const authority = validateApplicationAuthorityDocument(tx.authority);
            const metadata = object(get(authority, 'metadata'), 'application authority metadata');
            if (int(get(metadata, 'revision')) !== expectedRevision)
                throw new JobsError('application authority revision conflict');
            const run = activeApplicationRun(tx.jobs);
            if (run === null || string(get(run, 'runId')) !== runId)
                throw new JobsError('application authority requires the active application run');
            const runRevision = int(get(run, 'revision')), queueIds = currentRunJobIds(run), queue = new Set(queueIds);
            if (ids.some(id => !queue.has(id)))
                throw new JobsError('application authority jobs must belong to the active application run');
            const requested = new Set(ids), orderedIds = queueIds.filter(id => requested.has(id));
            const selection = object(get(run, 'selection'), 'application run selection');
            const resumeId = string(get(selection, 'resumeId')), resumeValue = get(object(get(tx.resumes, 'resumes'), 'resumes'), resumeId);
            if (resumeValue === null)
                throw new JobsError('application authority requires a current managed resume');
            const resume = object(resumeValue, 'resume'), bindings = [];
            if (string(get(resume, 'storageKind')) !== 'managed' || get(resume, 'deletedAt') !== null) {
                throw new JobsError('application authority requires a current managed resume');
            }
            const jobs = object(get(tx.jobs, 'jobs'), 'jobs');
            for (const id of orderedIds) {
                const raw = get(jobs, id);
                if (raw === null)
                    throw new JobsError('application authority job is unavailable');
                const job = object(raw, 'job');
                if (!['ready', 'in_progress'].includes(string(get(job, 'status')))
                    || get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true) {
                    throw new JobsError('application authority requires selected Ready or In Progress jobs');
                }
                const binding = doc({ jobId: id, destinationOrigin: applicationOrigin(get(job, 'normalizedUrl')), resumeId,
                    resumeRevision: null, contentRevision: string(get(selection, 'contentRevision')), factRevision: null });
                set(binding, 'postingFingerprint', text(postingFingerprint(job)));
                set(binding, 'resumeRevision', get(resume, 'revision'));
                set(binding, 'factRevision', get(selection, 'factRevision'));
                bindings.push(binding);
            }
            const sensitive = [];
            for (const ref of sensitiveRefs) {
                const answer = currentAnswer(tx.answers, ref, true);
                if (answer === null || !sensitiveAnswer(answer))
                    throw new JobsError('sensitive answer authority requires an accepted saved sensitive answer');
                const binding = doc({ answerRef: ref, answerRevision: null });
                set(binding, 'answerRevision', integer(answerRevision(answer)));
                sensitive.push(binding);
            }
            const now = this.now(), expires = new Date(Date.parse(now) + Number(duration) * 60_000).toISOString().replace(/\.\d{3}Z$/u, 'Z');
            const record = doc({ authorizationId: `application-authority-${randomUUID()}`, mode, status: 'active', revision: 1,
                issuedAt: now, expiresAt: expires, terminalAt: null, runId, runRevision: null, profileRevision: null, jobBindings: [],
                sensitiveAnswerBindings: [] });
            set(record, 'runRevision', integer(runRevision));
            set(record, 'profileRevision', integer(profileRevision(tx.profile)));
            set(record, 'jobBindings', bindings);
            set(record, 'sensitiveAnswerBindings', sensitive);
            validateApplicationAuthority(record);
            const next = replaceAuthority(authority, record, now), revision = expectedRevision + 1n;
            set(metadata, 'revision', integer(revision));
            set(metadata, 'updatedAt', text(now));
            await tx.saveAuthority(next);
            return applicationAuthorityProjection(next, now);
        });
    }
    revoke(expectedRevision) {
        return this.repository.applicationAuthorityTransaction(async (tx) => {
            const authority = validateApplicationAuthorityDocument(tx.authority), metadata = object(get(authority, 'metadata'), 'authority metadata');
            if (int(get(metadata, 'revision')) !== expectedRevision)
                throw new JobsError('application authority revision conflict');
            const record = activeApplicationAuthority(authority);
            if (record === null)
                throw new JobsError('application authority is already Guided');
            const now = this.now();
            set(record, 'status', text('revoked'));
            set(record, 'terminalAt', text(now));
            set(record, 'revision', integer(int(get(record, 'revision')) + 1n));
            set(authority, 'activeAuthorityId', null);
            set(metadata, 'revision', integer(expectedRevision + 1n));
            set(metadata, 'updatedAt', text(now));
            await tx.saveAuthority(authority);
            return applicationAuthorityProjection(authority, now);
        });
    }
    control(action, expectedRevision) {
        return this.repository.applicationAuthorityTransaction(async (tx) => {
            const authority = validateApplicationAuthorityDocument(tx.authority), metadata = object(get(authority, 'metadata'), 'authority metadata');
            if (int(get(metadata, 'revision')) !== expectedRevision)
                throw new JobsError('application authority revision conflict');
            const record = activeApplicationAuthority(authority);
            if (record === null || string(get(record, 'mode')) !== 'campaign_to_review')
                throw new JobsError('campaign authority is not active');
            const current = string(get(record, 'status')), now = this.now();
            if (action === 'pause' && current !== 'active' || action === 'resume' && current !== 'paused'
                || action === 'stop' && !['active', 'paused'].includes(current))
                throw new JobsError(`campaign cannot ${action} from its current state`);
            set(record, 'status', text(action === 'pause' ? 'paused' : action === 'resume' ? 'active' : 'stopped'));
            set(record, 'revision', integer(int(get(record, 'revision')) + 1n));
            if (action === 'stop') {
                set(record, 'terminalAt', text(now));
                set(authority, 'activeAuthorityId', null);
            }
            set(metadata, 'revision', integer(expectedRevision + 1n));
            set(metadata, 'updatedAt', text(now));
            await tx.saveAuthority(authority);
            return applicationAuthorityProjection(authority, now);
        });
    }
    // Only the attempt broker binds this one-field decision to its private live claim.
    guidedAnswer(input, attemptRevision, trackRunId) {
        const deny = (reasonCode) => doc({ authorized: false, mode: 'guided', reasonCode, interrupt: true });
        const interrupt = applicationAuthorityInterrupt(get(input, 'interrupts'));
        if (interrupt)
            return Promise.resolve(deny(interrupt));
        const operations = strings(get(input, 'operations'), 'guided operations');
        const refs = strings(get(input, 'sensitiveAnswerRefs'), 'sensitive answer references');
        if (trackRunId !== undefined || this.normal || operations.length !== 1 || operations[0] !== 'fill_confirmed_answer'
            || strings(get(input, 'answerRefs'), 'ordinary answers').length || refs.length !== 1) {
            return Promise.resolve(deny('sensitive_current_use_not_approved'));
        }
        const id = safeId(string(get(input, 'jobId')));
        return this.repository.applicationAuthorityTransaction(async (tx) => {
            const now = this.now();
            try {
                requireClaim(tx.coordinator, tx.jobs, id, get(input, 'claimToken'), now);
            }
            catch {
                return deny('claim_missing_or_expired');
            }
            const job = object(get(object(get(tx.jobs, 'jobs'), 'jobs'), id), 'job');
            const destination = string(get(input, 'destinationUrl'));
            if (!destination?.startsWith('https://') || destination !== string(get(job, 'url'))) {
                return deny('unexpected_destination');
            }
            const authority = applicationAuthorityProjection(tx.authority, now);
            if (int(get(job, 'revision')) !== attemptRevision || string(get(authority, 'mode')) !== 'guided' || string(get(authority, 'status')) !== 'active'
                || isScheduledRun(tx.jobs) || get(job, 'trackPreparation') !== null
                || get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true) {
                return deny('canonical_data_changed');
            }
            const answer = currentAnswer(tx.answers, refs[0], true);
            if (!answer || !matchesGuidedUse(answer, object(get(input, 'guidedUse'), 'guided use'), job)) {
                return deny('sensitive_current_use_not_approved');
            }
            return doc({ authorized: true, mode: 'guided', reasonCode: 'guided_answer_authorized', interrupt: false, operations });
        });
    }
    evaluate(value, trackRunId) {
        const input = object(value, 'application authority evaluation');
        exact(input, ['jobId', 'claimToken', 'destinationUrl', 'operations', 'answerRefs', 'sensitiveAnswerRefs', 'interrupts',
            ...(has(input, 'challenge') ? ['challenge'] : []), ...(has(input, 'campaignUse') ? ['campaignUse'] : [])], 'application authority evaluation');
        const flags = object(get(input, 'interrupts'), 'application authority interrupts');
        const interrupt = applicationAuthorityInterrupt(flags);
        const requested = get(input, 'operations');
        const challenge = Array.isArray(requested) && requested.length === 1 && string(requested[0]) === 'solve_captcha';
        const isolated = challenge && interrupt === 'captcha' && keys(flags).every(key => key === 'captcha' || get(flags, key) === false);
        if (interrupt !== null && !isolated)
            return Promise.resolve(doc({ authorized: false, mode: 'guided', reasonCode: interrupt, interrupt: true }));
        const id = safeId(string(get(input, 'jobId'))), token = get(input, 'claimToken');
        const operations = strings(get(input, 'operations'), 'application authority operations');
        if (!isolated && operations.some(operation => !applicationAuthorityOperations.has(operation)
            && !(trackRunId && operation === coverLetterPasteOperation)))
            throw new JobsError('application authority operations are invalid');
        const answerRefs = strings(get(input, 'answerRefs'), 'application answer references');
        const sensitiveRefs = strings(get(input, 'sensitiveAnswerRefs'), 'sensitive answer references');
        return this.repository.claimTransaction(async (tx) => {
            const session = tx.sessions.find(item => string(get(item, 'applicationId')) === id);
            const observed = has(input, 'campaignUse');
            const mismatch = () => doc({ authorized: false, mode: 'guided', reasonCode: 'campaign_answer_mismatch', interrupt: true });
            if (observed && (trackRunId || this.normal || has(input, 'challenge')))
                return mismatch();
            const checkChallenge = isolated || has(input, 'challenge') || pendingChallenge(session);
            if (checkChallenge && (trackRunId !== undefined || this.normal
                || ((isolated || !operations.length) && (answerRefs.length || sensitiveRefs.length))
                || (isolated && string(get(applicationAuthorityProjection(tx.authority, this.now()), 'mode')) !== 'autofill_to_review'))) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'captcha', interrupt: true });
            }
            if (trackRunId) {
                const now = this.now();
                const deny = (reasonCode) => doc({ authorized: false, mode: 'guided', reasonCode, interrupt: true });
                try {
                    requireClaim(tx.coordinator, tx.jobs, id, token, now);
                }
                catch {
                    return deny('claim_missing_or_expired');
                }
                const job = object(get(object(get(tx.jobs, 'jobs'), 'jobs'), id), 'job');
                if (!sameScheduledDestination(job, get(input, 'destinationUrl')))
                    return deny('unexpected_destination');
                let slot;
                try {
                    slot = scheduledOperation(tx.jobs, tx.profile, tx.resumes, job, trackRunId, now);
                }
                catch {
                    return deny('canonical_data_changed');
                }
                if (operations.includes(coverLetterPasteOperation) && boundCoverLetter(tx.jobs, slot) === null)
                    return deny('cover_letter_unavailable');
                if (get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true)
                    return deny('canonical_data_changed');
                if (sensitiveRefs.length)
                    return deny('sensitive_current_use_not_approved');
                for (const ref of answerRefs) {
                    const answer = currentAnswer(tx.answers, ref);
                    if (answer === null || sensitiveAnswer(answer))
                        return deny('answer_not_confirmed_non_sensitive');
                }
                return set(doc({ authorized: true, mode: 'autofill_to_review', reasonCode: 'authorized_to_review_boundary',
                    interrupt: false, authorizationId: trackRunId, revision: null, operations }), 'revision', get(slot, 'settingsRevision'));
            }
            if (this.normal) {
                const decision = await this.evaluateNormalTrack(tx, id, token, get(input, 'destinationUrl'), operations, answerRefs, sensitiveRefs);
                if (decision)
                    return decision;
            }
            const authority = validateApplicationAuthorityDocument(tx.authority), record = activeApplicationAuthority(authority), now = this.now();
            if (record === null)
                return doc({ authorized: false, mode: 'guided', reasonCode: 'granular_confirmation_required', interrupt: true });
            if (string(get(record, 'status')) !== 'active')
                return doc({ authorized: false, mode: 'guided', reasonCode: 'authority_not_active', interrupt: true });
            if (claimTime(now) >= claimTime(string(get(record, 'expiresAt'))))
                return doc({ authorized: false, mode: 'guided', reasonCode: 'authority_expired', interrupt: true });
            const run = activeApplicationRun(tx.jobs);
            if (run === null || string(get(run, 'runId')) !== string(get(record, 'runId'))
                || int(get(run, 'revision')) !== int(get(record, 'runRevision'))) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'application_run_changed', interrupt: true });
            }
            if (!has(record, 'profileRevision') || int(get(record, 'profileRevision')) !== profileRevision(tx.profile)) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'canonical_data_changed', interrupt: true });
            }
            const binding = get(record, 'jobBindings').map(item => object(item, 'job binding'))
                .find(item => string(get(item, 'jobId')) === id);
            if (!binding)
                return doc({ authorized: false, mode: 'guided', reasonCode: 'job_out_of_scope', interrupt: true });
            if (applicationOrigin(get(input, 'destinationUrl')) !== string(get(binding, 'destinationOrigin'))) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'unexpected_destination', interrupt: true });
            }
            try {
                requireClaim(tx.coordinator, tx.jobs, id, token, now);
            }
            catch {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'claim_missing_or_expired', interrupt: true });
            }
            const job = object(get(object(get(tx.jobs, 'jobs'), 'jobs'), id), 'job');
            const campaign = string(get(record, 'mode')) === 'campaign_to_review';
            const destination = get(input, 'destinationUrl');
            if (campaign && (postingFingerprint(job) !== string(get(binding, 'postingFingerprint'))
                || !sameCampaignDestination(job, destination))) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'unexpected_destination', interrupt: true });
            }
            if (observed && !campaign)
                return mismatch();
            if (checkChallenge) {
                const reasonCode = challengeDenial(tx, input, job, run, binding, session, isolated);
                if (reasonCode)
                    return doc({ authorized: false, mode: 'guided', reasonCode, interrupt: true });
            }
            const ready = await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs);
            const resume = object(get(object(get(tx.resumes, 'resumes'), 'resumes'), string(get(binding, 'resumeId'))), 'resume');
            if (get(ready, 'ready') !== true || int(get(resume, 'revision')) !== int(get(binding, 'resumeRevision'))
                || string(get(resume, 'contentRevision')) !== string(get(binding, 'contentRevision'))) {
                return doc({ authorized: false, mode: 'guided', reasonCode: 'canonical_data_changed', interrupt: true });
            }
            for (const ref of answerRefs) {
                const answer = currentAnswer(tx.answers, ref);
                if (answer === null || sensitiveAnswer(answer))
                    return doc({ authorized: false, mode: 'guided', reasonCode: 'answer_not_confirmed_non_sensitive', interrupt: true });
            }
            const bound = new Map(get(record, 'sensitiveAnswerBindings').map(item => {
                const binding = object(item, 'sensitive answer binding');
                return [string(get(binding, 'answerRef')), binding];
            }));
            for (const ref of sensitiveRefs) {
                const answer = currentAnswer(tx.answers, ref, true), binding = bound.get(ref);
                if (answer === null || !sensitiveAnswer(answer) || !binding || !validateBoundSensitiveAnswer(answer, binding)) {
                    return doc({ authorized: false, mode: 'guided', reasonCode: 'sensitive_current_use_not_approved', interrupt: true });
                }
            }
            if (campaign && (observed || answerRefs.length || sensitiveRefs.length || operations.includes('fill_confirmed_answer'))) {
                const refs = [...answerRefs, ...sensitiveRefs];
                if (!observed || refs.length !== 1 || !operations.includes('fill_confirmed_answer'))
                    return mismatch();
                const answer = currentAnswer(tx.answers, refs[0], true);
                if (!answer || !matchesCampaignUse(answer, object(get(input, 'campaignUse'), 'campaign question'), job))
                    return mismatch();
            }
            if (checkChallenge)
                await recordChallenge(tx, job, session, isolated, now);
            const result = doc({ authorized: true, mode: string(get(record, 'mode')), reasonCode: 'authorized_to_review_boundary',
                interrupt: false, authorizationId: string(get(record, 'authorizationId')), revision: null, operations: operations });
            set(result, 'revision', get(object(get(authority, 'metadata'), 'authority metadata'), 'revision'));
            return result;
        });
    }
    async evaluateNormalTrack(tx, id, token, destination, operations, answerRefs, sensitiveRefs) {
        const normal = this.normal;
        const posting = normal.fixture.origin + '/jobs/' + id;
        const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
        if (raw === null)
            return null;
        const job = object(raw, 'job');
        if (!matchesNormalHandoffPosting(normal.fixture, id, string(get(job, 'url')), string(get(job, 'ats'))))
            return null;
        const policy = await normalTrackPolicy(normal.ledger);
        try {
            requireNormalTrack(policy, tx.jobs, job);
        }
        catch {
            return null;
        }
        const deny = (reasonCode) => doc({ authorized: false, mode: 'guided', reasonCode, interrupt: true });
        if (string(destination) !== posting)
            return deny('unexpected_destination');
        try {
            requireClaim(tx.coordinator, tx.jobs, id, token, this.now());
        }
        catch {
            return deny('claim_missing_or_expired');
        }
        const run = activeApplicationRun(tx.jobs);
        if (run === null || !currentRunJobIds(run).includes(id)
            || get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') !== true)
            return deny('canonical_data_changed');
        if (sensitiveRefs.length)
            return deny('sensitive_current_use_not_approved');
        for (const ref of answerRefs) {
            const answer = currentAnswer(tx.answers, ref);
            if (answer === null || sensitiveAnswer(answer))
                return deny('answer_not_confirmed_non_sensitive');
        }
        return doc({ authorized: true, mode: 'autofill_to_review', reasonCode: 'authorized_to_review_boundary',
            interrupt: false, operations });
    }
}
