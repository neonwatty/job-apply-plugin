import { createHash, timingSafeEqual } from 'node:crypto';
import { JobsError } from '../contracts/workspace/values.js';

const maximumProofAgeMs = 60_000;
const challengePattern = /^[a-f0-9]{32}$/;
const digestPattern = /^[a-f0-9]{64}$/;

type BrowserReviewTarget = {
  jobId: string;
  jobRevision: string;
  serializedObservation: string;
};

function rejectProof(): never {
  throw new JobsError('a fresh browser proof of the exact review is required');
}

/** Check an agent-observed, browser-computed digest without exporting field values from the tab. */
export function verifyBrowserReviewProof(input: unknown, target: BrowserReviewTarget, now: number): void {
  if (typeof input !== 'object' || input === null || Array.isArray(input)
    || Object.keys(input).sort().join(',') !== 'capturedAt,challenge,digest') rejectProof();
  const { capturedAt, challenge, digest } = input as Record<string, unknown>;
  if (typeof capturedAt !== 'number' || !Number.isSafeInteger(capturedAt)
    || capturedAt > now || capturedAt < now - maximumProofAgeMs
    || typeof challenge !== 'string' || !challengePattern.test(challenge)
    || typeof digest !== 'string' || !digestPattern.test(digest)) rejectProof();
  const expected = createHash('sha256').update(JSON.stringify([
    'job-apply-browser-review-v1', challenge, capturedAt, target.jobId, target.jobRevision, target.serializedObservation,
  ])).digest();
  if (!timingSafeEqual(expected, Buffer.from(digest, 'hex'))) rejectProof();
}
