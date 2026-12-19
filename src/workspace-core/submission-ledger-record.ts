import type { BrowserSubmissionAttempt, ValidationBlock } from './submission-validation-recovery.js';

export const approvalLifetimeMs = 300_000;

export type ActionRecord = { approvalId: string; claimId: string; jobRevision: string;
  status: 'claimed' | 'uncertain' | 'confirmed' | 'validation_blocked';
  claimedAt?: number; confirmation?: string; targetFingerprint?: string; normalFixture?: string; attachmentDigest?: string;
  browserAttempt?: BrowserSubmissionAttempt; validationBlock?: ValidationBlock; previousValidationBlocks?: ValidationBlock[] };

export type ReconciledReceipt = { status: 'confirmed'; receiptId: string; targetFingerprint: string;
  browserRecovery?: { previousAttempt: ActionRecord; confirmation: string; observedAt: string } };

export interface SubmissionLedger {
  read(key: string): Promise<unknown>;
  write(key: string, value: unknown): Promise<void>;
}
