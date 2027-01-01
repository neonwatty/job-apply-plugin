import { randomUUID } from 'node:crypto';
import { types } from 'node:util';

export type AdmissionScope = {
  run: string;
  candidate: string;
  profileRevision: number;
  form: string;
  formRevision: number;
  recipient: string;
  control: string;
  purpose: string;
  topic: string;
};

type Action = 'confirm' | 'save';
const labels = ['run', 'candidate', 'form', 'recipient', 'control', 'purpose', 'topic'] as const;
const revisions = ['profileRevision', 'formRevision'] as const;
const scopeKeys = [...labels, ...revisions];

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Reflect.ownKeys(value).length === keys.length && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key);
    return field?.enumerable && Object.hasOwn(field, 'value');
  });
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAction(value: unknown): value is Action {
  return value === 'confirm' || value === 'save';
}

// The trusted host establishes eligibility and reviews the exact wording before opening a session.
export function createAdmission(scope: AdmissionScope, approvedQuestion: string, eligible: boolean) {
  const pinned = eligible === true && nonempty(approvedQuestion) && exact(scope, scopeKeys)
    && labels.every(key => nonempty(scope[key]))
    && revisions.every(key => Number.isSafeInteger(scope[key]) && scope[key] > 0)
    ? { ...scope } : null;
  let state: 'ready' | 'asked' | { evidence: string } | 'closed' = pinned ? 'ready' : 'closed';
  // A null entry prevents reissue without retaining the consumed ID.
  const issued = new Map<Action, string | null>();

  function matches(value: unknown) {
    return pinned && exact(value, scopeKeys) && scopeKeys.every(key => value[key] === pinned[key]);
  }

  return {
    ask(request: unknown): string | null {
      if (state !== 'ready' || !exact(request, ['scope', 'question'])
        || !matches(request.scope) || request.question !== approvedQuestion) return null;
      state = 'asked';
      return approvedQuestion;
    },

    disclose(evidence: string): boolean {
      if (state !== 'asked' || !nonempty(evidence)) return false;
      state = { evidence };
      return true;
    },

    issue(action: Action, evidence: string): string | null {
      if (typeof state !== 'object' || state.evidence !== evidence
        || !isAction(action) || issued.has(action)) return null;
      const id = randomUUID();
      issued.set(action, id);
      return id;
    },

    consume(request: unknown, evidence: string): boolean {
      if (typeof state !== 'object' || state.evidence !== evidence || !exact(request, ['scope', 'action', 'id'])
        || !matches(request.scope) || !isAction(request.action)) return false;
      const id = issued.get(request.action);
      if (!id || request.id !== id) return false;
      issued.set(request.action, null);
      return true;
    },

    close(): void {
      state = 'closed';
      issued.clear();
    },
  };
}
