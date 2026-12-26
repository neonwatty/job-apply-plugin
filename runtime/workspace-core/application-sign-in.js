import { applicationAuthorityProjection } from '../contracts/workspace/application-authority.js';
import { activeApplicationRun, currentRunJobIds } from '../contracts/workspace/application-runs.js';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { safeId, validateJob } from '../contracts/workspace/jobs.js';
import { manualSignInRequired } from '../contracts/workspace/submission-preference.js';
import { signInPreferences } from '../contracts/workspace/sign-in-permissions.js';
import { fromJSON, get, int, integer, JobsError, object, set, string, text } from '../contracts/workspace/values.js';
import { isScheduledRun } from './track-preparation.js';
import { sessionRevision } from '../contracts/workspace/answer-resolution.js';
import { parkedReminder, parkingMessage, recoverySteps, reminderGates, signInActions } from '../contracts/workspace/sign-in-actions.js';
import { signInDecision } from './sign-in-decision.js';
export function applicationSignInStatus(repository, id, expected, observation, park, expectedSession) {
    const jobId = safeId(id);
    return repository.claimTransaction(async (tx) => {
        const job = object(get(object(get(tx.jobs, 'jobs'), 'jobs'), jobId), 'job');
        if (get(job, 'deletedAt') !== null || int(get(job, 'revision')) !== expected) {
            throw new JobsError('sign-in job revision conflict');
        }
        requireJobUnclaimed(tx.coordinator, jobId);
        const metadata = object(get(tx.profile, 'metadata'), 'profile metadata');
        const profile = get(tx.profile, 'profile');
        const provenance = get(metadata, 'factProvenance');
        const manual = manualSignInRequired(profile, provenance);
        const grants = signInPreferences(profile, provenance);
        const revision = int(get(metadata, 'revision')) ?? 1n;
        const run = activeApplicationRun(tx.jobs);
        const now = new Date();
        const authority = applicationAuthorityProjection(tx.authority, now.toISOString());
        const delivery = await tx.readLiveSubmissions?.([jobId]);
        const ids = run ? currentRunJobIds(run) : [];
        const inspectable = ids.includes(jobId)
            && ['saved', 'ready', 'needs_info'].includes(string(get(job, 'status')) ?? '')
            && delivery?.get(jobId) === null
            && !tx.history.some(event => string(get(event, 'applicationId')) === jobId && ['event', 'status'].some(key => ['completed', 'submitted', 'confirmed_submitted', 'applied'].includes(string(get(event, key)) ?? '')));
        const canPark = inspectable && !isScheduledRun(tx.jobs) && get(job, 'trackPreparation') === null
            && string(get(authority, 'mode')) === 'guided';
        const eligible = canPark && ids.length === 1;
        // Partial answer resolution advances the job revision but preserves the attempt.
        const needsInfo = string(get(job, 'status')) === 'needs_info';
        const retained = tx.sessions.find(session => {
            const pending = get(session, 'pendingFields');
            const checklist = get(session, 'handoffChecklist');
            return string(get(session, 'applicationId')) === jobId
                && ((needsInfo && int(get(session, 'attemptRevision')) === expected - 1n)
                    || (Array.isArray(pending) && pending.length > 0)
                    || (Array.isArray(checklist) && checklist.some(item => Object.hasOwn(signInActions, string(item) ?? ''))));
        });
        if (park !== undefined) {
            if (!canPark || !Object.hasOwn(recoverySteps, park))
                throw new JobsError('cannot park this sign-in');
            // Updating the row would detach the current handoff from its attempt revision.
            if (expectedSession !== (retained ? String(sessionRevision(retained)) : undefined)) {
                throw new JobsError('sign-in session revision conflict');
            }
            const markNeedsInfo = async () => {
                set(job, 'status', text('needs_info'));
                set(job, 'revision', integer(expected + 1n));
                set(job, 'updatedAt', text(now.toISOString()));
                const selection = get(job, 'inputSelection');
                if (selection !== null && int(get(object(selection, 'input selection'), 'jobRevision')) === expected) {
                    set(object(selection, 'input selection'), 'jobRevision', get(job, 'revision'));
                }
                set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', get(job, 'updatedAt'));
                validateJob(jobId, job);
                await tx.saveJobs(tx.jobs);
            };
            if (retained) {
                const prior = (get(retained, 'handoffChecklist') ?? []);
                const action = 'sign_in_' + park;
                // Reacquisition can inherit the checklist while resetting the typed handoff.
                const raw = get(retained, 'browserHandoff');
                const handoff = raw === null ? null : object(raw, 'browser handoff');
                const mustRequire = !handoff || ['not_required', 'complete'].includes(string(get(handoff, 'state')) ?? '');
                if (mustRequire || !prior.some(item => string(item) === action)) {
                    const checklist = prior.filter(item => !Object.hasOwn(signInActions, string(item) ?? ''));
                    // Only the first park can refine the attempt's original gate.
                    // Later parks replace the specific step, never a separate control.
                    const firstPark = checklist.length === prior.length;
                    const gate = firstPark ? reminderGates.get(park) : undefined;
                    const generic = gate && handoff && !mustRequire && string(get(handoff, 'reasonCode')) === gate[0]
                        ? gate[1] : undefined;
                    const index = generic ? checklist.findIndex(item => string(item) === generic) : -1;
                    if (index >= 0)
                        checklist.splice(index, 1);
                    if (checklist.length >= 32)
                        throw new JobsError('preserve the full existing handoff checklist');
                    set(retained, 'handoffChecklist', [...checklist, text(action)]);
                    if (mustRequire) {
                        const version = handoff ? int(get(handoff, 'revision')) : 0n;
                        const reasonCode = park === 'captcha' ? 'captcha-required' : 'login-required';
                        const required = object(fromJSON({ state: 'required', reasonCode }), 'sign-in handoff');
                        set(retained, 'browserHandoff', set(required, 'revision', integer(version + 1n)));
                    }
                    set(retained, 'updatedAt', text(now.toISOString()));
                    await tx.saveSession(retained);
                }
                // A reselected row can still have pending answers. Persist the blocker first
                // so a restart cannot make those answers resolvable without the handoff.
                if (!needsInfo)
                    await markNeedsInfo();
                return set(object(fromJSON({ id: jobId, status: 'needs_info', reason: park, claim: null,
                    retainedHandoff: true, next: recoverySteps[park] }), 'retained handoff'), 'revision', get(job, 'revision'));
            }
            const prior = get(job, 'notes');
            if (prior !== null && string(prior) === null)
                throw new JobsError('preserve existing notes before parking');
            const notes = string(prior) ?? '';
            if (needsInfo && parkedReminder(notes, expected) === recoverySteps[park]) {
                return set(object(fromJSON({ id: jobId, status: 'needs_info', reason: park, claim: null }), 'parked job'), 'revision', get(job, 'revision'));
            }
            const message = parkingMessage(park, expected + 1n);
            set(job, 'notes', text(notes ? notes + '\n' + message : message));
            await markNeedsInfo();
            return set(object(fromJSON({ id: jobId, status: 'needs_info', reason: park, claim: null }), 'parked job'), 'revision', get(job, 'revision'));
        }
        if (observation !== undefined) {
            if (!inspectable)
                throw new JobsError('job is not eligible for Guided authentication');
            if (!eligible && string(get(object(observation, 'sign-in observation'), 'stage')) !== 'readiness') {
                return fromJSON({ action: 'park', reason: 'permission', next: recoverySteps.permission });
            }
            return fromJSON(signInDecision(observation, job, grants, revision, manual, now.getTime(), profile));
        }
        const enabled = eligible && !manual && grants.approvedGoogleAccounts.length > 0;
        return set(object(fromJSON({
            ...(retained ? { sessionRevision: String(sessionRevision(retained)) } : {}),
            eligible, requireManualSignIn: manual,
            allowExistingGoogleSignIn: enabled && grants.allowGoogleSignIn && grants.shareGoogleProfile,
            allowSignup: enabled && grants.createJobAccounts,
            allowGmailCodes: enabled && grants.allowGmailCodes,
        }), 'sign-in status'), 'profileRevision', integer(revision));
    });
}
