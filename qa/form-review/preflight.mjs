import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { initializeJobsFixture } from '../../runtime/store/native-jobs-fixture.js';
import { buildNativeLock } from '../../tools/build-native-lock.mjs';

const home = await realpath(await mkdtemp(join(tmpdir(), 'review-home-')));
try {
  const root = join(home, 'store');
  await initializeJobsFixture(root);
  const lock = await buildNativeLock({ outputDirectory: join(home, 'lock') });
  const result = execFileSync(process.execPath, ['runtime/cli/native-jobs.js',
    '--root', root, '--native-lock', lock.artifact, 'profile-inspect'],
  { env: { HOME: home, PATH: '' } });
  const { profile } = JSON.parse(result);
  if (profile.agentModelPreferences !== undefined) throw Error('Unexpected fixture preferences');
  console.log('Disposable Store: application model and effort both host default');
} finally {
  await rm(home, { recursive: true, force: true });
}
