import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { ReplayError } from './contracts.js';
import { openTrackAutoStore, type AutoRun } from './track-auto-store.js';

type Reply = (value: unknown) => void;
type Result = 'accepted' | 'changed' | 'uncertain';
const nonce = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function trackAutoPortal(runRoot: string, run: AutoRun, reviewed: () => boolean) {
  let pending: { ticket: string; deadline: number; finish(result: Result): void } | undefined;
  return async (action: string, input: unknown, reply: Reply) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ReplayError('Invalid fictional browser request.');
    const row = input as Record<string, unknown>;
    if (action === 'finish') {
      const active = pending;
      if (Object.keys(row).length !== 2 || !active || row.ticket !== active.ticket || Date.now() >= active.deadline
        || (row.result !== 'activated' && row.result !== 'changed')) throw new ReplayError('Fictional activation is no longer current.');
      active.finish(row.result === 'activated' ? 'accepted' : 'changed');
      reply({ status: 'received' });
      return;
    }
    if (typeof row.proof !== 'string' || !nonce.test(row.proof)) throw new ReplayError('Invalid fictional review.');
    if (!reviewed()) throw new ReplayError('Complete the fictional review first.');
    const store = await openTrackAutoStore(dirname(runRoot));
    if (action === 'claim' && Object.keys(row).length === 1) {
      reply(await store.claim(run, row.proof));
      return;
    }
    if (action !== 'activate' || Object.keys(row).length !== 2 || typeof row.claimId !== 'string' || !nonce.test(row.claimId))
      throw new ReplayError('Invalid fictional claim.');
    let sent = false;
    const result = await store.activate(run, row.proof, row.claimId, deadline => new Promise<Result>(resolve => {
      const ticket = randomUUID();
      const timer = setTimeout(() => finish('uncertain'), Math.max(0, deadline - Date.now()));
      function finish(result: Result) {
        clearTimeout(timer);
        pending = undefined;
        resolve(result);
      }
      pending = { ticket, deadline, finish };
      sent = true;
      reply({ status: 'armed', ticket, deadline });
    })).catch(error => {
      if (!sent) throw error;
    });
    if (!sent) reply(result);
  };
}
