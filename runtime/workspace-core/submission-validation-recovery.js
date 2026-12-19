import { createHmac } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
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
    const repeated = previous.some(prior => prior.controlTags?.some(tag => block.controlTags?.includes(tag)));
    return { status: 'validation_recovery_required', invalidControlCount: block.invalidControlCount,
        remainingCorrections: repeated ? 0 : maximumCorrections - previous.length,
        ...(repeated ? { stopReason: 'repeated_field' } : {}) };
}
function validBlock(value) {
    return !!value && claimIdentifier.test(value.claimId) && revisionNumber.test(value.jobRevision)
        && isSubmissionFingerprint(value.reviewFingerprint) && validFieldCount(value.invalidControlCount)
        && (value.controlTags === undefined || (Array.isArray(value.controlTags)
            && value.controlTags.length === value.invalidControlCount && new Set(value.controlTags).size === value.controlTags.length
            && value.controlTags.every(tag => typeof tag === 'string' && /^[0-9a-f]{64}$/.test(tag))));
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
// Keep the identity of a recurring error across a restart without recording question text or answers.
export function validationBlockFor(report, key) {
    const { claimId, jobId, jobRevision, reviewFingerprint, invalidControlCount, invalidControlIds: ids } = report;
    if (!validFieldCount(invalidControlCount))
        return null;
    const block = { claimId, jobRevision, reviewFingerprint, invalidControlCount };
    if (ids === undefined)
        return block; // Older browser adapters reported only a count.
    if (!Array.isArray(ids) || ids.length !== invalidControlCount || new Set(ids).size !== ids.length
        || !ids.every(id => typeof id === 'string' && id.trim().length && id.length <= 512))
        return null;
    const controlTags = ids.map(id => createHmac('sha256', Buffer.from(key, 'hex'))
        .update(JSON.stringify(['validation-control-v1', jobId, id])).digest('hex'));
    return { ...block, controlTags };
}
export function submissionBrowser(host, verifying) {
    return {
        async dispatch(attempt, signal, gate) {
            if (verifying || signal.aborted)
                return null;
            return gate(async (cancel) => {
                if (cancel.aborted || signal.aborted || Date.now() >= Date.parse(attempt.useBefore))
                    return null;
                const report = await host.activate(attempt, cancel);
                if (cancel.aborted || signal.aborted)
                    return null;
                if (report?.status === 'dispatched')
                    return { ...attempt, status: 'dispatched' };
                if (report?.status !== 'blocked_before_dispatch' || !Array.isArray(report.invalidControlIds))
                    return null;
                const invalidControlIds = [...report.invalidControlIds];
                return { ...attempt, status: 'validation_blocked', invalidControlCount: invalidControlIds.length, invalidControlIds };
            });
        },
        async confirmation(attempt, signal) {
            // The agent must independently request verification. A click alone always leaves a durable hold.
            if (!verifying)
                return null;
            for (const pause of [0, 150, 350, 750, 1500]) {
                if (pause)
                    await delay(pause, undefined, { signal });
                if (signal.aborted)
                    return null;
                const receipt = await host.receipt(attempt, signal);
                if (receipt !== null)
                    return !signal.aborted && exactBrowserAttempt(receipt, attempt) ? receipt : null;
            }
            return null;
        },
    };
}
