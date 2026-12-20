import { lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { awaitTrackProcesses } from '../runtime/qa-replay/track-auto-lifetime.js';
import { runIdentifier, trackOwnerStop } from '../runtime/qa-replay/contracts.js';
import { requireIsolatedPath, requirePrivateDirectory } from '../runtime/qa-replay/submission-boundary.js';

/** Call after ending the disposable Companion owner, before removing its private lab directory. */
export async function stopOwnedTrackFixture(lab) {
  await requirePrivateDirectory(lab);
  await requireIsolatedPath(lab);
  const marker = join(lab, trackOwnerStop);
  await open(marker, 'wx', 0o600).then(handle => handle.close(), async (error) => {
    if (error.code !== 'EEXIST' || !(await lstat(marker)).isFile()) throw error;
  });
  const runs = await readdir(lab, { withFileTypes: true });
  await Promise.all(runs.filter(run => run.isDirectory() && runIdentifier.test(run.name)).map(async (run) => {
    const runRoot = join(lab, run.name);
    await requirePrivateDirectory(runRoot);
    await awaitTrackProcesses(runRoot);
  }));
}
