import { createHash, randomBytes } from 'node:crypto';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { safeId } from '../contracts/workspace/jobs.js';
import { liveSubmissionEnabled } from '../contracts/workspace/submission-preference.js';
import { get, int, object, string, JobsError } from '../contracts/workspace/values.js';
import type { Document } from '../contracts/workspace/values.js';
import type { ClaimRepository, ClaimTransaction } from './claims.js';
import { preflightJobRecord, reviewedInputsFingerprint } from './job-preflight.js';
import { canonicalFixtureSubmissionObservation, canonicalSubmissionObservation, isSubmissionFingerprint, matchesSubmissionFingerprint,
  privateSubmissionFingerprint } from './submission-fingerprint.js';
import { matchesNormalHandoffPosting, type NormalHandoffFixture } from './normal-handoff-fixture.js';
import { normalTrackPolicy, rememberNormalTrackJob, requireNormalTrack } from './normal-handoff-track-policy.js';
import { hasUnresolvedFixtureAutoSend, liveSubmissionJobKey } from './fixture-auto-send-hold.js';
import { activeApplicationRun } from '../contracts/workspace/application-runs.js';
import { callSubmissionBrowser, correctedDraftHistory, dispatchReviewedApplication, exactBrowserAttempt, validationBlockFor,
  validationRecovery, type BrowserDispatchGate, type BrowserSubmissionAttempt,
  type ValidationBlock, type VerifiedSubmissionBrowser } from './submission-validation-recovery.js';
import { receipt, recordGreenhouseRecovery, saveApplied } from './submission-portal-receipt.js';
import { verifyBrowserReviewProof } from './browser-review-proof.js';
import { approvalLifetimeMs, type ActionRecord, type ReconciledReceipt, type SubmissionLedger } from './submission-ledger-record.js';

type JobRevision = { jobId: string; jobRevision: string };
type Item = JobRevision & { reviewFingerprint: string };
type Bound = Item & { workspaceFingerprint: string };
type Approval = { expiresAt: number; profileRevision: string; items: Bound[] };
export type { SubmissionLedger } from './submission-ledger-record.js';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const revision = (value: unknown) => `sha256:${sha(JSON.stringify(value))}`;
const opaque = () => randomBytes(32).toString('hex');
const fingerprint = (value: unknown) => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const opaqueId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export { liveSubmissionJobKey } from './fixture-auto-send-hold.js';
const check = (condition: unknown, reason: string) => { if (!condition) throw new JobsError(reason); };

export function projectSubmissionOutcome(jobId: string, value: unknown, applied: boolean, currentJob?: Document) {
  const action = value as ActionRecord | ReconciledReceipt | null | undefined;
  if (!action) return null;
  if (action.status === 'validation_blocked') {
    if (!currentJob || action.targetFingerprint !== postingFingerprint(currentJob))
      return { status: 'verify_submission_status' as const };
    check(action.browserAttempt && action.validationBlock, 'submission validation evidence is invalid');
    return validationRecovery(action.validationBlock!, action.previousValidationBlocks ?? []);
  }
  if (action.status !== 'confirmed') return { status: 'verify_submission_status' as const };
  check('receiptId' in action ? /^receipt:[a-f0-9]{64}$/.test(action.receiptId) && fingerprint(action.targetFingerprint)
    : opaqueId(action.claimId) && fingerprint(action.confirmation), 'submission ledger is invalid');
  return receipt(jobId, action, applied);
}

function recoverableBlocks(tx: ClaimTransaction, item: Item, prior: unknown) {
  if (prior === null) return [];
  const action = prior as ActionRecord;
  const job = requireAgentSubmittableReview(tx, item);
  if (action?.status !== 'validation_blocked' || action.targetFingerprint !== postingFingerprint(job)
    || !action.browserAttempt || !action.validationBlock)
    throw new JobsError('verify submission status before another attempt');
  return correctedDraftHistory(action.validationBlock, action.previousValidationBlocks ?? [], item);
}

function fields(value: unknown, names: string[]): Record<string, unknown> {
  check(typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key)), 'invalid submission request');
  return value as Record<string, unknown>;
}

function readJobRevision(item: Record<string, unknown>): JobRevision {
  const jobId = safeId(typeof item.jobId === 'string' ? item.jobId : null);
  if (typeof item.jobRevision !== 'string' || !/^[1-9][0-9]{0,29}$/.test(item.jobRevision)) throw new JobsError('an exact job revision is required');
  return { jobId, jobRevision: item.jobRevision };
}

function readItem(raw: unknown): Item {
  const item = fields(raw, ['jobId', 'jobRevision', 'reviewFingerprint']);
  if (!isSubmissionFingerprint(item.reviewFingerprint)) throw new JobsError('a private browser review fingerprint is required');
  return { ...readJobRevision(item), reviewFingerprint: item.reviewFingerprint };
}

function activeJob(tx: ClaimTransaction, id: string) {
  const value = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
  if (value === null) return null;
  const job = object(value, 'job');
  return get(job, 'deletedAt') === null ? job : null;
}

function requireAgentSubmittableReview(tx: ClaimTransaction, { jobId, jobRevision }: JobRevision) {
  const job = activeJob(tx, jobId);
  if (job === null || string(get(job, 'status')) !== 'awaiting_review' || int(get(job, 'revision'))?.toString() !== jobRevision)
    throw new JobsError('job review is no longer current');
  check(get(job, 'trackPreparation') === null, 'scheduled preparation requires manual submission');
  return job;
}

function postingFingerprint(job: NonNullable<ReturnType<typeof activeJob>>) {
  return revision(['canonical-posting', string(get(job, 'normalizedUrl'))]);
}

function verifyBrowserFingerprint(packet: Record<string, unknown>, job: Document, item: JobRevision,
  serializedObservation: string, now: number) {
  const { destination, validation } = packet.observation as Record<string, unknown>;
  check(destination === string(get(job, 'normalizedUrl')) && validation !== undefined,
    'a complete browser observation of this exact posting is required');
  verifyBrowserReviewProof(packet.browserProof, { ...item, serializedObservation }, now);
}

function profileRevision(tx: ClaimTransaction) {
  check(liveSubmissionEnabled(tx.profile), 'Submit after approval is off');
  return (int(get(object(get(tx.profile, 'metadata'), 'profile metadata'), 'revision')) ?? 1n).toString();
}

async function bind(tx: ClaimTransaction, item: Item): Promise<Bound> {
  const job = requireAgentSubmittableReview(tx, item);
  requireJobUnclaimed(tx.coordinator, item.jobId);
  const session = tx.sessions.find(entry => string(get(entry, 'applicationId')) === item.jobId);
  check(session && string(get(session, 'status')) === 'review' && get(session, 'readiness') !== null,
    'verified live review is required');
  const ready = object(get(session!, 'readiness'), 'review readiness');
  check(string(get(ready, 'status')) === 'ready' && string(get(ready, 'evidenceKind')) === 'agent_attested_current_attempt'
    && int(get(ready, 'attemptRevision')) === BigInt(item.jobRevision) - 1n, 'verified live review is required');
  check(!tx.history.some(event => string(get(event, 'applicationId')) === item.jobId
    && ['status', 'event'].some(key => ['completed', 'applied', 'submitted', 'confirmed_submitted'].includes(string(get(event, key)) ?? ''))),
  'application history already shows submission');
  const preflight = await preflightJobRecord(job, tx.profile, tx.resumes, tx.files, tx.facts, tx.requests, tx.jobs);
  const reviewedInputs = reviewedInputsFingerprint(tx.jobs, tx.resumes);
  check(get(preflight, 'ready') === true && reviewedInputs !== null
    && reviewedInputs === string(get(session!, 'reviewedInputsFingerprint')), 'the reviewed résumé or confirmed facts are no longer verified');
  return { ...item, workspaceFingerprint: revision([
    string(get(job, 'normalizedUrl')), int(get(ready, 'attemptRevision'))?.toString(),
    int(get(ready, 'observationRevision'))?.toString(), string(get(ready, 'controlSetFingerprint')), reviewedInputs,
  ]) };
}

export class LiveSubmissionService {
  constructor(private readonly repository: ClaimRepository, private readonly ledger: SubmissionLedger,
    private readonly now = Date.now, private readonly browser?: VerifiedSubmissionBrowser) {}

  status() {
    return this.repository.claimTransaction(async tx => ({ enabled: liveSubmissionEnabled(tx.profile) }));
  }

  fingerprint(input: unknown) {
    const hasBrowserProof = typeof input === 'object' && input !== null && Object.hasOwn(input, 'browserProof');
    const packet = fields(input, hasBrowserProof
      ? ['jobId', 'jobRevision', 'observation', 'browserProof'] : ['jobId', 'jobRevision', 'observation']);
    const { jobId, jobRevision } = readJobRevision(packet);
    const observation = canonicalSubmissionObservation(packet.observation);
    return this.repository.claimTransaction(async tx => {
      profileRevision(tx);
      const job = requireAgentSubmittableReview(tx, { jobId, jobRevision });
      if (this.browser) check((packet.observation as Record<string, unknown>).destination === string(get(job, 'normalizedUrl')),
        'the browser must be on this exact saved posting');
      if (hasBrowserProof) verifyBrowserFingerprint(packet, job, { jobId, jobRevision }, observation, this.now());
      const key = await this.fingerprintKey(true);
      return { reviewFingerprint: privateSubmissionFingerprint(observation, key, jobId, jobRevision) };
    });
  }

  private async fingerprintKey(create = false): Promise<string> {
    const name = 'review-fingerprint-key';
    const stored = await this.ledger.read(name) as { key?: unknown } | null;
    if (stored === null && create) {
      const key = opaque();
      await this.ledger.write(name, { key });
      return key;
    }
    if (!opaqueId(stored?.key)) throw new JobsError('a private browser review fingerprint is required');
    return stored.key;
  }

  private verifyFingerprint({ reviewFingerprint, jobId, jobRevision }: Item, key: string) {
    check(matchesSubmissionFingerprint(reviewFingerprint, key, jobId, jobRevision), 'browser review fingerprint does not match this job');
  }

  preview(input: unknown, approvedId?: string) {
    const { jobs } = fields(input, ['jobs']);
    check(Array.isArray(jobs) && jobs.length >= 1 && jobs.length <= 10, 'select one to ten reviewed jobs');
    const items = (jobs as unknown[]).map(readItem);
    check(new Set(items.map(item => item.jobId)).size === items.length, 'reviewed jobs must be unique');
    return this.repository.claimTransaction(async tx => {
      const profile = profileRevision(tx);
      const key = await this.fingerprintKey();
      const bound: Bound[] = [];
      for (const item of items) {
        this.verifyFingerprint(item, key);
        recoverableBlocks(tx, item, await this.ledger.read(liveSubmissionJobKey(item.jobId)));
        bound.push(await bind(tx, item));
      }
      const previewId = revision({ profile, items: bound });
      if (approvedId === undefined) return { status: 'awaiting_approval', previewId, jobs: items.map(item => item.jobId) };
      check(approvedId === previewId, 'submission preview changed; request a fresh approval');
      const approvalId = opaque(), expiresAt = this.now() + approvalLifetimeMs;
      const approval: Approval = { expiresAt, profileRevision: profile, items: bound };
      await this.ledger.write(`approval-${approvalId}`, approval);
      return { status: 'approved', approvalId, expiresAt: new Date(expiresAt).toISOString() };
    });
  }

  claim(approvalId: string, input: unknown) {
    return this.claimApproved(approvalId, input, false).then(result => result.issued);
  }

  private claimApproved(approvalId: string, input: unknown, browserOwned: boolean) {
    check(opaqueId(approvalId), 'invalid submission approval');
    const item = readItem(input);
    return this.repository.claimTransaction(async tx => {
      const profile = profileRevision(tx);
      const approval = await this.ledger.read(`approval-${approvalId}`) as Approval | null;
      check(approval && approval.profileRevision === profile && Number.isSafeInteger(approval.expiresAt)
        && this.now() < approval.expiresAt && Array.isArray(approval.items), 'submission approval expired or the saved setting changed');
      this.verifyFingerprint(item, await this.fingerprintKey());
      const permitted = approval!.items.find(row => row.jobId === item.jobId);
      check(permitted && JSON.stringify(permitted) === JSON.stringify(await bind(tx, item)), 'the application changed after approval');
      const key = liveSubmissionJobKey(item.jobId), previous = await this.ledger.read(key);
      const previousValidationBlocks = recoverableBlocks(tx, item, previous);
      check(browserOwned || previousValidationBlocks.length === 0, 'validation recovery requires the verified browser');
      for (const other of approval!.items) {
        const active = await this.ledger.read(liveSubmissionJobKey(other.jobId)) as ActionRecord | null;
        check(active?.status !== 'claimed', 'check the previous application outcome before continuing');
      }
      const now = this.now();
      check(now < approval!.expiresAt, 'submission approval expired');
      const cutoff = Math.min(approval!.expiresAt, now + 15_000);
      const useBefore = new Date(cutoff).toISOString();
      const claimId = opaque();
      const targetFingerprint = postingFingerprint(activeJob(tx, item.jobId)!);
      const browserAttempt = browserOwned ? Object.freeze({ ...item, claimId, useBefore, targetFingerprint }) : undefined;
      const action: ActionRecord = { approvalId, claimId, jobRevision: item.jobRevision, status: 'claimed',
        claimedAt: now, targetFingerprint, ...(browserAttempt ? { browserAttempt } : {}),
        ...(previousValidationBlocks.length ? { previousValidationBlocks } : {}) };
      await this.ledger.write(key, action);
      if (this.now() >= cutoff) {
        // The Store lock is still held and no caller has received the claim.
        await this.ledger.write(key, previous);
        throw new JobsError('submission approval expired before the attempt was issued');
      }
      return { issued: { status: 'claimed' as const, claimId, useBefore }, browserAttempt };
    });
  }

  async submitWithVerifiedBrowser(approvalId: string, input: unknown) {
    const browser = this.requireBrowser();
    const { browserAttempt } = await this.claimApproved(approvalId, input, true);
    const attempt = browserAttempt!;
    const dispatched = await dispatchReviewedApplication(browser, attempt, this.now,
      (signal, activate) => this.authorizeBrowserDispatch(attempt, signal, activate));
    if (exactBrowserAttempt(dispatched, attempt) && dispatched?.status === 'validation_blocked') {
      const block = validationBlockFor(dispatched, await this.fingerprintKey());
      if (block) return this.recordValidationBlock(attempt, block);
    }
    const confirmation = exactBrowserAttempt(dispatched, attempt) && dispatched?.status === 'dispatched'
      ? await this.browserConfirmation(browser, attempt) : null;
    return this.recordBrowserOutcome(attempt, confirmation);
  }

  private authorizeBrowserDispatch(attempt: BrowserSubmissionAttempt, signal: AbortSignal,
    activate: Parameters<BrowserDispatchGate>[0]) {
    return this.repository.claimTransaction(async tx => {
      const action = await this.ledger.read(liveSubmissionJobKey(attempt.jobId)) as ActionRecord | null;
      check(action?.status === 'claimed' && exactBrowserAttempt(action.browserAttempt ?? null, attempt),
        'the browser attempt is no longer current');
      const approval = await this.ledger.read(`approval-${action!.approvalId}`) as Approval | null;
      check(approval?.profileRevision === profileRevision(tx), 'the saved submission setting changed');
      const permitted = approval!.items.find(item => item.jobId === attempt.jobId);
      const current = await bind(tx, { jobId: attempt.jobId, jobRevision: attempt.jobRevision,
        reviewFingerprint: attempt.reviewFingerprint });
      check(JSON.stringify(permitted) === JSON.stringify(current), 'the application changed after approval');
      if (signal.aborted) return null;
      return callSubmissionBrowser(activate, Date.parse(attempt.useBefore) - this.now(), signal);
    });
  }

  async verifyBrowserSubmission(jobId: string) {
    safeId(jobId);
    const browser = this.requireBrowser();
    const action = await this.repository.claimTransaction(async () => {
      const stored = await this.ledger.read(liveSubmissionJobKey(jobId)) as ActionRecord | null;
      if (!stored?.browserAttempt || stored.browserAttempt.jobId !== jobId || stored.status === 'validation_blocked')
        throw new JobsError('no matching browser submission attempt');
      return stored;
    });
    const attempt = Object.freeze(action.browserAttempt!);
    const confirmation = action.status === 'confirmed' && typeof action.confirmation === 'string'
      ? action.confirmation : await this.browserConfirmation(browser, attempt);
    if (confirmation === null) return { status: 'verify_submission_status' as const };
    return this.recordBrowserOutcome(attempt, confirmation);
  }

  private requireBrowser() {
    if (!this.browser) throw new JobsError('the verified submission browser is unavailable');
    return this.browser;
  }

  private async browserConfirmation(browser: VerifiedSubmissionBrowser, attempt: BrowserSubmissionAttempt) {
    const receipt = await callSubmissionBrowser(signal => browser.confirmation(attempt, signal));
    return exactBrowserAttempt(receipt, attempt) && receipt && fingerprint(receipt.confirmation) ? receipt.confirmation : null;
  }

  private recordBrowserOutcome(attempt: BrowserSubmissionAttempt, confirmation: string | null) {
    return this.recordOutcome({ jobId: attempt.jobId, claimId: attempt.claimId,
      status: confirmation === null ? 'uncertain' : 'confirmed', confirmation }, undefined, true);
  }

  private recordValidationBlock(attempt: BrowserSubmissionAttempt, validationBlock: ValidationBlock) {
    return this.repository.claimTransaction(async () => {
      const key = liveSubmissionJobKey(attempt.jobId);
      const action = await this.ledger.read(key) as ActionRecord | null;
      if (action?.status !== 'claimed' || !exactBrowserAttempt(action.browserAttempt ?? null, attempt))
        throw new JobsError('submission attempt does not match');
      const result = validationRecovery(validationBlock, action.previousValidationBlocks ?? []);
      await this.ledger.write(key, { ...action, status: 'validation_blocked', validationBlock });
      return result;
    });
  }

  async trackSend(fixture: NormalHandoffFixture, input: unknown) {
    const retained = fixture.browser === 'retained';
    const packet = fields(input, retained ? ['jobId', 'jobRevision', 'attachment']
      : ['jobId', 'jobRevision', 'observation', 'attachment']);
    const { jobId, jobRevision } = readJobRevision(packet);
    const posting = fixture.origin + '/jobs/' + jobId;
    const supplied = retained
      ? fields(packet.attachment, ['resumeId', 'resumeRevision', 'digest'])
      : fields(packet.attachment, ['resumeId', 'resumeRevision', 'digest', 'acceptance']);
    const result = await this.repository.claimTransaction(async tx => {
      const job = requireAgentSubmittableReview(tx, { jobId, jobRevision });
      check(matchesNormalHandoffPosting(fixture, jobId, string(get(job, 'url')), string(get(job, 'ats'))),
        'the fictional job does not match the portal');
      const policy = await normalTrackPolicy(this.ledger);
      requireNormalTrack(policy, tx.jobs, job);
      const key = liveSubmissionJobKey(jobId);
      check(await this.ledger.read(key) === null, 'verify submission status before another attempt');
      if (await hasUnresolvedFixtureAutoSend(this.ledger, policy)) return { status: 'verify_previous' as const };
      const review = policy.normalReviews?.find(item => item.jobId === jobId && item.jobRevision === jobRevision
        && item.attemptRevision === String(BigInt(jobRevision) - 1n) && item.origin === fixture.origin);
      if (!review) throw new JobsError('the exact browser review was not retained for this handoff');
      const proof = await fixture.request('review', review).catch(() => null);
      check(proof, 'the exact browser review is unavailable');
      const reviewed = fields(proof, ['observation', 'acceptance']);
      const observation = reviewed.observation;
      const serialized = canonicalFixtureSubmissionObservation(observation, posting);
      check(retained || (supplied.acceptance === reviewed.acceptance
        && canonicalFixtureSubmissionObservation(packet.observation, posting) === serialized), 'the browser review or accepted attachment changed');
      const attachment = { ...supplied, acceptance: reviewed.acceptance } as Record<string, unknown>;
      check(opaqueId(attachment.acceptance) && fingerprint(attachment.digest), 'the fictional attachment changed');
      await bind(tx, { jobId, jobRevision,
        reviewFingerprint: privateSubmissionFingerprint(serialized, await this.fingerprintKey(true), jobId, jobRevision) });
      const selected = object(get(activeApplicationRun(tx.jobs)!, 'selection'), 'application résumé selection');
      const resumeId = string(get(selected, 'resumeId'))!;
      const resume = object(get(object(get(tx.resumes, 'resumes'), 'resumes'), resumeId), 'managed résumé');
      check(resumeId === attachment.resumeId && int(get(resume, 'revision'))?.toString() === String(attachment.resumeRevision)
        && 'sha256:' + string(get(resume, 'digest')) === attachment.digest, 'the accepted résumé no longer matches the reviewed selection');
      const attempt = opaque();
      const record: ActionRecord = { approvalId: attempt, claimId: attempt, jobRevision, status: 'claimed',
        normalFixture: fixture.origin, attachmentDigest: String(attachment.digest), targetFingerprint: postingFingerprint(job) };
      await rememberNormalTrackJob(this.ledger, policy, jobId);
      await this.ledger.write(key, record);
      // Hold the canonical Store lock across the trusted browser recheck and activation.
      const observed = await fixture.request('activate', { jobId, attempt, observation, review,
        attachment, deadline: this.now() + 7_000 }).catch(() => null) as { status?: unknown; confirmation?: unknown } | null;
      if (observed?.status === 'not_sent') {
        await this.ledger.write(key, null);
        return { status: 'stopped' as const, reason: 'review_changed' };
      }
      if (observed?.status === 'confirmed' && fingerprint(observed.confirmation)
        && await this.normalConfirmation(fixture, jobId, record) === observed.confirmation)
        return { status: 'accepted' as const, attempt, confirmation: String(observed.confirmation) };
      await this.ledger.write(key, { ...record, status: 'uncertain' });
      return { status: 'verify_submission_status' as const };
    });
    if (result.status !== 'accepted') return result;
    return this.recordOutcome({ jobId, claimId: result.attempt, status: 'confirmed', confirmation: result.confirmation }, fixture.origin);
  }

  private async normalConfirmation(fixture: NormalHandoffFixture, jobId: string, record: ActionRecord) {
    const proof = await fixture.request('verify', { jobId, attempt: record.claimId }).catch(() => null) as {
      jobId?: string; attempt?: string; confirmation?: string; attachmentDigest?: string;
    } | null;
    return proof?.jobId === jobId && proof.attempt === record.claimId && proof.attachmentDigest === record.attachmentDigest
      && fingerprint(proof.confirmation) ? proof.confirmation : null;
  }

  async trackVerify(fixture: NormalHandoffFixture, id: string) {
    const jobId = safeId(id);
    const record = await this.repository.claimTransaction(async () => {
      const action = await this.ledger.read(liveSubmissionJobKey(jobId)) as ActionRecord | null;
      check(action?.normalFixture === fixture.origin, 'no matching fictional submission attempt');
      return action!;
    });
    const confirmation = record.status === 'confirmed' && typeof record.confirmation === 'string' && fingerprint(record.confirmation)
      ? record.confirmation : await this.normalConfirmation(fixture, jobId, record);
    if (!confirmation) return { status: 'verify_submission_status' };
    return this.recordOutcome({ jobId, claimId: record.claimId, status: 'confirmed', confirmation }, fixture.origin);
  }

  outcome(input: unknown) {
    return this.recordOutcome(input);
  }

  private recordOutcome(input: unknown, normalFixture?: string, browserOwned = false) {
    const { jobId: rawId, claimId, status, confirmation } = fields(input, ['jobId', 'claimId', 'status', 'confirmation']);
    const jobId = safeId(typeof rawId === 'string' ? rawId : null);
    check(opaqueId(claimId) && (status === 'confirmed' ? fingerprint(confirmation)
      : status === 'uncertain' && confirmation === null), 'a valid attempt and portal confirmation status are required');
    return this.repository.claimTransaction(async tx => {
      const key = liveSubmissionJobKey(jobId);
      const prior = await this.ledger.read(key) as ActionRecord | null;
      check(prior?.claimId === claimId, 'submission attempt does not match');
      check(prior!.normalFixture === normalFixture, 'the fictional attempt requires independent portal verification');
      check(!!prior!.browserAttempt === browserOwned, 'this attempt requires its verified browser outcome');
      check(prior!.status !== 'validation_blocked', 'the browser verified this attempt stopped before delivery');
      const record: ActionRecord = prior!.status === 'confirmed' ? prior! : {
        ...prior!, status: status as 'confirmed' | 'uncertain',
        ...(typeof confirmation === 'string' ? { confirmation } : {}),
      };
      check(status !== 'confirmed' || record.confirmation === confirmation, 'the verified receipt cannot change');
      if (prior!.status !== 'confirmed') await this.ledger.write(key, record);
      if (record.status !== 'confirmed') return { status: 'verify_submission_status' };

      const job = activeJob(tx, jobId);
      if (job === null) return receipt(jobId, record, false);
      const current = int(get(job, 'revision'));
      const alreadyApplied = string(get(job, 'status')) === 'applied';
      if (current?.toString() !== record.jobRevision
        || string(get(job, 'status')) !== 'awaiting_review') {
        return receipt(jobId, record, alreadyApplied);
      }
      requireJobUnclaimed(tx.coordinator, jobId);
      await saveApplied(tx, jobId, job, this.now());
      return receipt(jobId, record, true);
    });
  }

  inspect(jobId: string) {
    safeId(jobId);
    return this.repository.claimTransaction(async tx => {
      const action = await this.ledger.read(liveSubmissionJobKey(jobId));
      const job = activeJob(tx, jobId);
      return projectSubmissionOutcome(jobId, action, job !== null && string(get(job, 'status')) === 'applied', job ?? undefined)
        ?? { status: 'no_agent_attempt' };
    });
  }

  reconcileBrowserRecovery(input: unknown) {
    const packet = fields(input, ['jobId', 'jobRevision', 'observation']);
    const { jobId, jobRevision } = readJobRevision(packet);
    return this.repository.claimTransaction(async tx => {
      const job = activeJob(tx, jobId);
      if (job === null || string(get(job, 'ats')) !== 'greenhouse')
        throw new JobsError('the exact Greenhouse job is required');
      requireJobUnclaimed(tx.coordinator, jobId);
      return recordGreenhouseRecovery(tx, this.ledger, { jobId, jobRevision, job,
        targetFingerprint: postingFingerprint(job) }, packet.observation, this.now());
    });
  }

  confirmedReceiptForTransfer(jobId: string): Promise<ReconciledReceipt> {
    safeId(jobId);
    return this.repository.claimTransaction(async tx => {
      const action = await this.ledger.read(liveSubmissionJobKey(jobId)) as ActionRecord | ReconciledReceipt | null;
      const job = activeJob(tx, jobId);
      if (job === null || action?.status !== 'confirmed') throw new JobsError('source has no confirmed submission for this job');
      const targetFingerprint = postingFingerprint(job);
      if (action.targetFingerprint === undefined) {
        // Older receipts predate the posting binding. Only the original applied revision is safe to transfer.
        check('jobRevision' in action && /^[1-9][0-9]{0,29}$/.test(action.jobRevision) && string(get(job, 'status')) === 'applied'
          && int(get(job, 'revision')) === BigInt(action.jobRevision) + 1n, 'source posting cannot be verified');
      } else check(action.targetFingerprint === targetFingerprint, 'source posting changed after submission');
      const result = projectSubmissionOutcome(jobId, action, true);
      if (result?.status !== 'confirmed_submitted') throw new JobsError('source has no confirmed submission for this job');
      return { status: 'confirmed', receiptId: result.receiptId, targetFingerprint };
    });
  }

  async reconcileFrom(source: Pick<LiveSubmissionService, 'confirmedReceiptForTransfer'>, jobId: string, expectedRevision: string) {
    safeId(jobId);
    check(/^[1-9][0-9]{0,29}$/.test(expectedRevision), 'an exact destination job revision is required');
    const expected = BigInt(expectedRevision), incoming = await source.confirmedReceiptForTransfer(jobId);
    return this.repository.claimTransaction(async tx => {
      const job = activeJob(tx, jobId);
      if (job === null || postingFingerprint(job) !== incoming.targetFingerprint) throw new JobsError('destination posting does not match the receipt');
      requireJobUnclaimed(tx.coordinator, jobId);
      const key = liveSubmissionJobKey(jobId);
      const stored = await this.ledger.read(key);
      const prior = projectSubmissionOutcome(jobId, stored, false);
      check(prior === null || prior.status === 'confirmed_submitted' && prior.receiptId === incoming.receiptId,
        'destination already has a different submission attempt');
      const current = int(get(job, 'revision')), status = string(get(job, 'status'));
      if (prior !== null && status === 'applied' && (current === expected || current === expected + 1n)) {
        return receipt(jobId, incoming, true);
      }
      check(current === expected, 'destination job revision conflict');
      check(status !== 'in_progress' && (status !== 'closed' || string(get(job, 'closedOutcome')) === 'duplicate'),
        'destination job is unavailable for reconciliation');
      if (prior === null) await this.ledger.write(key, incoming);
      if (status !== 'applied') await saveApplied(tx, jobId, job, this.now());
      return receipt(jobId, incoming, true);
    });
  }
}
