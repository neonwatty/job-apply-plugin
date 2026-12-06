import { randomBytes } from 'node:crypto';
import { lstat, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanup, prepare, transition } from './coordinator.js';
import { canonical, readJson, ReplayError } from './contracts.js';
import { approveSubmissionBatch, executeSubmissionBatch, previewSubmissionBatch, stopSubmissionBatch, submissionBatchStatus, } from './submission-batch.js';
import { labApprovalEnabled, requireIsolatedPath, requireLoopbackOrigin, requirePrivateDirectory, runsRoot, submissionFixture, submissionMode, submissionScenario, withQaLock } from './submission-boundary.js';
import { submissionJob, submissionJobs } from './submission-jobs.js';
import { openTrackAutoStore } from './track-auto-store.js';
function fields(input, keys) {
    if (typeof input !== 'object' || input === null || Array.isArray(input)
        || Object.keys(input).length !== keys.length || keys.some(key => !Object.hasOwn(input, key))) {
        throw new ReplayError('Invalid submission lab request.');
    }
    return input;
}
async function readSession(path) {
    try {
        await lstat(path);
    }
    catch (error) {
        if (error.code === 'ENOENT')
            return null;
        throw error;
    }
    return await readJson(path, 'The submission lab session is unavailable.');
}
async function saveLabState(path, value) {
    const temporary = `${path}.${randomBytes(16).toString('hex')}.tmp`;
    try {
        await writeFile(temporary, canonical(value), { mode: 0o600, flag: 'wx', flush: true });
        await rename(temporary, path);
    }
    finally {
        await unlink(temporary).catch(() => { });
    }
}
async function startSession(path, input, trackStore, previous = null) {
    const { jobIds } = fields(input, ['jobIds']);
    if (!Array.isArray(jobIds) || jobIds.length < 1
        || jobIds.length > 3 || new Set(jobIds).size !== jobIds.length || jobIds.some(id => typeof id !== 'string')) {
        throw new ReplayError('Choose one to three distinct fictional jobs.');
    }
    const jobs = jobIds.map(id => submissionJob(id));
    if (trackStore && (await trackStore.view()).jobs.some(entry => jobIds.includes(entry.jobId)))
        throw new ReplayError('A selected job already has a Track Auto-submit run.');
    const runs = [];
    try {
        for (const job of jobs) {
            const result = await prepare(submissionFixture, submissionScenario, trackStore ? 'review_only' : submissionMode, job.jobId, true, trackStore !== undefined);
            const url = new URL(String(result.url)).origin;
            requireLoopbackOrigin(url);
            const run = { runId: String(result.runId), jobId: job.jobId, url, reviewed: false };
            runs.push(run);
            await transition(run.runId, 'started');
            if (trackStore)
                await trackStore.add({ runId: run.runId, jobId: run.jobId, origin: run.url });
        }
        const session = { runs: [...(previous?.runs ?? []), ...runs], ...(trackStore ? { trackAuto: true } : {}) };
        await saveLabState(path, session);
        return session;
    }
    catch (error) {
        await Promise.allSettled(runs.map(run => cleanup(run.runId)));
        throw error;
    }
}
function sessionView(session) {
    return session && {
        ...(session.trackAuto ? { trackAuto: true } : {}),
        runs: session.runs.map(run => ({ ...run, ...submissionJob(run.jobId) })),
    };
}
export async function companionLab(action, input) {
    const requested = runsRoot();
    if (!process.env.JOB_APPLY_QA_RUNS_ROOT || process.platform === 'win32')
        throw new ReplayError('The submission lab is unavailable.');
    const root = await realpath(requested);
    if (root !== requested)
        throw new ReplayError('The submission lab is unavailable.');
    await requireIsolatedPath(root);
    await requirePrivateDirectory(root);
    const path = join(root, 'lab-session.json');
    if (action === 'load') {
        fields(input, []);
        const session = await readSession(path);
        const report = session?.batch ? await submissionBatchStatus(session.batch.batchId) : null;
        const trackStore = await withQaLock(join(root, '.lab.lock'), () => openTrackAutoStore(root, true));
        return { approvalEnabled: await labApprovalEnabled(root), jobs: submissionJobs(), session: sessionView(session), report,
            trackAuto: await trackStore.view() };
    }
    if (action === 'execute' || action === 'stop') {
        const { batchId } = fields(input, ['batchId']);
        const session = await readSession(path);
        if (typeof batchId !== 'string' || session?.batch?.batchId !== batchId) {
            throw new ReplayError('The batch selection changed. Refresh the lab.');
        }
        return action === 'execute' && await labApprovalEnabled(root) ? executeSubmissionBatch(batchId) : stopSubmissionBatch(batchId);
    }
    return withQaLock(join(root, '.lab.lock'), async () => {
        const session = await readSession(path);
        if (action === 'set-approval') {
            const { enabled } = fields(input, ['enabled']);
            if (typeof enabled !== 'boolean')
                throw new ReplayError('Choose on or off for Submit after approval.');
            const report = !enabled && session?.batch ? await stopSubmissionBatch(session.batch.batchId) : null;
            await saveLabState(join(root, 'lab-mode.json'), enabled);
            return { approvalEnabled: enabled, report };
        }
        if (action === 'set-track-auto') {
            const { enabled, trackIds, expectedGeneration } = fields(input, ['enabled', 'trackIds', 'expectedGeneration']);
            if (typeof enabled !== 'boolean' || !Array.isArray(trackIds) || new Set(trackIds).size !== trackIds.length
                || trackIds.some(id => typeof id !== 'string') || typeof expectedGeneration !== 'number' || !Number.isSafeInteger(expectedGeneration))
                throw new ReplayError('Invalid Track Auto-submit settings.');
            const store = await openTrackAutoStore(root, true);
            await store.settings(enabled, trackIds, expectedGeneration);
            return store.view();
        }
        if (action === 'start-track-auto') {
            if (session && !session.trackAuto)
                throw new ReplayError('End the current lab session before switching modes.');
            const store = await openTrackAutoStore(root, true);
            return sessionView(await startSession(path, input, store, session));
        }
        if (action === 'start') {
            if (session)
                throw new ReplayError('End the current lab session before starting another.');
            return sessionView(await startSession(path, input));
        }
        if (!session)
            throw new ReplayError('Start a lab session first.');
        if (session.trackAuto && action !== 'end')
            throw new ReplayError('Track Auto-submit uses the fictional browser review.');
        if (action === 'check-reviews') {
            fields(input, []);
            for (const run of session.runs) {
                if (run.reviewed)
                    continue;
                try {
                    await transition(run.runId, 'reviewed');
                    run.reviewed = true;
                }
                catch (error) {
                    if (!(error instanceof ReplayError) || error.message !== 'replay review event not observed')
                        throw error;
                }
            }
            await saveLabState(path, session);
            return sessionView(session);
        }
        if (action === 'end') {
            fields(input, []);
            if (session.batch) {
                await stopSubmissionBatch(session.batch.batchId);
                await submissionBatchStatus(session.batch.batchId);
            }
            if (session.trackAuto)
                await (await openTrackAutoStore(root)).retire(session.runs.map(run => run.runId));
            await Promise.all(session.runs.map(run => cleanup(run.runId)));
            await unlink(path);
            return { ended: true };
        }
        if (!await labApprovalEnabled(root))
            throw new ReplayError('Submit after approval is off. Applications stay at Review.');
        if (action === 'preview') {
            fields(input, []);
            if (session.runs.some(run => !run.reviewed))
                throw new ReplayError('Reach Review on each application, then check the reviews.');
            if (session.batch) {
                const report = await submissionBatchStatus(session.batch.batchId);
                const untouched = report.status === 'stopped' && report.jobs.every(job => job.status === 'stopped');
                if (report.status !== 'awaiting_approval' && !untouched)
                    throw new ReplayError('This session already has a batch outcome.');
            }
            const preview = await previewSubmissionBatch(session.runs.map(run => run.runId), true);
            session.batch = { batchId: preview.batchId, batchRevision: preview.batchRevision };
            await saveLabState(path, session);
            return preview;
        }
        if (action === 'approve') {
            const { batchId, batchRevision, ownerConfirmed } = fields(input, ['batchId', 'batchRevision', 'ownerConfirmed']);
            if (typeof batchId !== 'string' || typeof batchRevision !== 'string' || ownerConfirmed !== true
                || session.batch?.batchId !== batchId || session.batch.batchRevision !== batchRevision) {
                throw new ReplayError('Confirm the exact batch preview to approve it.');
            }
            return approveSubmissionBatch(batchId, batchRevision);
        }
        throw new ReplayError('Unknown submission lab action.');
    });
}
