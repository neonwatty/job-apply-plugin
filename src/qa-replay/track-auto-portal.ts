import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { ReplayError } from './contracts.js';
import { portalNonce } from './track-auto-acceptor.js';
import type { startTrackAcceptor } from './track-auto-acceptor-client.js';
import { openTrackAutoStore, type AutoRun, type DispatchOutcome, type PortalAttempt } from './track-auto-store.js';

type Reply = (value: unknown) => void;
type Acceptor = Awaited<ReturnType<typeof startTrackAcceptor>>;
const matches = (run: AutoRun, row: Record<string, unknown> | null) =>
  row?.jobId === run.jobId && row?.runId === run.runId;
function confirmation(run: AutoRun, reference: PortalAttempt, row: Record<string, unknown> | null) {
  return row && matches(run, row) && row.attempt === reference.attempt && row.attachment === reference.attachment
    && typeof row.confirmation === 'string' && portalNonce.test(row.confirmation) ? row.confirmation : null;
}

export function trackAutoPortal(runRoot: string, run: AutoRun, portal: Acceptor, reviewed: () => boolean) {
  const uploads = new Map<string, string>();
  const open = () => openTrackAutoStore(dirname(runRoot));
  let pending: { ticket: string; deadline: number; finish(result: DispatchOutcome): void; reference: PortalAttempt } | undefined;

  async function browser(action: string, input: unknown, reply: Reply) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ReplayError('Invalid fictional browser request.');
    const row = input as Record<string, unknown>;
    if (action === 'finish') {
      const active = pending;
      if (Object.keys(row).length !== 2 || !active || row.ticket !== active.ticket || Date.now() >= active.deadline
        || (row.result !== 'activated' && row.result !== 'changed')) throw new ReplayError('Fictional activation is no longer current.');
      // Consume the ticket before asking the independent portal, including on transport failure.
      pending = undefined;
      if (row.result === 'changed') active.finish('changed');
      else {
        const result = await portal.request('submit', active.reference, active.deadline - Date.now()).catch(() => null);
        const evidence = confirmation(run, active.reference, result);
        active.finish(evidence ? { confirmation: evidence } : 'uncertain');
      }
      reply({ status: 'received' });
      return;
    }

    if (typeof row.proof !== 'string' || !portalNonce.test(row.proof)) throw new ReplayError('Invalid fictional review.');
    if (action === 'upload' && Object.keys(row).length === 3 && typeof row.name === 'string' && typeof row.bytes === 'string') {
      if (uploads.size >= 100) throw new ReplayError('Too many fictional reviews.');
      const result = await portal.request('upload', { name: row.name, bytes: row.bytes });
      if (!result || !matches(run, result) || typeof result.attachment !== 'string' || !portalNonce.test(result.attachment))
        throw new ReplayError('The fictional portal did not verify the attachment.');
      uploads.set(row.proof, result.attachment);
      reply({ status: 'attachment_verified' });
      return;
    }

    const attachment = uploads.get(row.proof);
    if (!attachment || !reviewed()) throw new ReplayError('Complete the fictional review and attach a verified résumé first.');
    const store = await open();
    if (action === 'status' && Object.keys(row).length === 1) {
      reply(await store.status(run));
      return;
    }
    if (action === 'claim' && Object.keys(row).length === 1) {
      reply(await store.claim(run, row.proof));
      return;
    }
    if (action !== 'activate' || Object.keys(row).length !== 2 || typeof row.claimId !== 'string' || !portalNonce.test(row.claimId))
      throw new ReplayError('Invalid fictional claim.');
    const reference = { attempt: row.claimId, attachment };
    let sent = false;
    const result = await store.activate(run, row.proof, reference, deadline => new Promise<DispatchOutcome>(resolve => {
      const ticket = randomUUID();
      const active = { ticket, deadline, finish, reference };
      // An unused ticket still belongs to this replay, which has not called the portal.
      const timer = setTimeout(() => finish(pending === active ? 'expired' : 'uncertain'), Math.max(0, deadline - Date.now()));
      function finish(result: DispatchOutcome) {
        clearTimeout(timer);
        if (pending === active) pending = undefined;
        resolve(result);
      }
      pending = active;
      sent = true;
      reply({ status: 'armed', ticket, deadline });
    })).catch(error => {
      if (!sent) throw error;
    });
    if (!sent) reply(result);
  }

  return {
    browser,
    verify: async () => {
      const store = await open();
      return store.verify(run, async reference => confirmation(run, reference, await portal.request('verify', { attempt: reference.attempt })));
    },
  };
}
