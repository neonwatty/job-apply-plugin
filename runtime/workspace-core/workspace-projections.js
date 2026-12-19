import { taskJobProjection } from './task-job-projection.js';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../contracts/workspace/canonical-json.js';
import { activeApplicationRun } from '../contracts/workspace/application-runs.js';
import { claimExpired } from '../contracts/workspace/claims.js';
import { currentClaimApprovals } from '../contracts/workspace/claim-session-pending.js';
import { pendingResolutionProjection, sessionRevision } from '../contracts/workspace/answer-resolution.js';
import { validateAnswerSession } from '../contracts/workspace/answer-session-validation.js';
import { safeId } from '../contracts/workspace/jobs.js';
import { liveSubmissionEnabled } from '../contracts/workspace/submission-preference.js';
import { fromJSON, get, has, int, integer, object, same, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { preflightJobRecord } from './job-preflight.js';
import { projectSubmissionOutcome } from './live-submission.js';
const doc = (value) => object(fromJSON(value), 'projection');
const digest = (value) => createHash('sha256').update(canonicalJson(value)).digest('hex');
const label = (value, key) => string(get(value, key)) ?? '';
const rank = (value) => int(get(value, 'priority')) ?? 0n;
function select(value, fields) {
    const result = doc({});
    for (const field of fields)
        if (has(value, field))
            set(result, field, get(value, field));
    return result;
}
function records(document, field) {
    return object(get(document, field), field).entries().map(([, value]) => object(value, field));
}
const active = (items) => items.filter(item => get(item, 'deletedAt') === null);
function jobRecord(tx, id) {
    const result = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
    if (result === null || get(object(result, 'job'), 'deletedAt') !== null)
        throw new JobsError('job does not exist');
    return object(result, 'job');
}
function sessionRecord(tx, id) {
    const session = tx.sessions.find(item => label(item, 'applicationId') === id);
    // Native repository accepts only closed modern sessions. Validate again for structural repositories.
    return session === undefined ? null : validateAnswerSession(session);
}
function selectedClaim(tx, id) {
    const raw = get(tx.coordinator, 'claim');
    if (raw === null)
        return null;
    const claim = object(raw, 'claim');
    return label(claim, 'jobId') === id ? claim : null;
}
const sessionFields = ['attemptRevision', 'readiness', 'blockers', 'browserHandoff', 'handoffChecklist'];
const reasons = [
    ['expired_agent_attempt', 'Expired agent attempt', 'Ask Job Apply to reset this expired attempt after confirming the application was not submitted.'],
    ['claimless_interrupted_attempt', 'Interrupted agent attempt', 'Reset this claimless attempt to needs_info with the revision-bound CLI job-transition command, then resolve it before starting a new attempt.'],
    ['awaiting_human_review', 'Awaiting your review', 'Open Job details. After you personally submit on the third-party site, confirm Applied, or close the job with an outcome.'],
    ['browser_action_required', 'Browser action required', 'Open Job details and continue in the visible browser. The saved information is already known; do not create or re-enter an answer in Companion.'],
    ['needs_information', 'Needs information', 'Open Job details and resolve the missing facts, resume, or answers, then run preflight and mark the job ready.'],
    ['owner_confirmation_required', 'Confirmation needed', 'Confirm the requested action for the visible application form, then mark the job ready to resume the attempt.'],
    ['pending_live_reconfirmation', 'Live confirmation needed', 'This Ready job still has a pending question. Resume its exact application and confirm the choice against the live form.'],
    ['site_consent_conflict', 'Site consent conflict', 'The site requires an opt-in that conflicts with a saved decline. Review the visible notice and draft; do not opt in merely to advance.'],
    ['verify_submission_status', 'Verify submission status', 'Check the employer portal or confirmation email for this exact application before trying again.'],
    ['reconcile_submission_receipt', 'Record confirmed submission', 'Companion has a portal receipt. Open Job details to review it and record the submission.'],
    ['validation_recovery_required', 'Fix application validation', 'Review the preserved application draft for validation errors.'],
];
const verifySubmission = 8, reconcileSubmission = 9, validationRecovery = 10;
function compareText(a, b) {
    return text(a).compare(text(b));
}
function comparePriority(a, b) {
    return rank(a) === rank(b) ? 0 : rank(a) > rank(b) ? -1 : 1;
}
function browserOnly(session) {
    const missingAnswerActions = new Set(['passport_country', 'country_of_residence', 'age_over_18',
        'profile_fact', 'saved_answer', 'required_question', 'consent_choice', 'other_required_field']);
    if ((get(session, 'handoffChecklist') ?? []).some(item => missingAnswerActions.has(string(item) ?? '')))
        return false;
    const handoff = get(session, 'browserHandoff');
    if (handoff === null)
        return false;
    const expected = doc({ state: 'required', reasonCode: 'unsupported-control' });
    set(expected, 'revision', get(object(handoff, 'browser handoff'), 'revision'));
    const blockers = (get(session, 'blockers') ?? []);
    const pairs = new Set(blockers.map(item => `${label(item, 'type')}/${label(item, 'code')}`));
    return same(handoff, expected) && pairs.size === 2
        && pairs.has('browser_handoff/unsupported-control') && pairs.has('information/owner-input-required');
}
function consentOnly(session) {
    const blockers = (get(session, 'blockers') ?? []);
    return blockers.length === 1 && label(blockers[0], 'type') === 'owner_review'
        && label(blockers[0], 'code') === 'consent-required';
}
function siteConsentConflict(session) {
    const checklist = (get(session, 'handoffChecklist') ?? []);
    if (checklist.some(item => string(item) !== 'consent_choice'))
        return false;
    const blockers = (get(session, 'blockers') ?? []);
    return blockers.length === 1 && label(blockers[0], 'type') === 'owner_review'
        && label(blockers[0], 'code') === 'site-required-opt-in-conflict';
}
async function attentionRows(tx, now) {
    const rows = [];
    const jobs = active(records(tx.jobs, 'jobs'));
    const agentSubmissionEnabled = liveSubmissionEnabled(tx.profile);
    const submissions = await tx.readLiveSubmissions?.(jobs.filter(job => !['applied', 'closed'].includes(label(job, 'status')))
        .map(job => label(job, 'id')));
    for (const job of jobs) {
        const id = label(job, 'id'), status = label(job, 'status');
        const submission = projectSubmissionOutcome(id, submissions?.get(id), false, job);
        let reason = null, at = get(job, 'updatedAt');
        if (submission?.status === 'verify_submission_status')
            reason = verifySubmission;
        else if (status === 'awaiting_review' && submission?.status === 'confirmed_submitted')
            reason = reconcileSubmission;
        else if (status === 'awaiting_review' && submission?.status === 'validation_recovery_required')
            reason = validationRecovery;
        else if (status === 'in_progress') {
            const claim = selectedClaim(tx, id);
            if (claim === null)
                reason = 1;
            else if (claimExpired(claim, now)) {
                reason = 0;
                at = get(claim, 'expiresAt');
            }
        }
        else if (status === 'awaiting_review')
            reason = 2;
        else if (status === 'needs_info')
            reason = 4;
        else if (status === 'ready') {
            const session = sessionRecord(tx, id);
            if (session !== null && (get(session, 'pendingFields') ?? []).length > 0)
                reason = 6;
        }
        if (reason === null)
            continue;
        let missing = 0, revision = null, projected = null;
        if (reason === 2 || reason === 4 || reason === 6) {
            const session = sessionRecord(tx, id);
            if (session !== null) {
                missing = (get(session, 'pendingFields') ?? []).length;
                revision = integer(sessionRevision(session));
                projected = select(session, sessionFields);
                if (reason === 4 && missing === 0 && siteConsentConflict(session))
                    reason = 7;
                else if (reason === 4 && missing === 0 && browserOnly(session))
                    reason = 3;
                else if (reason === 4 && missing === 0 && consentOnly(session))
                    reason = 5;
            }
        }
        const [code, reasonLabel, defaultGuidance] = reasons[reason];
        let guidance = defaultGuidance;
        if (code === 'awaiting_human_review' && agentSubmissionEnabled) {
            guidance = 'Open Job details and check the draft in your application tab. You can submit it yourself or approve the reviewed application in chat.';
        }
        else if (code === 'validation_recovery_required' && submission?.status === 'validation_recovery_required') {
            guidance = submission.remainingCorrections > 0 && agentSubmissionEnabled
                ? 'Validation blocked the submission. Review the preserved draft in your application tab. Job Apply needs to verify the corrected draft and get fresh approval before another agent attempt.'
                : 'Validation blocked the submission. Review the preserved draft in your application tab and finish it yourself.';
        }
        const row = doc({ jobId: id, status, reasonCode: code, reasonLabel, guidance, missingInformationCount: missing });
        set(row, 'revision', get(job, 'revision'));
        set(row, 'priority', get(job, 'priority') ?? integer(0n));
        set(row, 'attentionAt', at);
        set(row, 'sessionRevision', revision);
        set(row, 'session', projected);
        rows.push(row);
    }
    return rows;
}
function attentionProjection(rows) {
    rows.sort((a, b) => reasons.findIndex(item => item[0] === label(a, 'reasonCode'))
        - reasons.findIndex(item => item[0] === label(b, 'reasonCode'))
        || comparePriority(a, b) || compareText(label(a, 'attentionAt'), label(b, 'attentionAt'))
        || compareText(label(a, 'jobId'), label(b, 'jobId')));
    return set(doc({ snapshotSignature: digest(rows) }), 'items', rows);
}
async function overviewLocked(tx, now, attentionJobs) {
    const jobs = active(records(tx.jobs, 'jobs')), resumes = active(records(tx.resumes, 'resumes'));
    const answers = active(records(tx.answers, 'answers')).filter(item => !has(item, 'reviewStatus') || label(item, 'reviewStatus') === 'accepted');
    const scoped = tx.facts ? object(get(tx.facts, 'sets'), 'resume fact sets') : null;
    const run = activeApplicationRun(tx.jobs);
    const selection = run === null ? null : object(get(run, 'selection'), 'application run selection');
    const confirmedFacts = resumes.flatMap(resume => {
        if (label(resume, 'storageKind') !== 'managed')
            return [];
        const resumeId = label(resume, 'id');
        const raw = scoped === null ? null : get(scoped, resumeId);
        const versions = raw === null ? null : get(object(raw, 'resume fact set'), 'versions');
        const latest = Array.isArray(versions) && versions.length ? object(versions[versions.length - 1], 'resume fact version') : null;
        return latest !== null && label(latest, 'state') === 'confirmed'
            && label(latest, 'contentRevision') === label(resume, 'contentRevision') ? [{ resumeId, latest }] : [];
    });
    const hasProfileFacts = confirmedFacts.length > 0;
    const runFactsCurrent = selection === null || confirmedFacts.some(({ resumeId, latest }) => label(selection, 'resumeId') === resumeId && same(get(latest, 'revision'), get(selection, 'factRevision'))
        && same(get(latest, 'contentRevision'), get(selection, 'contentRevision')));
    const rawClaim = get(tx.coordinator, 'claim');
    let acquirable = false;
    if (rawClaim === null || claimExpired(object(rawClaim, 'claim'), now)) {
        for (const job of jobs.filter(item => label(item, 'status') === 'ready')) {
            // Do not stop early: Python preflights every ready job, including file errors.
            if (get(await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs), 'ready') === true)
                acquirable = true;
        }
    }
    const [nextAction, targetWorkspace] = !resumes.length ? ['import_resume', 'resumes']
        : !hasProfileFacts ? ['review_facts', 'resumes']
            : attentionJobs ? ['resolve_attention', 'attention']
                : !runFactsCurrent ? ['refresh_application_run', 'jobs']
                    : acquirable ? ['handoff_ready_job', 'jobs']
                        : !jobs.length ? ['capture_job', 'jobs'] : ['prepare_job', 'jobs'];
    const setup = doc({ hasProfileFacts, hasResume: resumes.length > 0 });
    if (resumes.length)
        set(setup, 'factsWorkspace', text('resumes'));
    const result = doc({ counts: { jobs: jobs.length, readyJobs: jobs.filter(item => label(item, 'status') === 'ready').length,
            attentionJobs, resumes: resumes.length, answers: answers.length }, nextAction, targetWorkspace });
    return set(result, 'setup', setup);
}
/** Read-only privacy projections from a single coherent native Store transaction. */
export class WorkspaceProjectionsService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')) {
        this.repository = repository;
        this.now = now;
    }
    overview() {
        return this.repository.claimTransaction(async (tx) => {
            const now = this.now();
            return overviewLocked(tx, now, (await attentionRows(tx, now)).length);
        });
    }
    attention() {
        return this.repository.claimTransaction(async (tx) => attentionProjection(await attentionRows(tx, this.now())));
    }
    preflight(id) {
        safeId(id);
        return this.repository.claimTransaction(tx => preflightJobRecord(jobRecord(tx, id), tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs));
    }
    taskSnapshot() {
        return this.repository.claimTransaction(async (tx) => {
            const now = this.now(), rows = await attentionRows(tx, now);
            const overview = await overviewLocked(tx, now, rows.length), attention = attentionProjection(rows);
            const jobs = active(records(tx.jobs, 'jobs')).sort((a, b) => comparePriority(a, b)
                || compareText(label(a, 'createdAt'), label(b, 'createdAt')) || compareText(label(a, 'id'), label(b, 'id')))
                .map(job => taskJobProjection(job));
            const signatureInput = set(set(doc({}), 'overview', overview), 'jobs', jobs);
            set(signatureInput, 'attentionSignature', get(attention, 'snapshotSignature'));
            const result = doc({ snapshotSignature: digest(signatureInput) });
            set(result, 'overview', overview);
            set(result, 'jobs', jobs);
            return set(result, 'attention', attention);
        });
    }
    activity(id) {
        safeId(id);
        return this.repository.claimTransaction(async (tx) => {
            const job = jobRecord(tx, id), stored = sessionRecord(tx, id);
            let session = null;
            if (stored !== null) {
                session = select(stored, ['status', 'step', ...sessionFields, 'approvals', 'createdAt', 'updatedAt']);
                const pending = (get(stored, 'pendingFields') ?? []);
                const current = ['needs_info', 'awaiting_review'].includes(label(job, 'status'))
                    || label(job, 'status') === 'in_progress' && same(get(stored, 'attemptRevision'), get(job, 'revision'));
                set(session, 'approvals', current ? currentClaimApprovals(stored, pending, tx.answers, get(stored, 'attemptRevision')) : []);
                set(session, 'revision', integer(sessionRevision(stored)));
                set(session, 'pendingInformation', pending.map(field => {
                    const result = select(field, ['state', 'sensitive', 'fieldClass', 'matchConfidence', 'matchReasonCodes']);
                    for (const [key, value] of pendingResolutionProjection(field, tx.answers).entries())
                        result.set(key, value);
                    return result;
                }));
            }
            const persisted = selectedClaim(tx, id);
            const claim = persisted === null ? doc({ state: label(job, 'status') === 'in_progress' ? 'interrupted' : 'none' })
                : set(select(persisted, ['acquiredAt', 'heartbeatAt', 'expiresAt']), 'state', text(claimExpired(persisted, this.now()) ? 'expired' : 'active'));
            if (label(claim, 'state') === 'expired')
                set(claim, 'recoveryGuidance', text(reasons[0][2]));
            else if (label(claim, 'state') === 'interrupted')
                set(claim, 'recoveryGuidance', text(`Reset this claimless attempt with the CLI job-transition command to needs_info using revision ${int(get(job, 'revision'))}; resolve any missing information, then mark it ready for a new agent attempt.`));
            const result = set(doc({}), 'job', select(job, ['status', 'revision']));
            const submissions = await tx.readLiveSubmissions?.([id]);
            const outcome = projectSubmissionOutcome(id, submissions?.get(id), label(job, 'status') === 'applied', job);
            if (outcome !== null)
                set(result, 'submission', doc(outcome));
            if (liveSubmissionEnabled(tx.profile))
                set(result, 'submitAfterApproval', true);
            set(result, 'session', session);
            set(result, 'claim', claim);
            return set(result, 'history', tx.history.filter(event => label(event, 'applicationId') === id)
                .map(event => select(event, ['event', 'status', 'ats', 'at'])));
        });
    }
}
