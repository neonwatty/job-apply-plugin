import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isolatedCompanionRoot } from './workspace_next_browser_support.mjs';
import { trackAutoCompanionBrowser } from './workspace_track_auto_browser_support.mjs';
import { packageNativeLock } from '../scripts/smoke/package_native_lock.mjs';

test('fictional Track Auto-submit browser journeys', { timeout: 240_000 }, async t => {
  const existing = process.env.JOB_WORKSPACE_TEST_ROOT;
  const isolated = existing ? null : await isolatedCompanionRoot();
  const root = existing ?? isolated.root;
  try {
    if (isolated) {
      await packageNativeLock(root);
      await promisify(execFile)('npm', ['run', 'companion:build'], {
        cwd: root, timeout: 120_000, maxBuffer: 2 * 1024 * 1024, env: process.env,
      });
    }
    t.diagnostic(JSON.stringify(await trackAutoCompanionBrowser(root)));
  } finally { await isolated?.cleanup(); }
});
