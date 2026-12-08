import { lstat, open, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { withExclusiveFileLock } from '../store/exclusive-file-lock.js';
import { ReplayError, runIdentifier } from './contracts.js';
import { requireIsolatedPath, requirePrivateDirectory, submissionLockProvider } from './submission-boundary.js';
const ownerStop = '.track-fixture-owner-stopping';
const processes = ['replay', 'portal'];
const lease = (root, process) => join(root, `.track-${process}-process.lock`);
async function exists(path) {
    return lstat(path).then(() => true, error => {
        if (error.code === 'ENOENT')
            return false;
        throw error;
    });
}
export async function initializeTrackProcesses(runRoot) {
    for (const process of processes)
        await (await open(lease(runRoot, process), 'wx', 0o600)).close();
}
async function withProcessLease(path, operation) {
    return withExclusiveFileLock(path, operation, {
        provider: await submissionLockProvider(), pathProfile: '3.12', existingOnly: true, signal: AbortSignal.timeout(12_000),
    });
}
export async function withTrackProcess(runRoot, process, serve) {
    const marker = join(dirname(runRoot), ownerStop);
    await withProcessLease(lease(runRoot, process), async () => {
        await requirePrivateDirectory(runRoot);
        if (await exists(marker))
            throw new ReplayError('The fictional fixture owner is stopping.');
        const controller = new AbortController();
        const timer = setInterval(() => {
            void exists(marker).then(stopping => { if (stopping)
                controller.abort(); }, () => controller.abort());
        }, 100);
        try {
            await serve(controller.signal);
        }
        finally {
            clearInterval(timer);
        }
    });
}
export async function awaitTrackProcesses(runRoot) {
    for (const process of processes) {
        const path = lease(runRoot, process);
        if (await exists(path))
            await withProcessLease(path, async () => { });
    }
}
/** Call after ending the disposable Companion owner, before removing its private lab directory. */
export async function stopOwnedTrackFixture(lab) {
    await requirePrivateDirectory(lab);
    await requireIsolatedPath(lab);
    const marker = join(lab, ownerStop);
    await open(marker, 'wx', 0o600).then(handle => handle.close(), async (error) => {
        if (error.code !== 'EEXIST' || !(await lstat(marker)).isFile())
            throw error;
    });
    const runs = await readdir(lab, { withFileTypes: true });
    await Promise.all(runs.filter(run => run.isDirectory() && runIdentifier.test(run.name)).map(async (run) => {
        const runRoot = join(lab, run.name);
        await requirePrivateDirectory(runRoot);
        await awaitTrackProcesses(runRoot);
    }));
}
