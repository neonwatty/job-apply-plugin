import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { openSubmissionBrowser } from './native-live-submission.js';
import type { SubmissionHost } from '../workspace-core/submission-validation-recovery.js';

type Field = {
  id: string; name: string; type: string; value: string; required: boolean;
  valid: boolean; error: boolean; editable: boolean;
};
type View = {
  location: string; heading: string; formPresent: boolean; accepted?: string;
  fields: Field[]; buttons: { id: string; label: string; enabled: boolean }[];
  alerts?: string; receipt?: string; complete: boolean;
};
type Selection = { jobId: string; jobRevision: string; reviewFingerprint: string };
type Binding = {
  posting: string; jobId: string; employer: string; resumeSha256: string; acceptanceText: string;
  // Trusted, document-bound host operations. No serialized agent/browser claims.
  read: (phase: 'preview' | 'preclaim' | 'recheck' | 'verify' | 'repair', deadline?: string) => Promise<View>;
  click: (marker: string, deadline: string, signal: AbortSignal) => Promise<View>;
  fill: (answers: ReadonlyMap<string, string>) => Promise<View>;
};
type Response = { status: number; body: string };
type Permit = { marker: string; deadline: number; signal: AbortSignal; body: string; claimId: string };
const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');

function requireState(condition: unknown): asserts condition {
  if (!condition) throw Error('Existing Chrome submission cannot be verified');
}

function invalid(view: View) {
  return view.fields.filter(f => !f.valid || f.error);
}

/**
 * For a cooperating host that owns the form's ONLY delivery path before navigation.
 * Bind a fresh instance per document. Route every upload and submission through
 * this instance. Never mount on an unrelated page or forward rejected requests.
 * The host's send function must perform a single non-retrying delivery.
 */
export async function openExistingChromeSubmission(root: string, options: Binding) {
  const binding = Object.freeze({ ...options });
  const { jobId, posting, employer, acceptanceText } = binding;
  const url = new URL(posting);
  requireState(url.protocol === 'https:' && url.href === posting && !url.hash && !url.search
    && !url.username && !url.password && employer.trim() && acceptanceText.trim()
    && /^[a-f0-9]{64}$/.test(binding.resumeSha256));
  let closed = false, uploaded = false, busy = false;
  let upload: string | undefined, selection: Selection | undefined, reviewed: View | undefined;
  let permit: Permit | undefined, blocked: View | undefined;
  let sent: { claimId: string; receipt?: string } | undefined;

  function form(view: View) {
    requireState(!closed && !sent && upload && view.complete && view.formPresent && view.location === posting
      && view.heading.trim() && !view.receipt && view.accepted === acceptanceText
      && view.buttons.length === 1 && view.buttons[0]?.enabled && view.fields.length
      && view.fields.every(f => f.id && typeof f.value === 'string' && typeof f.valid === 'boolean'
        && typeof f.error === 'boolean' && typeof f.required === 'boolean'
        && ['file','text','select-one','email','tel','url','textarea'].includes(f.type)
        && (f.type === 'file' ? !f.name && f.value : f.name))
      && view.fields.filter(f => f.type === 'file').length === 1
      && new Set(view.fields.map(f => f.id)).size === view.fields.length
      && new Set(view.fields.map(f => f.name)).size === view.fields.length);
  }
  function ready(view: View) {
    form(view);
    requireState(!view.alerts && !invalid(view).length && view.fields.every(f => !f.required || f.value));
  }
  function unchanged(view: View) {
    ready(view);
    requireState(isDeepStrictEqual(view, reviewed));
  }
  function dispatched() { return !!sent; }
  const host: SubmissionHost = {
    async activate(attempt, signal) {
      const deadline = Date.parse(attempt.useBefore);
      if (closed || sent || permit || !selection || attempt.jobId !== jobId
        || attempt.jobRevision !== selection.jobRevision || attempt.reviewFingerprint !== selection.reviewFingerprint) return null;
      const before = await binding.read('recheck', attempt.useBefore);
      unchanged(before);
      const fields = Object.fromEntries(before.fields.filter(f => f.type !== 'file').map(f => [f.name, f.value]));
      const marker = randomBytes(24).toString('hex');
      if (signal.aborted || Date.now() >= deadline) return null;
      permit = { marker, deadline, signal, body: JSON.stringify({ fields, upload }), claimId: attempt.claimId };
      const revoke = () => { permit = undefined; };
      signal.addEventListener('abort', revoke, { once: true });
      let after: View;
      try {
        after = await binding.click(marker, attempt.useBefore, signal);
      } finally {
        // Revoke synchronously before considering ANY validation evidence. Even
        // a queued request that has not finished reading its body is now denied.
        revoke();
        signal.removeEventListener('abort', revoke);
      }
      if (closed || signal.aborted || Date.now() >= deadline) return null;
      if (dispatched()) return { status: 'dispatched' };
      form(after);
      const errors = invalid(after);
      if (!after.alerts || !errors.length || !errors.every(f => !f.valid && f.error)
        || after.heading !== before.heading || !isDeepStrictEqual(after.buttons, before.buttons)
        || after.fields.length !== before.fields.length || after.fields.some((f, i) => {
          const prev = before.fields[i]!;
          return f.id !== prev.id || f.type !== prev.type || f.name !== prev.name
            || (f.value !== prev.value && (f.valid || f.type === 'file'));
        })) return null;
      blocked = structuredClone(after);
      return { status: 'blocked_before_dispatch', invalidControlIds: errors.map(f => f.id) };
    },
    async receipt(attempt, signal) {
      if (closed || !sent?.receipt || sent.claimId !== attempt.claimId || attempt.jobId !== jobId) return null;
      const view = await binding.read('verify');
      if (closed || signal.aborted || !view.complete || view.formPresent || view.location !== posting + '/confirmation'
        || view.heading !== 'Thank you for applying to ' + employer + '!' || view.receipt !== sent.receipt) return null;
      return { ...attempt, confirmation: 'sha256:' + digest(JSON.stringify([view.location, view.heading, view.receipt])) };
    },
  };
  const operations = await openSubmissionBrowser(root, host);
  return {
    close() { closed = true; permit = undefined; blocked = reviewed = selection = undefined; },
    async upload(bytes: Buffer, send: (bytes: Buffer) => Promise<string>) {
      requireState(!closed && !uploaded && digest(bytes) === binding.resumeSha256);
      uploaded = true;
      const result = await send(Buffer.from(bytes));
      requireState(!closed && result.trim() && result.length <= 4096);
      upload = result;
      return result;
    },
    // Call only for a same-origin final POST on this document's bound route.
    async receive(marker: string, bytes: Buffer, send: (body: Buffer) => Promise<Response>) {
      const active = permit;
      if (closed || sent || !active || active.marker !== marker || active.signal.aborted
        || !bytes.equals(Buffer.from(active.body)) || Date.now() >= active.deadline) return null;
      // Consume before any async work. Failure, disconnection and concurrent
      // replays can never re-open this delivery, even while send() is pending.
      permit = undefined;
      const record: { claimId: string; receipt?: string } = { claimId: active.claimId };
      sent = record;
      const response = await send(Buffer.from(active.body));
      if (response.status >= 200 && response.status < 300 && /^[a-z0-9][a-z0-9._:-]{11,255}$/i.test(response.body))
        record.receipt = response.body;
      return response;
    },
    async fingerprint(jobRevision: string) {
      requireState(!busy && !blocked);
      busy = true;
      selection = reviewed = undefined;
      try {
        const view = structuredClone(await binding.read('preview'));
        ready(view);
        const controls = view.fields.map(f => ({
          id: f.id, kind: f.type === 'file' ? 'file' : f.type === 'select-one' ? 'choice' : 'text',
          value: ['file','select-one'].includes(f.type) ? [f.value] : f.value,
        }));
        const observation = { complete: true, destination: posting, jobIdentity: view.heading,
          finalControl: view.buttons[0], controls, validation: { complete: true, invalidControlCount: 0 } };
        const proof = await operations.fingerprint({ jobId, jobRevision, observation });
        requireState(!closed);
        reviewed = view;
        selection = { jobId, jobRevision, ...proof };
        return { ...selection };
      } finally { busy = false; }
    },
    async submit(approvalId: string) {
      requireState(!busy && selection && !blocked && !closed);
      busy = true;
      try {
        unchanged(await binding.read('preclaim'));
        return await operations.submit(approvalId, selection);
      } finally {
        reviewed = selection = undefined;
        busy = false;
      }
    },
    async correct(answers: ReadonlyMap<string, string>) {
      requireState(!busy && !closed && blocked);
      busy = true;
      try {
        const state = await operations.inspect(jobId);
        requireState(state.status === 'validation_recovery_required' && 'remainingCorrections' in state
          && state.remainingCorrections && isDeepStrictEqual(await binding.read('repair'), blocked));
        const errors = invalid(blocked);
        const batch = new Map(answers);
        requireState(errors.length === batch.size && errors.every(f => f.editable
          && ['text','email','tel','url','textarea'].includes(f.type) && batch.get(f.id)?.trim()));
        const before = blocked;
        blocked = undefined;
        const after = await binding.fill(batch);
        ready(after);
        requireState(after.heading === before.heading && isDeepStrictEqual(after.buttons, before.buttons)
          && after.fields.length === before.fields.length && after.fields.every((f, i) => {
            const prior = before.fields[i]!;
            return f.id === prior.id && f.name === prior.name && f.type === prior.type
              && f.value === (batch.get(f.id) ?? prior.value);
          }));
      } finally { busy = false; }
    },
    verify: () => operations.verify(jobId),
  };
}
