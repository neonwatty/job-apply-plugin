import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readdir, realpath, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { canonical, readJson, ReplayError, runIdentifier } from './contracts.js';
import { ManualPermissionDenied, requireIsolatedPath, requirePrivateDirectory, revision, runsRoot, withQaLock } from './submission-boundary.js';
import { submissionJob } from './submission-jobs.js';

const batchIdentifier = /^qa-batch-[a-f0-9]{32}$/;
export const reviewRevisionPattern = /^sha256:[a-f0-9]{64}$/;
const receiptIdentifier = /^receipt:[a-f0-9]{64}$/;
export const batchApprovalDuration = 300_000;

export type BatchItem = { runId: string; jobId: string; reviewRevision: string };
type BatchManifest = { batchId: string; items: BatchItem[] };
type Batch = BatchManifest & { root: string; batchRevision: string };
type BatchApproval = { batchRevision: string; issuedAt: number; expiresAt: number };
export type BatchResult =
  | { status: 'in_progress' | 'submission_uncertain' }
  | { status: 'needs_attention'; reason: 'review_changed' | 'submission_blocked' | 'run_unavailable' }
  | { status: 'confirmed_submitted'; receiptId: string };

async function present(path: string): Promise<boolean> {
  try {
    if (!(await lstat(path)).isFile()) throw new ReplayError('invalid synthetic batch file');
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  const temporary = join(dirname(path), `.batch-${randomBytes(16).toString('hex')}.tmp`);
  try {
    await writeFile(temporary, canonical(value), { mode: 0o600, flag: 'wx', flush: true });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

function validateItems(value: unknown): BatchItem[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) {
    throw new ReplayError('select one to three reviewed synthetic jobs');
  }
  const runs = new Set<string>(), jobs = new Set<string>();
  for (const item of value as BatchItem[]) {
    if (!item || typeof item.runId !== 'string' || !runIdentifier.test(item.runId)
      || typeof item.reviewRevision !== 'string' || !reviewRevisionPattern.test(item.reviewRevision)
      || typeof item.jobId !== 'string' || Object.keys(item).length !== 3) {
      throw new ReplayError('invalid synthetic batch item');
    }
    const { jobId } = submissionJob(item.jobId);
    if (runs.has(item.runId) || jobs.has(jobId)) throw new ReplayError('batch jobs and runs must be unique');
    runs.add(item.runId);
    jobs.add(jobId);
  }
  return value as BatchItem[];
}

export async function createBatch(items: BatchItem[]): Promise<Batch> {
  validateItems(items);
  const batchId = `qa-batch-${randomBytes(16).toString('hex')}`;
  const root = join(await realpath(runsRoot()), batchId);
  await requireIsolatedPath(root);
  await mkdir(root, { mode: 0o700 });
  const manifest = { batchId, items };
  try {
    await writeJson(join(root, 'manifest.json'), manifest);
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
  return { ...manifest, root, batchRevision: revision(manifest) };
}

export async function readBatch(batchId: string, parent?: string): Promise<Batch> {
  if (!batchIdentifier.test(batchId)) throw new ReplayError('invalid synthetic batch identifier');
  const root = join(parent ?? await realpath(runsRoot()), batchId);
  await requirePrivateDirectory(root);
  await requireIsolatedPath(root);
  const value = await readJson(join(root, 'manifest.json'), 'invalid synthetic batch') as BatchManifest;
  if (value?.batchId !== batchId || Object.keys(value).length !== 2) throw new ReplayError('invalid synthetic batch');
  const manifest = { batchId, items: validateItems(value.items) };
  return { ...manifest, root, batchRevision: revision(manifest) };
}

export const isBatchStopped = (batch: Batch) => present(join(batch.root, 'stopped'));

export async function stopBatch(batch: Batch): Promise<void> {
  try {
    await writeFile(join(batch.root, 'stopped'), '', { flag: 'wx', mode: 0o600, flush: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !await isBatchStopped(batch)) throw error;
  }
}

export async function readBatchApproval(batch: Batch): Promise<BatchApproval | null> {
  const path = join(batch.root, 'approval.json');
  if (!await present(path)) return null;
  const value = await readJson(path, 'invalid synthetic batch approval') as BatchApproval;
  if (value?.batchRevision !== batch.batchRevision || Object.keys(value).length !== 3
    || !Number.isSafeInteger(value.issuedAt) || value.issuedAt > Date.now()
    || value.expiresAt !== value.issuedAt + batchApprovalDuration) {
    throw new ReplayError('invalid synthetic batch approval');
  }
  return value;
}

export async function recordBatchApproval(batch: Batch): Promise<BatchApproval> {
  if (await isBatchStopped(batch)) throw new ReplayError('synthetic batch is stopped');
  const existing = await readBatchApproval(batch);
  if (existing) {
    if (Date.now() >= existing.expiresAt) throw new ReplayError('synthetic batch approval expired');
    return existing;
  }
  const issuedAt = Date.now();
  const approval = { batchRevision: batch.batchRevision, issuedAt, expiresAt: issuedAt + batchApprovalDuration };
  await writeJson(join(batch.root, 'approval.json'), approval);
  return approval;
}

export async function requireBatchPermission(batchId: string, runRoot: string, jobId: string, reviewRevision: string) {
  const batch = await readBatch(batchId, dirname(runRoot));
  const item = batch.items.find(candidate => candidate.runId === basename(runRoot));
  const approval = await readBatchApproval(batch);
  if (item?.jobId !== jobId || item.reviewRevision !== reviewRevision || !approval
    || (await readBatchResult(batch, item))?.status !== 'in_progress') {
    throw new ReplayError('synthetic batch permission is unavailable');
  }
  if (await isBatchStopped(batch)) throw new ManualPermissionDenied('batch_stopped');
  if (Date.now() >= approval.expiresAt) throw new ManualPermissionDenied('batch_approval_expired');
  return approval.expiresAt;
}

export async function withBatchAction<T>(batchId: string, runRoot: string, operation: () => Promise<T>): Promise<T> {
  const batch = await readBatch(batchId, dirname(runRoot));
  return withQaLock(join(batch.root, '.batch-action.lock'), operation);
}

export const batchFormRevision = (batchId: string, reviewRevision: string) => revision({ batchId, reviewRevision });

const resultPath = (batch: Batch, item: BatchItem) => join(batch.root, `${item.runId}.json`);

export async function readBatchResult(batch: Batch, item: BatchItem): Promise<BatchResult | null> {
  const path = resultPath(batch, item);
  if (!await present(path)) return null;
  const value = await readJson(path, 'invalid synthetic batch result') as BatchResult;
  if (value?.status === 'confirmed_submitted' && Object.keys(value).length === 2 && receiptIdentifier.test(value.receiptId)) return value;
  if (value?.status === 'needs_attention' && Object.keys(value).length === 2
    && ['review_changed', 'submission_blocked', 'run_unavailable'].includes(value.reason)) return value;
  if ((value?.status === 'submission_uncertain' || value?.status === 'in_progress') && Object.keys(value).length === 1) return value;
  throw new ReplayError('invalid synthetic batch result');
}

export const recordBatchResult = (batch: Batch, item: BatchItem, result: BatchResult) => writeJson(resultPath(batch, item), result);

async function* labBatches(lab: string) {
  for (const entry of await readdir(lab, { withFileTypes: true })) {
    if (!entry.isDirectory() || !batchIdentifier.test(entry.name)
      || !await present(join(lab, entry.name, 'manifest.json'))) continue;
    yield await readBatch(entry.name, lab);
  }
}

const retirementPath = (batch: Batch, item: BatchItem) => join(batch.root, `${item.runId}.retired.json`);
const retirement = (batch: Batch, item: BatchItem) => ({ ...item, batchId: batch.batchId, batchRevision: batch.batchRevision });

export async function retiredBeforeActivation(batch: Batch, item: BatchItem): Promise<boolean> {
  const path = retirementPath(batch, item);
  return await present(path) && canonical(await readJson(path, 'invalid synthetic retirement evidence')) === canonical(retirement(batch, item));
}

/** Called after fencing a run and verifying that its final action was never claimed. */
export async function recordUnactivatedBatchRetirement(lab: string, runId: string, jobId: string): Promise<void> {
  for await (const batch of labBatches(lab)) {
    const item = batch.items.find(candidate => candidate.runId === runId && candidate.jobId === jobId);
    if (item && await readBatchApproval(batch)) await writeJson(retirementPath(batch, item), retirement(batch, item));
  }
}

/** Manual outcomes survive End. An unresolved send fences only its own fictional job. */
export async function manualSubmissionState(lab: string, jobIds: string[], exceptRun?: string) {
  let pending: 'submission_uncertain' | 'in_progress' | null = null;
  for await (const batch of labBatches(lab)) {
    for (const item of batch.items) {
      if (item.runId === exceptRun || !jobIds.includes(item.jobId)) continue;
      const result = await readBatchResult(batch, item);
      if (result?.status === 'confirmed_submitted') return result.status;
      if ((result?.status === 'submission_uncertain' || result?.status === 'in_progress')
        && !await retiredBeforeActivation(batch, item)) {
        if (result.status === 'submission_uncertain' || !pending) pending = result.status;
      }
    }
  }
  return pending;
}

export async function hasManualSubmission(lab: string, jobIds: string[], exceptRun?: string): Promise<boolean> {
  return Boolean(await manualSubmissionState(lab, jobIds, exceptRun));
}

export async function requireNoManualSubmission(lab: string, jobIds: string[]) {
  if (await hasManualSubmission(lab, jobIds))
    throw new ReplayError('A selected job already has a manual submission or an unresolved manual send.');
}
