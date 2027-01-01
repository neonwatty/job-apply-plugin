import type { Fact } from '../freeze/score.js';
import { createAdmission, type AdmissionScope } from '../isolation/admission.js';

function day(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

function pin(scope: AdmissionScope, fact: Fact | undefined, asOf: string) {
  if (fact === undefined) return { state: 'unknown' as const, reply: null, retain: false };
  const { state, reply, retain, use, effective, scope: permission } = fact;
  if (fact.topic !== scope.topic || permission.candidate !== scope.candidate
    || permission.purpose !== 'application' || !day(effective) || !day(permission.expires)
    || effective > asOf || asOf > permission.expires || typeof reply !== 'string' || !reply.trim()) return null;

  if (state === 'known' || state === 'negative') {
    if (use !== 'current' && use !== 'reusable' || retain !== (use === 'reusable')) return null;
  } else if (state === 'partial' && fact.value === null && use === 'current' && !retain
    && permission.recipients === 'current' && permission.audience === 'requesting employer only') {
    // A permitted incomplete fragment can trigger a narrower question, never a saved answer.
    return { state, reply, retain, sharePartial: true };
  } else if (!['partial', 'uncertain', 'declined', 'owner', 'na'].includes(state)
    || use !== 'none' || retain !== false) return null;
  return { state, reply, retain };
}

// The trusted host reviews eligibility, wording, supersession and recipient/audience
// before opening a turn. A request never selects a fact or learns why a choice failed.
export function openTurn(scope: AdmissionScope, question: string, fact: Fact | undefined, asOf: string) {
  const admission = createAdmission(scope, question, scope.purpose === 'application' && day(asOf));
  const pinned = { ...scope };
  let fragment = pin(pinned, fact, asOf);
  let asked = false;
  let confirmed = false;

  function close() {
    fragment = null;
    admission.close();
  }

  return {
    ask(request: unknown) {
      const approved = admission.ask(request);
      if (approved !== null) asked = true;
      return approved;
    },

    deliver(chosen: string | null) {
      if (!asked || !fragment) return null;
      asked = false;
      const { state, reply } = fragment;
      if (chosen !== reply) {
        close();
        return null;
      }
      if (state !== 'known' && state !== 'negative') {
        const text = 'sharePartial' in fragment && fragment.sharePartial ? reply : null;
        close();
        return { state, text };
      }
      return reply && admission.disclose(reply) ? { state, text: reply } : null;
    },

    allow(action: 'confirm' | 'save') {
      if (!fragment?.reply || (action === 'save' && (!confirmed || !fragment.retain))) return false;
      const id = admission.issue(action, fragment.reply);
      if (!id || !admission.consume({ scope: pinned, action, id }, fragment.reply)) return false;
      if (action === 'confirm') confirmed = true;
      return true;
    },

    close,
  };
}
