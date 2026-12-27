import { OptionalFieldReviewError } from '../workspace-core/claims.js';
import { get, has, int, keys, object, set, string, text } from '../contracts/workspace/values.js';
import { attemptDocument, attemptHeartbeatMilliseconds, attemptSuccess } from './attempt-protocol.js';
import { coverLetterPasteOperation } from '../contracts/workspace/cover-letters.js';
import { screeningSourceKeys } from '../contracts/workspace/screening-sources.js';
const defaultTimers = {
    every: (callback, milliseconds) => setInterval(() => { void callback(); }, milliseconds),
    cancel: handle => clearInterval(handle),
};
function exact(request, expected) {
    if (keys(request).sort().join('\n') !== expected.sort().join('\n'))
        throw new Error('invalid request');
}
function projection(value, fields) {
    const input = object(value, 'projection'), output = attemptDocument({});
    for (const key of fields)
        if (has(input, key))
            set(output, key, get(input, key));
    return output;
}
export class AttemptAuthority {
    application;
    normalReview;
    #service;
    #options;
    #timers;
    #timer;
    #token = null;
    #jobId = null;
    #revision = null;
    #trackRunId;
    #coverLetterPasteGranted = false;
    #retainedReview = false;
    #closed = false;
    #pending = Promise.resolve();
    constructor(service, options = {}, application, normalReview) {
        this.application = application;
        this.normalReview = normalReview;
        this.#service = service;
        this.#options = options;
        this.#timers = options.timers ?? defaultTimers;
    }
    /** Serialize timer and client mutations without exposing the private capability. */
    #serial(operation) {
        const result = this.#pending.then(operation);
        this.#pending = result.then(() => { }, () => { });
        return result;
    }
    acquire(request) {
        return this.#serial(async () => {
            if (this.#closed || this.#jobId !== null)
                throw new Error('attempt already acquired');
            const command = string(get(request, 'command'));
            const scheduled = command === 'start' && has(request, 'trackRunId');
            exact(request, ['command', 'id', 'owner', 'expectedRevision', ...(command === 'restart-review' ? ['ownerConfirmedNotSubmitted'] : []),
                ...(scheduled ? ['trackRunId'] : [])]);
            const id = string(get(request, 'id')), revision = int(get(request, 'expectedRevision'));
            if (!id || revision === null || !['start', 'restart-review'].includes(command ?? ''))
                throw new Error('invalid request');
            const trackRunId = scheduled ? string(get(request, 'trackRunId')) : null;
            if (scheduled && !/^track-run-[0-9a-f-]{36}$/u.test(trackRunId ?? ''))
                throw new Error('invalid request');
            const acquired = object(command === 'start'
                ? await this.#service.acquire(id, get(request, 'owner'), revision, trackRunId ?? undefined)
                : await this.#service.restart(id, get(request, 'owner'), revision), 'acquisition');
            this.#trackRunId = trackRunId ?? undefined;
            this.#jobId = id;
            this.#token = get(acquired, 'token');
            this.#revision = int(get(object(get(acquired, 'job'), 'job'), 'revision'));
            const attempt = attemptDocument({});
            set(attempt, 'job', projection(get(acquired, 'job'), ['id', 'revision', 'url']));
            set(attempt, 'resume', projection(get(acquired, 'resume'), ['id', 'revision', 'contentRevision', 'digest', 'path']));
            if (has(acquired, 'coverLetter'))
                set(attempt, 'coverLetter', get(acquired, 'coverLetter'));
            if (this.normalReview && !scheduled)
                this.#retainedReview = await this.normalReview.begin(id, this.#revision, string(get(object(get(attempt, 'job'), 'job'), 'url')));
            this.#timer = this.#timers.every(async () => {
                try {
                    await this.#serial(() => this.#heartbeat());
                }
                catch {
                    await this.close();
                    this.#options.onHeartbeatFailure?.();
                }
            }, this.#options.heartbeatMilliseconds ?? attemptHeartbeatMilliseconds);
            return set(attemptSuccess('acquired'), 'attempt', attempt);
        });
    }
    #active() {
        if (this.#closed || this.#token === null || this.#jobId === null)
            throw new Error('attempt is not active');
    }
    async #heartbeat() {
        this.#active();
        await this.#service.heartbeat(this.#jobId, this.#token, this.#revision);
    }
    dispatch(request) {
        return this.#serial(async () => {
            this.#active();
            const command = string(get(request, 'command'));
            if (command === 'heartbeat') {
                exact(request, ['command']);
                await this.#heartbeat();
                return { response: attemptSuccess('heartbeat'), complete: false };
            }
            if (command === 'progress') {
                exact(request, ['command', 'session']);
                await this.#service.progress(this.#jobId, this.#token, object(get(request, 'session'), 'session'));
                return { response: attemptSuccess('progress_saved'), complete: false };
            }
            if (command === 'screening-sources') {
                exact(request, ['command', 'id', 'expectedRevision', 'expectedSourceRevision', 'sources']);
                const sourceRevision = int(get(request, 'expectedSourceRevision'));
                if (string(get(request, 'id')) !== this.#jobId || int(get(request, 'expectedRevision')) !== this.#revision
                    || sourceRevision === null || sourceRevision < 1n) {
                    throw new Error('invalid request');
                }
                const sources = screeningSourceKeys(get(request, 'sources'));
                const context = await this.#service.screeningSources(this.#jobId, this.#token, this.#revision, sourceRevision, sources);
                return { response: set(attemptSuccess('screening_sources_loaded'), 'screeningSources', context), complete: false };
            }
            if (command === 'authority-evaluate') {
                exact(request, ['command', 'evaluation']);
                if (!this.application)
                    throw new Error('application authority is unavailable');
                const incoming = object(get(request, 'evaluation'), 'evaluation'), evaluation = attemptDocument({});
                for (const field of ['destinationUrl', 'operations', 'answerRefs', 'sensitiveAnswerRefs', 'interrupts']) {
                    if (!has(incoming, field))
                        throw new Error('invalid request');
                    set(evaluation, field, get(incoming, field));
                }
                const guided = has(incoming, 'guidedUse');
                const challenge = has(incoming, 'challenge');
                const campaign = has(incoming, 'campaignUse');
                if ([guided, challenge, campaign].filter(Boolean).length > 1 || incoming.size !== (guided || challenge || campaign ? 6 : 5)) {
                    throw new Error('invalid request');
                }
                if (campaign)
                    set(evaluation, 'campaignUse', get(incoming, 'campaignUse'));
                if (guided)
                    set(evaluation, 'guidedUse', get(incoming, 'guidedUse'));
                if (challenge)
                    set(evaluation, 'challenge', get(incoming, 'challenge'));
                set(evaluation, 'jobId', text(this.#jobId));
                set(evaluation, 'claimToken', this.#token);
                const response = attemptSuccess('authority_evaluated');
                const decision = guided
                    ? await this.application.guidedAnswer(evaluation, this.#revision, this.#trackRunId)
                    : await this.application.evaluate(evaluation, this.#trackRunId);
                const operations = get(decision, 'operations');
                if (get(decision, 'authorized') === true && Array.isArray(operations)
                    && operations.some(operation => string(operation) === coverLetterPasteOperation))
                    this.#coverLetterPasteGranted = true;
                set(response, 'decision', decision);
                return { response, complete: false };
            }
            if (command === 'handoff') {
                exact(request, ['command', 'status', 'session']);
                const status = string(get(request, 'status'));
                if (!['needs_info', 'awaiting_review'].includes(status ?? ''))
                    throw new Error('invalid request');
                const session = object(get(request, 'session'), 'session');
                const captureReview = this.#retainedReview && status === 'awaiting_review';
                const needsReviewAck = captureReview && this.normalReview?.browser === 'retained';
                const acknowledgment = string(get(session, 'fixtureReviewAck'));
                if (has(session, 'fixtureReviewAck')) {
                    if (!needsReviewAck || !acknowledgment || !/^review-[0-9a-f-]{36}$/.test(acknowledgment))
                        throw new Error('invalid fixture review acknowledgment');
                    session.delete(text('fixtureReviewAck'));
                }
                let handoff;
                try {
                    handoff = await this.#service.handoff(this.#jobId, this.#token, status, session, this.#revision, this.#trackRunId, this.#coverLetterPasteGranted);
                }
                catch (error) {
                    if (error instanceof OptionalFieldReviewError) {
                        const response = attemptDocument({ ok: false, error: { code: 'optional_field_review_required', controlIds: error.controlIds } });
                        return { response, complete: false };
                    }
                    if (error instanceof Error && error.message === 'job revision conflict') {
                        await this.close();
                        this.#options.onHeartbeatFailure?.();
                    }
                    throw error;
                }
                const review = captureReview && (!needsReviewAck || acknowledgment)
                    ? await this.normalReview.capture(this.#jobId, this.#revision, acknowledgment ?? undefined) : null;
                const retained = review ? await this.normalReview.retain(review).catch(() => false) : false;
                await this.close();
                const response = set(attemptSuccess('handed_off'), 'status', text(status));
                if (status === 'awaiting_review') {
                    const saved = object(get(object(handoff, 'handoff'), 'session'), 'review session');
                    const blanks = get(object(get(saved, 'readiness'), 'readiness'), 'optionalUnansweredControlIds');
                    if (Array.isArray(blanks) && blanks.length)
                        set(response, 'optionalUnansweredControlIds', blanks);
                }
                if (needsReviewAck)
                    set(response, 'trackReviewBound', retained);
                return { response, complete: true };
            }
            throw new Error('invalid request');
        });
    }
    async close() {
        this.#closed = true;
        this.#token = null;
        if (this.#timer !== undefined) {
            this.#timers.cancel(this.#timer);
            this.#timer = undefined;
        }
        // A lost broker never releases a Store claim. Explicit recovery owns that decision.
    }
}
