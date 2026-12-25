import { activeApplicationRun } from '../contracts/workspace/application-runs.js';
import { safeUploadName } from '../contracts/workspace/resume-content.js';
import { liveCaptchaEnabled } from '../contracts/workspace/submission-preference.js';
import { get, object, string, JobsError } from '../contracts/workspace/values.js';
import type { ClaimTransaction } from './claims.js';
import { canonicalSubmissionObservation, privateSubmissionFingerprint } from './submission-fingerprint.js';

export type RetryReason = 'validation_rejected' | 'captcha_interrupted';
export type RetryBinding = {
  claimId: string;
  priorApproval: string;
  reason: RetryReason;
  evidence: string;
  priorReview: string;
};
export type ActionRecord = {
  approvalId: string; claimId: string; jobRevision: string; status: 'claimed' | 'uncertain' | 'confirmed';
  confirmation?: string; targetFingerprint?: string; normalFixture?: string; attachmentDigest?: string;
  useBefore?: number;
  retry?: RetryBinding;
  previous?: ActionRecord;
  confirmedClaimId?: string;
};

export function requireRetrySource(source: ActionRecord | null, revision: string, posting: string,
  now: number, previousExpiry: number): asserts source is ActionRecord {
  const boundary = source?.useBefore ?? previousExpiry;
  if (!source || source.status !== 'uncertain' || source.jobRevision !== revision || source.targetFingerprint !== posting
    || source.normalFixture !== undefined || source.confirmation !== undefined || source.previous !== undefined
    || source.retry !== undefined || source.confirmedClaimId !== undefined
    || typeof source.claimId !== 'string' || !/^[a-f0-9]{64}$/.test(source.claimId)
    || !Number.isSafeInteger(boundary) || !Number.isSafeInteger(previousExpiry)
    || boundary > previousExpiry || now < boundary) {
    throw new JobsError('the prior attempt cannot be retried');
  }
}

export function requireRetryReason(reason: unknown, tx: ClaimTransaction): asserts reason is RetryReason {
  if (reason !== 'validation_rejected' && reason !== 'captcha_interrupted') {
    throw new JobsError('a specific submission interruption is required');
  }
  if (reason === 'captcha_interrupted' && !liveCaptchaEnabled(tx.profile)) {
    throw new JobsError('CAPTCHA assistance is off');
  }
}

type Control = { id: string; kind: string; value: unknown };

// Compare the entire observed form to the first signed review. Reverse exactly
// one allowed correction in memory for comparison only, never for a new proof.
export function retryReview(tx: ClaimTransaction, target: {jobId: string; jobRevision: string}, key: string,
  priorReview: string, reason: RetryReason, observation: unknown, correctionId: unknown): string {
  const sign = (form: string) => privateSubmissionFingerprint(form, key, target.jobId, target.jobRevision);
  const canonical = canonicalSubmissionObservation(observation);
  const current = sign(canonical);
  if (reason === 'captcha_interrupted' && correctionId === null && current === priorReview) return current;
  if (typeof correctionId !== 'string' || !correctionId) throw new JobsError('retry review changed');
  const form = JSON.parse(canonical) as { version: number; controls: Control[] };
  const control = form.controls.find(row => row.id === correctionId);
  if (!control) throw new JobsError('retry control is missing');
  if (reason === 'captcha_interrupted' && control.kind === 'file') {
    const run = activeApplicationRun(tx.jobs);
    if (!run) throw new JobsError('active application run required');
    const id = string(get(object(get(run, 'selection'), 'run selection'), 'resumeId'))!;
    const resume = object(get(object(get(tx.resumes, 'resumes'), 'resumes'), id), 'managed resume');
    const name = string(get(resume, 'originalFilename'));
    const managed = string(get(resume, 'managedFile'));
    if (!safeUploadName(name) || !managed || !Array.isArray(control.value)
      || control.value.length !== 1 || control.value[0] !== name) throw new JobsError('retry attachment changed');
    control.value = [managed];
  } else if (reason === 'validation_rejected' && control.kind === 'text'
    && typeof control.value === 'string' && control.value.trim()) {
    control.value = '';
  } else if (reason === 'validation_rejected' && control.kind === 'choice'
    && Array.isArray(control.value) && control.value.length === 1) {
    control.value = [];
  } else throw new JobsError('unsupported retry correction');
  if (current === priorReview || sign(JSON.stringify(form)) !== priorReview) throw new JobsError('retry review changed');
  return current;
}

// Late confirmations from the initial attempt remain attributable even when a
// retry has been claimed. An uncertain report can never replace a receipt.
export function mergeOutcome(prior: ActionRecord, claimId: string, confirmation: string | null): ActionRecord {
  if (prior.claimId !== claimId && prior.previous?.claimId !== claimId) throw new JobsError('submission attempt does not match');
  if (prior.status === 'confirmed') {
    if (confirmation !== null && (prior.confirmation !== confirmation || (prior.confirmedClaimId ?? prior.claimId) !== claimId)) {
      throw new JobsError('the verified receipt cannot change');
    }
    return prior;
  }
  if (prior.claimId !== claimId && confirmation === null) return prior;
  if (confirmation === null) return { ...prior, status: 'uncertain' };
  if (claimId === prior.claimId) return { ...prior, status: 'confirmed', confirmation };
  return { ...prior, status: 'confirmed', confirmation, confirmedClaimId: claimId,
    previous: { ...prior.previous!, status: 'confirmed', confirmation } };
}
