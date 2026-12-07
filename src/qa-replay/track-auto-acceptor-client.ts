import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ReplayError } from './contracts.js';
import type { AutoRun } from './track-auto-store.js';

export async function startTrackAcceptor(runRoot: string, run: Pick<AutoRun, 'jobId' | 'runId'>) {
  const key = randomBytes(32).toString('hex');
  const child = fork(fileURLToPath(new URL('./track-auto-acceptor.js', import.meta.url)), [runRoot, run.jobId, run.runId], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env: { ...process.env, JOB_APPLY_QA_PORTAL_KEY: key },
  });
  const exited = new Promise<void>(resolve => { child.once('exit', () => resolve()); child.once('error', () => resolve()); });
  const port = await new Promise<number>((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill(); fail(); }, 4000);
    function fail() { clearTimeout(timeout); reject(new ReplayError('Fictional Greenhouse portal is unavailable.')); }
    child.on('error', fail);
    child.once('exit', fail);
    child.once('message', value => {
      clearTimeout(timeout);
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 65535) {
        child.kill();
        fail();
      } else resolve(value);
    });
  });
  return {
    close: async () => { if (child.connected) child.disconnect(); await exited; },
    async request(action: 'upload' | 'submit' | 'verify', fields: Record<string, unknown>, timeout = 2000) {
      const result = await fetch(`http://127.0.0.1:${port}/${action}`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
        headers: { 'Content-Type': 'application/json', 'X-QA-Portal-Key': key },
        body: JSON.stringify({ ...fields, ...run }),
      });
      if (!result.ok) return null;
      return await result.json() as Record<string, unknown>;
    },
  };
}
