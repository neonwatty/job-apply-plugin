import { JobsError } from '../contracts/workspace/values.js';
import { isSubmissionFingerprint } from './submission-fingerprint.js';
const maximumCorrections = 2;
const browserBudgetMs = 10_000;
const claimIdentifier = /^[a-f0-9]{64}$/;
const revisionNumber = /^[1-9][0-9]{0,29}$/;
export function exactBrowserAttempt(observed, expected) {
    return observed?.jobId === expected.jobId && observed.jobRevision === expected.jobRevision
        && observed.claimId === expected.claimId && observed.targetFingerprint === expected.targetFingerprint
        && observed.reviewFingerprint === expected.reviewFingerprint && observed.useBefore === expected.useBefore;
}
export async function callSubmissionBrowser(call, ms = browserBudgetMs, parentSignal) {
    if (ms <= 0 || parentSignal?.aborted)
        return null;
    const controller = new AbortController();
    const signal = parentSignal ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
    let timeout;
    let cancel = () => { };
    try {
        const cancellation = new Promise(resolve => {
            cancel = () => resolve(null);
            signal.addEventListener('abort', cancel, { once: true });
            timeout = setTimeout(() => controller.abort(), Math.min(ms, browserBudgetMs));
        });
        return await Promise.race([cancellation, call(signal)]);
    }
    catch {
        return null;
    }
    finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        controller.abort();
    }
}
export async function dispatchReviewedApplication(browser, attempt, now, authorize) {
    const gate = { used: false, result: null };
    const deadline = Date.parse(attempt.useBefore);
    const report = await callSubmissionBrowser(signal => browser.dispatch(attempt, signal, async (activate) => {
        if (gate.used || signal.aborted)
            return null;
        gate.used = true;
        gate.result = await authorize(signal, activate);
        return gate.result;
    }), deadline - now());
    // Once activation is requested, only its verified result can establish what happened.
    return gate.used ? gate.result : report?.status === 'validation_blocked' ? report : null;
}
export function validFieldCount(value) {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 256;
}
export function validationRecovery(block, previous) {
    if (!validBlock(block) || !Array.isArray(previous) || previous.length > maximumCorrections
        || !previous.every(validBlock))
        throw new JobsError('submission validation evidence is invalid');
    return { status: 'validation_recovery_required', invalidControlCount: block.invalidControlCount,
        remainingCorrections: maximumCorrections - previous.length };
}
function validBlock(value) {
    return !!value && claimIdentifier.test(value.claimId) && revisionNumber.test(value.jobRevision)
        && isSubmissionFingerprint(value.reviewFingerprint) && validFieldCount(value.invalidControlCount);
}
export function correctedDraftHistory(block, previous, next) {
    if (validationRecovery(block, previous).remainingCorrections === 0)
        throw new JobsError('submission validation recovery is exhausted');
    const history = [...previous, block];
    const draftDigest = next.reviewFingerprint.split(':')[1];
    if (BigInt(next.jobRevision) <= BigInt(block.jobRevision)
        || history.some(item => item.reviewFingerprint.split(':')[1] === draftDigest))
        throw new JobsError('a changed draft and fresh review are required after validation failed');
    return history;
}
