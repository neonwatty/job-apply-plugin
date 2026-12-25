import { mergeOutcome, requireRetryReason, requireRetrySource, retryReview,
  type ActionRecord, type RetryBinding } from './submission-retry.js';
import { createHash, randomBytes } from 'node:crypto';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { safeId, validateJob } from '../contracts/workspace/jobs.js';
import { liveSubmissionEnabled } from '../contracts/workspace/submission-preference.js';
import { get, int, integer, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import type { ClaimRepository, ClaimTransaction } from './claims.js';
import { preflightJobRecord, reviewedInputsFingerprint } from './job-preflight.js';
import { canonicalFixtureSubmissionObservation, canonicalSubmissionObservation, isSubmissionFingerprint, matchesSubmissionFingerprint,
  privateSubmissionFingerprint } from './submission-fingerprint.js';
import { matchesNormalHandoffPosting, type NormalHandoffFixture } from './normal-handoff-fixture.js';
import { normalTrackPolicy, rememberNormalTrackJob, requireNormalTrack } from './normal-handoff-track-policy.js';
import { hasUnresolvedFixtureAutoSend, liveSubmissionJobKey } from './fixture-auto-send-hold.js';
import { activeApplicationRun } from '../contracts/workspace/application-runs.js';

type JobRevision = { jobId: string; jobRevision: string };
type Item = JobRevision & { reviewFingerprint: string };
type Bound = Item & { workspaceFingerprint: string };
type Approval = { expiresAt: number; profileRevision: string; items: Bound[]; retry?: RetryBinding };
type ReconciledReceipt = { status: 'confirmed'; receiptId: string; targetFingerprint: string };
export interface SubmissionLedger {
  read(key: string): Promise<unknown>;
  write(key: string, value: unknown): Promise<void>;
}
const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const revision = (value: unknown) => `sha256:${sha(JSON.stringify(value))}`;
const opaque = () => randomBytes(32).toString('hex');
const fingerprint = (value: unknown) => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const opaqueId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export { liveSubmissionJobKey } from './fixture-auto-send-hold.js';
const check = (condition: unknown, reason: string) => { if (!condition) throw new JobsError(reason); };

function receipt(jobId: string, action: ActionRecord | ReconciledReceipt, storeUpdated: boolean) {
  const receiptId = 'receiptId' in action ? action.receiptId : `receipt:${sha(`${jobId}:${action.confirmedClaimId ?? action.claimId}`)}`;
  return { status: 'confirmed_submitted' as const, evidence: 'agent_observed_portal_confirmation' as const,
    receiptId, storeUpdated, ...('previous' in action && action.previous ? { retryAttempted:true } : {}) };
}

export function projectSubmissionOutcome(jobId: string, value: unknown, applied: boolean) {
  const action = value as ActionRecord | ReconciledReceipt | null | undefined;
  if (!action) return null;
  if (action.status !== 'confirmed') return { status: 'verify_submission_status' as const,
    ...(action.previous ? { retryAttempted:true } : {}) };
  check('receiptId' in action ? /^receipt:[a-f0-9]{64}$/.test(action.receiptId) && fingerprint(action.targetFingerprint)
    : opaqueId(action.claimId) && fingerprint(action.confirmation), 'submission ledger is invalid');
  return receipt(jobId, action, applied);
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

async function saveApplied(tx: ClaimTransaction, id: string, job: NonNullable<ReturnType<typeof activeJob>>, now: number) {
  const at = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  set(job, 'status', text('applied'));
  set(job, 'closedOutcome', null);
  set(job, 'revision', integer(int(get(job, 'revision'))! + 1n));
  set(job, 'updatedAt', text(at));
  set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', text(at));
  validateJob(id, job);
  await tx.saveJobs(tx.jobs);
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
    private readonly now = Date.now) {}

  status() {
    return this.repository.claimTransaction(async tx => ({ enabled: liveSubmissionEnabled(tx.profile) }));
  }

  fingerprint(input: unknown) {
    const packet = fields(input, ['jobId', 'jobRevision', 'observation']);
    const { jobId, jobRevision } = readJobRevision(packet);
    const observation = canonicalSubmissionObservation(packet.observation);
    return this.repository.claimTransaction(async tx => {
      profileRevision(tx);
      requireAgentSubmittableReview(tx, { jobId, jobRevision });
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
        check(await this.ledger.read(liveSubmissionJobKey(item.jobId)) === null, 'verify submission status before another attempt');
        bound.push(await bind(tx, item));
      }
      const previewId = revision({ profile, items: bound });
      if (approvedId === undefined) return { status: 'awaiting_approval', previewId, jobs: items.map(item => item.jobId) };
      check(approvedId === previewId, 'submission preview changed; request a fresh approval');
      const approvalId = opaque(), expiresAt = this.now() + 300_000;
      const approval: Approval = { expiresAt, profileRevision: profile, items: bound };
      await this.ledger.write(`approval-${approvalId}`, approval);
      return { status: 'approved', approvalId, expiresAt: new Date(expiresAt).toISOString() };
    });
  }

  private async retrySource(tx: ClaimTransaction, target: JobRevision) {
    const job = requireAgentSubmittableReview(tx, target);
    const first = await this.ledger.read(liveSubmissionJobKey(target.jobId)) as ActionRecord | null;
    if (!first || !opaqueId(first.approvalId)) throw new JobsError('no matching prior attempt');
    const original = await this.ledger.read(`approval-${first.approvalId}`) as Approval | null;
    if (!original || original.retry || !Array.isArray(original.items)) throw new JobsError('prior approval unavailable');
    requireRetrySource(first, target.jobRevision, postingFingerprint(job), this.now(), original.expiresAt);
    for (const other of original.items) {
      if (other.jobId === target.jobId) continue;
      const active = await this.ledger.read(liveSubmissionJobKey(other.jobId)) as ActionRecord | null;
      check(active?.status !== 'claimed', 'check the previous application outcome before continuing');
    }
    const item = original.items.find(row => row.jobId === target.jobId);
    if (!item || item.jobRevision !== target.jobRevision || !isSubmissionFingerprint(item.reviewFingerprint))
      throw new JobsError('prior review unavailable');
    this.verifyFingerprint(item, await this.fingerprintKey());
    const workspace = await bind(tx, { ...target, reviewFingerprint: item.reviewFingerprint });
    check(workspace.workspaceFingerprint === item.workspaceFingerprint, 'prior workspace changed');
    return { first, workspace };
  }

  retry(input: unknown, approvedId?: string, acceptDuplicateRisk = false) {
    const packet = fields(input, ['jobId', 'jobRevision', 'observation', 'correctionId', 'reason', 'evidence']);
    const target = readJobRevision(packet);
    const { reason, evidence } = packet;
    if (typeof evidence !== 'string' || !fingerprint(evidence)) throw new JobsError('interruption evidence is required');
    return this.repository.claimTransaction(async tx => {
      const profile = profileRevision(tx);
      requireRetryReason(reason, tx);
      const { first, workspace } = await this.retrySource(tx, target);
      const reviewFingerprint = retryReview(tx, target, await this.fingerprintKey(), workspace.reviewFingerprint,
        reason, packet.observation, packet.correctionId);
      const retry: RetryBinding = { claimId:first.claimId, priorApproval:first.approvalId,
        reason, evidence, priorReview:workspace.reviewFingerprint };
      const items = [{ ...workspace, reviewFingerprint }];
      const previewId = revision({ profile, items, retry });
      const risk = reason === 'captcha_interrupted';
      if (approvedId === undefined) return { status:'awaiting_retry_approval', previewId, jobId:target.jobId,
        reason, duplicateRisk:risk, reviewFingerprint };
      check(approvedId === previewId, 'retry preview changed');
      check(risk === acceptDuplicateRisk, 'interrupted CAPTCHA requires explicit duplicate-risk approval');
      const approvalId = opaque(), expiresAt = this.now() + 300_000;
      const approval: Approval = { profileRevision:profile, items, retry, expiresAt };
      await this.ledger.write(`approval-${approvalId}`, approval);
      return { status:'approved', approvalId, expiresAt:new Date(expiresAt).toISOString() };
    });
  }

  claim(approvalId: string, input: unknown) {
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
      const key = liveSubmissionJobKey(item.jobId);
      const retry = approval!.retry;
      let previous: ActionRecord | undefined;
      if (retry) {
        requireRetryReason(retry.reason, tx);
        const { first, workspace } = await this.retrySource(tx, { jobId:item.jobId, jobRevision:item.jobRevision });
        check(approval!.items.length === 1 && first.claimId === retry.claimId && first.approvalId === retry.priorApproval
          && fingerprint(retry.evidence) && workspace.reviewFingerprint === retry.priorReview, 'retry source changed');
        previous = first;
      } else check(await this.ledger.read(key) === null, 'verify submission status before another attempt');
      for (const other of approval!.items) {
        const active = await this.ledger.read(liveSubmissionJobKey(other.jobId)) as ActionRecord | null;
        check(active?.status !== 'claimed', 'check the previous application outcome before continuing');
      }
      const now = this.now();
      check(now < approval!.expiresAt, 'submission approval expired');
      const useBefore = Math.min(approval!.expiresAt, now + 15_000);
      const claimId = opaque();
      const action: ActionRecord = { approvalId, claimId, jobRevision: item.jobRevision, status: 'claimed',
        targetFingerprint: postingFingerprint(activeJob(tx, item.jobId)!), useBefore,
        ...(previous && retry ? { previous, retry } : {}) };
      await this.ledger.write(key, action);
      if (this.now() >= useBefore) {
        // The Store lock is still held and no caller has received the claim.
        await this.ledger.write(key, previous ?? null);
        throw new JobsError('submission approval expired before the attempt was issued');
      }
      return { status: 'claimed', claimId, useBefore: new Date(useBefore).toISOString() };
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

  private recordOutcome(input: unknown, normalFixture?: string) {
    const { jobId: rawId, claimId, status, confirmation } = fields(input, ['jobId', 'claimId', 'status', 'confirmation']);
    const jobId = safeId(typeof rawId === 'string' ? rawId : null);
    check(opaqueId(claimId) && (status === 'confirmed' ? fingerprint(confirmation)
      : status === 'uncertain' && confirmation === null), 'a valid attempt and portal confirmation status are required');
    return this.repository.claimTransaction(async tx => {
      const key = liveSubmissionJobKey(jobId);
      const prior = await this.ledger.read(key) as ActionRecord | null;
      if (!prior || !opaqueId(claimId)) throw new JobsError('submission attempt does not match');
      check(prior.normalFixture === normalFixture, 'the fictional attempt requires independent portal verification');
      const record = mergeOutcome(prior, claimId, typeof confirmation === 'string' ? confirmation : null);
      if (record !== prior) await this.ledger.write(key, record);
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
      return projectSubmissionOutcome(jobId, action, job !== null && string(get(job, 'status')) === 'applied')
        ?? { status: 'no_agent_attempt' };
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
