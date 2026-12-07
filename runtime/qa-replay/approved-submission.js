import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { lstat, rename, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { FinalActionPolicyService } from '../final-action-policy/service.js';
import { canonical as policyCanonical, confirmationAuthorityRevision, formatTime, } from '../final-action-policy/model.js';
import { canonical, readJson, ReplayError, validateState } from './contracts.js';
import { browserResumeFilename, digest, labApprovalEnabled, manualDenialReasons, ManualPermissionDenied, requireLoopbackOrigin, requireSubmissionRun, revision, submissionInputs, submissionLockProvider, withSubmissionLifecycle } from './submission-boundary.js';
import { batchFormRevision, requireBatchPermission, reviewRevisionPattern, withBatchAction } from './submission-batch-store.js';
import { findTrackAutoStore, TrackManualConflict } from './track-auto-store.js';
import { submissionJob } from './submission-jobs.js';
export const submissionActions = ['preview', 'approve', 'submit', 'cancel', 'batch-submit'];
const acceptanceFile = 'synthetic-portal-acceptance.json';
const denialFile = 'synthetic-pre-portal-denial.json';
const denialReasons = ['track_application_exists', 'manual_application_exists', ...manualDenialReasons];
function isDenialReason(value) {
    return denialReasons.some(reason => reason === value);
}
export function isPrePortalDenial(value) {
    return value.status === 'blocked' && Object.keys(value).length === 2 && isDenialReason(value.reason);
}
class ReplayReceiptLogError extends Error {
    receipt;
    constructor(receipt, cause) {
        super('The fictional receipt audit is unavailable.', { cause });
        this.receipt = receipt;
    }
}
export function retainedManualFiles(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2)
        return null;
    const { campaignId, applicationRef } = value;
    if (typeof campaignId !== 'string' || !/^campaign:[a-f0-9]{64}$/.test(campaignId)
        || typeof applicationRef !== 'string' || !/^application:[a-f0-9]{64}$/.test(applicationRef))
        return null;
    return ['run.json', acceptanceFile, 'store/auto-submit/campaign.json', 'store/auto-submit/receipts.jsonl',
        `store/auto-submit/applications/${campaignId.slice(9)}/${applicationRef.slice(12)}.json`];
}
class ReplayPolicy extends FinalActionPolicyService {
    async ensureReceiptLogged(receipt) {
        try {
            await super.ensureReceiptLogged(receipt);
        }
        catch (error) {
            throw new ReplayReceiptLogError(receipt, error);
        }
    }
    async reservation() {
        return this.locked(async () => {
            if (!await fileExists(this.campaignPath))
                return null;
            const campaign = await this.loadCampaign();
            const applications = await this.campaignApplications(campaign.campaignId);
            if (applications.length > 1)
                throw new ReplayError('invalid synthetic submission reservation');
            return { campaign, application: applications[0] ?? null };
        });
    }
}
async function fileExists(path) {
    try {
        await lstat(path);
        return true;
    }
    catch (error) {
        if (error.code === 'ENOENT')
            return false;
        throw error;
    }
}
function exactObject(value, keys) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)
        || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
        throw new ReplayError('invalid synthetic submission request');
    }
    return value;
}
function syntheticCapability(ownerToken) {
    return createHmac('sha256', ownerToken).update('job-apply/qa/synthetic-submission/v1').digest('hex');
}
async function getPolicy(root) {
    return new ReplayPolicy(join(root, 'store'), { provider: await submissionLockProvider() });
}
function readReview(fixture, request, resumeDigest) {
    const input = exactObject(request, ['stepId', 'values', 'resumeDigest']);
    const step = fixture.steps.find(candidate => candidate.kind === 'review');
    if (!step?.finalAction?.enabled || !step.finalAction.tripwire || input.stepId !== step.id
        || input.resumeDigest !== resumeDigest || !Array.isArray(input.values)) {
        throw new ReplayError('synthetic review does not match the fixture');
    }
    const controls = fixture.steps.flatMap(item => item.controls).filter(control => control.role !== 'file');
    if (input.values.length !== controls.length)
        throw new ReplayError('synthetic review is incomplete');
    const fields = controls.map((control, index) => {
        const field = exactObject(input.values[index], ['id', 'value']);
        if (field.id !== control.id || typeof field.value !== 'string' || field.value.length > 1024
            || (control.required && !field.value.trim()) || (field.value && control.choices && !control.choices.includes(field.value))) {
            throw new ReplayError('synthetic review has an invalid answer');
        }
        return { id: control.id, label: control.label, value: field.value };
    });
    return { stepId: step.id, fields, resumeDigest };
}
async function writeEvidence(root, file, value, publish = rename) {
    const temporary = join(root, `.evidence-${randomBytes(16).toString('hex')}.tmp`);
    try {
        await writeFile(temporary, canonical(value), { mode: 0o600, flag: 'wx', flush: true });
        await publish(temporary, join(root, file));
    }
    finally {
        await unlink(temporary).catch(() => { });
    }
}
function denialProof(capability, claimId, reason) {
    return createHmac('sha256', capability).update(canonical(['pre-portal-denial', claimId, reason])).digest();
}
async function readDenial(root, capability, claimId) {
    const path = join(root, denialFile);
    if (!await fileExists(path))
        return null;
    const record = exactObject(await readJson(path, 'invalid fictional pre-portal denial'), ['claimId', 'reason', 'proof']);
    if (record.claimId !== claimId || !isDenialReason(record.reason)
        || typeof record.proof !== 'string' || !/^[a-f0-9]{64}$/.test(record.proof)
        || !timingSafeEqual(Buffer.from(record.proof, 'hex'), denialProof(capability, claimId, record.reason)))
        throw new ReplayError('invalid fictional pre-portal denial');
    return record.reason;
}
/** Called while the terminal marker and the run's submission lock fence new claims. */
export async function manualNeverActivated(root) {
    if (await fileExists(join(root, acceptanceFile)))
        return false;
    const state = await (await getPolicy(root)).reservation();
    return !state?.application?.attempts.some(attempt => attempt.claimId !== null);
}
/** Restore the exact signed synthetic portal acknowledgment or a proven pre-portal denial. */
export async function submissionStatus(root, ownerToken, formRevision, retainEvidence) {
    await requireSubmissionRun(root);
    const policy = await getPolicy(root);
    const state = await policy.reservation();
    if (!state || (formRevision && state.campaign.applicationRules[0]?.formRevision !== formRevision)) {
        return { status: 'awaiting_approval' };
    }
    const attempt = state.application?.attempts.at(-1);
    if (!attempt?.claimId || !state.application) {
        return { status: (await policy.status()).mode === 'auto_submit' ? 'approved' : 'blocked' };
    }
    const capability = syntheticCapability(ownerToken);
    const acceptance = join(root, acceptanceFile), accepted = await fileExists(acceptance);
    const denial = accepted ? null : await readDenial(root, capability, attempt.claimId);
    const trackStore = await findTrackAutoStore(dirname(root));
    const runId = basename(root);
    const run = trackStore?.isBound ? validateState(await readJson(join(root, 'run.json'), 'invalid synthetic run'), runId, root) : null;
    const ref = run && { runId, jobId: submissionJob(run.jobId).jobId, claimId: attempt.claimId };
    if (denial) {
        if (ref)
            await trackStore.releaseDeniedManualAttempt(ref);
        return { status: 'blocked', reason: denial };
    }
    if (!accepted) {
        if (ref)
            await trackStore.recordManualOutcome(ref);
        return { status: 'submission_uncertain' };
    }
    const event = await readJson(acceptance, 'invalid synthetic submission acknowledgment');
    try {
        const receipt = await policy.outcome(state.campaign.campaignId, state.application.applicationRef, attempt.leaseId, attempt.claimId, 'confirmed_submitted', event, capability);
        if (ref)
            await trackStore.recordManualOutcome({ ...ref, receiptId: receipt.receiptId });
        return { status: receipt.status, receiptId: receipt.receiptId };
    }
    catch (error) {
        // The policy reaches the audit append only after verifying the exact signed acceptance.
        if (!(error instanceof ReplayReceiptLogError) || !ref || !await trackStore.hasManualAttempt(ref))
            throw error;
        retainEvidence?.({ campaignId: error.receipt.campaignId, applicationRef: error.receipt.applicationRef });
        return { status: 'submission_uncertain' };
    }
}
async function acceptAtSyntheticPortal(root, claimId, formRevision, capability, publish) {
    const path = join(root, acceptanceFile);
    if (await fileExists(path))
        throw new ReplayError('synthetic portal already accepted the application');
    const observed = {
        eventId: `receipt:${randomBytes(32).toString('hex')}`,
        claimId,
        source: 'isolated_loopback',
        observedAt: formatTime(new Date()),
        confirmationRevision: revision({ claimId, formRevision }),
        activationObserved: true,
    };
    const event = { ...observed, proof: createHmac('sha256', capability).update(policyCanonical(observed)).digest('hex') };
    await writeEvidence(root, acceptanceFile, event, publish);
}
export function createApprovedSubmission(root, origin, fixture, ownerToken, jobId, companion = false) {
    requireLoopbackOrigin(origin);
    const capability = syntheticCapability(ownerToken);
    const job = submissionJob(jobId);
    let review;
    let pending = Promise.resolve();
    const serialized = (operation) => {
        const current = pending.then(operation);
        pending = current.then(() => { }, () => { });
        return current;
    };
    async function currentReview() {
        if (!review)
            throw new ReplayError('complete the synthetic browser review first');
        const inputs = await submissionInputs(root, fixture);
        if (inputs.resumeDigest !== review.resumeDigest)
            throw new ReplayError('synthetic résumé changed');
        const step = fixture.steps.find(candidate => candidate.id === review.stepId);
        const finalControlRevision = revision(step.finalAction);
        const reviewRevision = `sha256:${createHmac('sha256', capability).update(canonical({
            review, inputsRevision: inputs.inputsRevision, job, origin, finalControlRevision,
        })).digest('hex')}`;
        const rule = {
            applicationRef: `application:${digest(basename(root))}`,
            origin,
            urlFingerprint: revision(origin),
            ats: fixture.platformFamily,
            jobFingerprint: revision({ fixtureId: fixture.id, runId: basename(root), job }),
            formRevision: reviewRevision,
            finalControlRevision,
        };
        return {
            rule, reviewRevision, resumeRevision: `sha256:${inputs.resumeDigest}`,
            preview: { status: 'review', reviewRevision, ...job, fixtureId: fixture.id, destination: origin,
                resume: browserResumeFilename, fields: review.fields },
        };
    }
    const runId = basename(root);
    async function withManualScope(operation, claimId) {
        const lab = dirname(root);
        const authority = await findTrackAutoStore(lab);
        if (authority)
            return claimId ? authority.activateManual({ runId, jobId: job.jobId, claimId }, operation)
                : authority.withManualScope([job.jobId], operation, runId);
        // Ordinary QA callers may point at a bound lab without inheriting the Store setting.
        const path = join(lab, 'lab-session.json');
        if (await fileExists(path)) {
            const session = await readJson(path, 'The Track lab session is unavailable.');
            if (session.trackAuto && session.runs.some(run => run.jobId === job.jobId))
                throw new TrackManualConflict();
        }
        await operation();
    }
    async function ownerAction(action, input) {
        if (await fileExists(join(root, 'completed.json')) || await fileExists(join(root, 'abandoned.json'))) {
            throw new ReplayError('run is terminal');
        }
        if (companion && (action === 'approve' || action === 'submit')) {
            throw new ReplayError('Use the Companion approval flow for this test form.');
        }
        if (action === 'preview') {
            exactObject(input, []);
            return (await currentReview()).preview;
        }
        if (action === 'cancel') {
            exactObject(input, []);
            const current = await submissionStatus(root, ownerToken);
            if (current.status === 'confirmed_submitted')
                return current;
            await (await getPolicy(root)).kill();
            return current.status === 'submission_uncertain' ? current : { status: 'blocked', reason: 'cancelled' };
        }
        const batchSubmit = action === 'batch-submit';
        const { reviewRevision, batchId } = exactObject(input, batchSubmit ? ['reviewRevision', 'batchId'] : ['reviewRevision']);
        if (typeof reviewRevision !== 'string' || !reviewRevisionPattern.test(reviewRevision)) {
            throw new ReplayError('an exact synthetic review revision is required');
        }
        if (batchSubmit && typeof batchId !== 'string')
            throw new ReplayError('invalid synthetic batch identifier');
        const checkBatch = typeof batchId === 'string'
            ? async () => {
                if (companion && !await labApprovalEnabled(dirname(root))) {
                    throw new ManualPermissionDenied('approval_mode_off');
                }
                return requireBatchPermission(batchId, root, job.jobId, reviewRevision);
            }
            : undefined;
        await checkBatch?.();
        const current = await currentReview();
        if (current.reviewRevision !== reviewRevision)
            throw new ReplayError('synthetic review changed; request a new preview');
        const policy = await getPolicy(root);
        const scopedRevision = typeof batchId === 'string' ? batchFormRevision(batchId, reviewRevision) : undefined;
        const rule = scopedRevision ? { ...current.rule, formRevision: scopedRevision } : current.rule;
        const activate = () => policy.activate({ riskAcknowledged: true, applicationRules: [rule],
            resumeRevision: current.resumeRevision, sensitiveAllowlist: [],
            confirmationAuthorityRevision: confirmationAuthorityRevision(capability), maxApplications: 1, durationSeconds: 300 });
        if (action === 'approve') {
            const prior = await policy.reservation();
            if (prior?.application || prior?.campaign.killSwitch)
                throw new ReplayError('synthetic approval cannot replace a used or cancelled approval');
            if (prior && (await policy.status()).mode === 'auto_submit')
                await policy.revoke();
            const approval = await activate();
            return { status: 'approved', reviewRevision, expiresAt: approval.expiresAt };
        }
        if (batchSubmit) {
            const prior = await policy.reservation();
            if (!prior)
                await activate();
            else if (prior.campaign.applicationRules[0]?.formRevision !== scopedRevision) {
                return { status: 'blocked', reason: 'another_approval_exists' };
            }
            else if (prior.application) {
                const recovered = await submissionStatus(root, ownerToken, scopedRevision);
                return recovered.status === 'approved' ? { status: 'blocked', reason: 'batch_attempt_already_started' } : recovered;
            }
        }
        const status = await submissionStatus(root, ownerToken, scopedRevision);
        if (status.status !== 'approved')
            return status;
        try {
            await withManualScope(async () => { });
        }
        catch (error) {
            if (error instanceof TrackManualConflict)
                return { status: 'blocked', reason: error.reason };
            throw error;
        }
        const observed = { ...rule, resumeRevision: current.resumeRevision, answerRevisions: [] };
        const lease = await policy.authorize(observed);
        if (lease.mode !== 'auto_submit' || lease.attempt !== 1)
            return { status: 'blocked', reason: lease.reason };
        try {
            await checkBatch?.();
            await policy.claim(lease.applicationRef, lease.leaseId, lease.attempt, observed, capability, async (claim) => {
                const fresh = await currentReview();
                if (fresh.reviewRevision !== reviewRevision)
                    throw new ReplayError('synthetic review changed before activation');
                const accept = () => acceptAtSyntheticPortal(root, claim.claimId, fresh.reviewRevision, capability, async (temporary, path) => {
                    const batchDeadline = await checkBatch?.();
                    const now = Date.now();
                    if (batchDeadline !== undefined && now >= batchDeadline)
                        throw new ManualPermissionDenied('batch_approval_expired');
                    if (now >= Date.parse(lease.leaseExpiresAt))
                        throw new ManualPermissionDenied('activation_lease_expired');
                    // Publishing the acceptance is the first operation that can activate the fictional portal.
                    await rename(temporary, path);
                });
                try {
                    await withManualScope(accept, claim.claimId);
                }
                catch (error) {
                    if (error instanceof TrackManualConflict || error instanceof ManualPermissionDenied) {
                        await writeEvidence(root, denialFile, { claimId: claim.claimId, reason: error.reason,
                            proof: denialProof(capability, claim.claimId, error.reason).toString('hex') });
                    }
                    throw error;
                }
            });
        }
        catch {
            const recovered = await submissionStatus(root, ownerToken, scopedRevision);
            return recovered.status === 'approved' ? { status: 'blocked', reason: 'final_action_denied' } : recovered;
        }
        return submissionStatus(root, ownerToken, scopedRevision);
    }
    return {
        invalidate: () => serialized(async () => { review = undefined; }),
        capture: (value) => serialized(async () => {
            const { resumeDigest } = await submissionInputs(root, fixture);
            review = readReview(fixture, value, resumeDigest);
        }),
        ownerAction: (action, input) => serialized(() => withSubmissionLifecycle(root, async () => {
            if (action !== 'batch-submit')
                return ownerAction(action, input);
            const { batchId } = exactObject(input, ['reviewRevision', 'batchId']);
            if (typeof batchId !== 'string')
                throw new ReplayError('invalid synthetic batch identifier');
            return withBatchAction(batchId, root, () => ownerAction(action, input));
        })),
    };
}
