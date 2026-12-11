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

type BrowserDispatch = (BrowserSubmissionAttempt & { status: 'validation_blocked'; invalidControlCount: number })
  | (BrowserSubmissionAttempt & { status: 'dispatched' });
export type BrowserReceipt = BrowserSubmissionAttempt & { confirmation: string };

/** Supply this capability from the application-owned browser host only. Never decode it from agent or page input. */
export interface VerifiedSubmissionBrowser {
  /**
   * Recheck the exact approved draft and enforce the deadline at the action boundary.
   * Report validation_blocked only with positive evidence that the final request could not leave.
   * Lost control, absent receipts, and field errors after an unobserved click do not qualify.
   */
  dispatch(attempt: BrowserSubmissionAttempt, signal: AbortSignal): Promise<BrowserDispatch>;
  /** Independently observe newly accepted, exact-payload portal evidence for this attempt. */
  confirmation(attempt: BrowserSubmissionAttempt, signal: AbortSignal): Promise<BrowserReceipt | null>;
}

export function exactBrowserAttempt(observed: BrowserSubmissionAttempt | null, expected: BrowserSubmissionAttempt): boolean {
  return observed?.jobId === expected.jobId && observed.jobRevision === expected.jobRevision
    && observed.claimId === expected.claimId && observed.targetFingerprint === expected.targetFingerprint
    && observed.reviewFingerprint === expected.reviewFingerprint && observed.useBefore === expected.useBefore;
}

export async function callSubmissionBrowser<T>(
  call: (signal: AbortSignal) => Promise<T>, ms = browserBudgetMs,
): Promise<T | null> {
  if (ms <= 0) return null;
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([new Promise<null>(resolve => {
      timeout = setTimeout(() => { controller.abort(); resolve(null); }, Math.min(ms, browserBudgetMs));
    }), call(controller.signal)]);
  } catch { return null; }
  finally { clearTimeout(timeout); }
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
