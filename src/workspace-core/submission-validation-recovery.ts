import { JobsError } from '../contracts/workspace/values.js';
import { isSubmissionFingerprint } from './submission-fingerprint.js';

const maximumCorrections = 2;
const browserBudgetMs = 10_000;
const claimIdentifier = /^[a-f0-9]{64}$/;
const revisionNumber = /^[1-9][0-9]{0,29}$/;

export type BrowserSubmissionAttempt = {
  jobId: string; jobRevision: string; claimId: string; targetFingerprint: string;
  reviewFingerprint: string; useBefore: string;
};

export type ValidationBlock = {
  claimId: string; jobRevision: string; reviewFingerprint: string; invalidControlCount: number;
};

export type BrowserDispatch = (BrowserSubmissionAttempt & { status: 'validation_blocked'; invalidControlCount: number })
  | (BrowserSubmissionAttempt & { status: 'dispatched' });
export type BrowserReceipt = BrowserSubmissionAttempt & { confirmation: string };
export type BrowserDispatchGate = (activate: (signal: AbortSignal) => Promise<BrowserDispatch>) => Promise<BrowserDispatch | null>;

/** Supply this capability from the application-owned browser host only. Never decode it from agent or page input. */
export interface VerifiedSubmissionBrowser {
  /**
   * Pass one actual activation to the gate. Inside that callback, recheck the exact approved
   * draft and activate together in the browser, with no intervening work. The host must enforce
   * both the signal and useBefore at activation, including queued browser work.
   * The callback runs under Store authority and must not call back into the Store.
   * Report validation_blocked only with positive evidence that the final request could not leave.
   * Lost control, absent receipts, and field errors after an unobserved click do not qualify.
   */
  dispatch(attempt: BrowserSubmissionAttempt, signal: AbortSignal, gate: BrowserDispatchGate): Promise<BrowserDispatch | null>;
  /** Independently observe newly accepted, exact-payload portal evidence for this attempt. */
  confirmation(attempt: BrowserSubmissionAttempt, signal: AbortSignal): Promise<BrowserReceipt | null>;
}

export function exactBrowserAttempt(observed: BrowserSubmissionAttempt | null, expected: BrowserSubmissionAttempt): boolean {
  return observed?.jobId === expected.jobId && observed.jobRevision === expected.jobRevision
    && observed.claimId === expected.claimId && observed.targetFingerprint === expected.targetFingerprint
    && observed.reviewFingerprint === expected.reviewFingerprint && observed.useBefore === expected.useBefore;
}

export async function callSubmissionBrowser<T>(
  call: (signal: AbortSignal) => Promise<T>, ms = browserBudgetMs, parentSignal?: AbortSignal,
): Promise<T | null> {
  if (ms <= 0 || parentSignal?.aborted) return null;
  const controller = new AbortController();
  const signal = parentSignal ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let cancel = () => {};
  try {
    const cancellation = new Promise<null>(resolve => {
      cancel = () => resolve(null);
      signal.addEventListener('abort', cancel, { once: true });
      timeout = setTimeout(() => controller.abort(), Math.min(ms, browserBudgetMs));
    });
    return await Promise.race([cancellation, call(signal)]);
  } catch { return null; }
  finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
    controller.abort();
  }
}

export async function dispatchReviewedApplication(browser: VerifiedSubmissionBrowser, attempt: BrowserSubmissionAttempt,
  now: () => number, authorize: (signal: AbortSignal, activate: Parameters<BrowserDispatchGate>[0]) => Promise<BrowserDispatch | null>) {
  const gate: { used: boolean; result: BrowserDispatch | null } = { used: false, result: null };
  const deadline = Date.parse(attempt.useBefore);
  const report = await callSubmissionBrowser(signal => browser.dispatch(attempt, signal, async activate => {
    if (gate.used || signal.aborted) return null;
    gate.used = true;
    gate.result = await authorize(signal, activate);
    return gate.result;
  }), deadline - now());
  // Once activation is requested, only its verified result can establish what happened.
  return gate.used ? gate.result : report?.status === 'validation_blocked' ? report : null;
}

export function validFieldCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 256;
}

export function validationRecovery(block: ValidationBlock, previous: ValidationBlock[]) {
  if (!validBlock(block) || !Array.isArray(previous) || previous.length > maximumCorrections
    || !previous.every(validBlock)) throw new JobsError('submission validation evidence is invalid');
  return { status: 'validation_recovery_required' as const, invalidControlCount: block.invalidControlCount,
    remainingCorrections: maximumCorrections - previous.length };
}

function validBlock(value: ValidationBlock): boolean {
  return !!value && claimIdentifier.test(value.claimId) && revisionNumber.test(value.jobRevision)
    && isSubmissionFingerprint(value.reviewFingerprint) && validFieldCount(value.invalidControlCount);
}

export function correctedDraftHistory(block: ValidationBlock, previous: ValidationBlock[],
  next: Pick<ValidationBlock, 'jobRevision' | 'reviewFingerprint'>): ValidationBlock[] {
  if (validationRecovery(block, previous).remainingCorrections === 0) throw new JobsError('submission validation recovery is exhausted');
  const history = [...previous, block];
  const draftDigest = next.reviewFingerprint.split(':')[1];
  if (BigInt(next.jobRevision) <= BigInt(block.jobRevision)
    || history.some(item => item.reviewFingerprint.split(':')[1] === draftDigest))
    throw new JobsError('a changed draft and fresh review are required after validation failed');
  return history;
}
