import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { prepareRequiredCompanion } from '../../tests_js/workspace_next_browser_support.mjs';
import { buildReceipt, writeReceipt } from '../test-runner/receipt.mjs';
import { resolveRevision } from '../test-runner/git.mjs';
import { requiredEnvironment } from './required-environment.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const suite = 'node-native-companion';
const [receiptPath] = process.argv.slice(2);
if (!receiptPath || process.argv.length !== 3) {
  throw new Error('usage: run-native-browser.mjs <receipt-path>');
}

const headSha = await resolveRevision(root, 'HEAD');
const host = await requiredEnvironment();
const started = performance.now();
let companion;
try {
  companion = await prepareRequiredCompanion(host.environment, phase => console.log(`[${suite}] ${phase}`));
  console.log(`[${suite}] Disposable Companion ready after ${Math.round(performance.now() - started)} ms`);
  const runner = fileURLToPath(new URL('./run-suite.mjs', import.meta.url));
  const child = spawn(process.execPath, [runner, suite, receiptPath], {
    cwd: root,
    // Only the two Companion suites use this root. The ordinary handoff still assembles its installed artifact.
    env: { ...process.env, JOB_REQUIRED_COMPANION_BUILD_ROOT: companion.root },
    stdio: 'inherit',
  });
  const [code, signal] = await once(child, 'exit');
  if (signal) throw new Error(`Native browser runner exited with ${signal}`);
  process.exitCode = code;
} catch (error) {
  console.error(`[${suite}]`, error);
  const failure = { id: suite, status: 'failed', durationMs: Math.round(performance.now() - started),
    setupFailed: !companion };
  await writeReceipt(root, receiptPath, buildReceipt({ suiteIds: [suite], headSha }, [failure]));
  process.exitCode = 1;
} finally {
  try { await companion?.cleanup(); }
  finally { await host.cleanup(); }
}
