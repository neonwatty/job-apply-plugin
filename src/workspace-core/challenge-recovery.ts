import { createHash } from 'node:crypto';
import { currentRunJobIds } from '../contracts/workspace/application-runs.js';
import { buildClaimSession, hasPendingChallenge } from '../contracts/workspace/claim-session.js';
import { liveCaptchaEnabled } from '../contracts/workspace/submission-preference.js';
import { copy, fromJSON, get, has, int, integer, object, set, string, text } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { ClaimTransaction } from './claims.js';
import { isScheduledRun } from './track-preparation.js';

export function postingFingerprint(job: Document): string {
  return 'sha256:' + createHash('sha256').update(string(get(job, 'url'))!).digest('hex');
}

export function pendingChallenge(session: Document | undefined): boolean {
  return !!session && string(get(session, 'status')) === 'active' && hasPendingChallenge(session);
}

// A value-free blocker reference distinguishes a live isolated grant from
// a manual handoff. A replaced grant or rotated claim cannot finish that grant.
function challengeReference(tx: ClaimTransaction, manual = false): string {
  const claim = object(get(tx.coordinator, 'claim'), 'claim');
  const binding = [string(get(tx.authority, 'activeAuthorityId')), string(get(claim, 'claimId'))];
  if (manual) binding.push('owner-reselected');
  return 'pending_' + createHash('sha256').update(JSON.stringify(binding)).digest('hex').slice(0, 32);
}

// Progress saves advance attemptRevision. Carry the fact of reselection on
// the existing blocker, scoped to the new claim and its current grant.
export function reselectedChallenge(tx: ClaimTransaction, job: Document, session: Document) {
  const previous = int(get(session, 'attemptRevision'));
  if (previous !== null && previous < int(get(job, 'revision'))!) return challengeReference(tx, true);
  return undefined;
}

function challengeStep(item: Value) {
  return string(item) === 'captcha' || string(item) === 'sign_in_captcha';
}

// The browser attests continuity of the visible draft, including attachments.
// No tab identifier, draft contents or challenge material enter the Store.
export function challengeDenial(tx: ClaimTransaction, input: Document, job: Document, run: Document,
  binding: Document, session: Document | undefined, isolated: boolean): string | null {
  const destination = string(get(input, 'destinationUrl'));
  if (!destination?.startsWith('https://') || destination !== string(get(job, 'url'))
    || postingFingerprint(job) !== string(get(binding, 'postingFingerprint'))) return 'unexpected_destination';
  if (!has(input, 'challenge') || isolated === pendingChallenge(session)
    || isScheduledRun(tx.jobs) || get(job, 'trackPreparation') !== null) return 'captcha';
  const blockers = (session ? get(session, 'blockers') ?? [] : []) as Value[];
  const manual = !isolated && session && (reselectedChallenge(tx, job, session) !== undefined || blockers.some(item => {
    const blocker = object(item, 'blocker');
    return string(get(blocker, 'code')) === 'captcha-required'
      && string(get(blocker, 'reference')) === challengeReference(tx, true);
  }));
  if (!manual && (currentRunJobIds(run).length !== 1 || !liveCaptchaEnabled(tx.profile))) return 'captcha';
  const observed = object(get(input, 'challenge'), 'challenge observation');
  if (observed.size !== 3 || get(observed, 'draftIntact') !== true
    || string(get(observed, 'state')) !== (isolated ? 'present' : 'cleared')
    || int(get(observed, 'authorityRevision')) !== int(get(object(get(tx.authority, 'metadata'), 'authority metadata'), 'revision')))
    return 'captcha';
  if (session && string(get(session, 'status')) === 'active') {
    const handoff = get(session, 'browserHandoff');
    const steps = (get(session, 'handoffChecklist') ?? []) as Value[];
    if (handoff !== null && string(get(object(handoff, 'browser handoff'), 'state')) === 'required') {
      const reason = string(get(object(handoff, 'browser handoff'), 'reasonCode'));
      // Older parking commands used a generic login reason for a refined
      // CAPTCHA reminder. A real login blocker still stops the check below.
      const legacy = manual && reason === 'login-required' && steps.some(item => string(item) === 'sign_in_captcha');
      if (reason !== 'captcha-required' && !legacy) return 'captcha';
    }
    if (!isolated && !manual && !blockers.some(item => {
      const blocker = object(item, 'blocker');
      return string(get(blocker, 'code')) === 'captcha-required'
        && string(get(blocker, 'reference')) === challengeReference(tx);
    })) return 'captcha';
    if (blockers.some(item => {
      const blocker = object(item, 'blocker');
      return string(get(blocker, 'type')) !== 'information' && string(get(blocker, 'code')) !== 'captcha-required';
    })) return 'captcha';
    if (steps.some(item => !challengeStep(item) && (string(item)?.startsWith('sign_in') || string(item) === 'verification'))
      || steps.filter(challengeStep).length > 1) return 'captcha';
  }
  return null;
}

// Save the existing typed handoff under the same lock as authorization. A lost
// broker or omitted observation must not turn a challenge into ordinary filling.
export async function recordChallenge(tx: ClaimTransaction, job: Document, session: Document | undefined,
  isolated: boolean, now: string): Promise<void> {
  const active = session && string(get(session, 'status')) === 'active' ? session : null;
  const id = string(get(job, 'id'))!;
  const updated = active ? copy(active) : buildClaimSession(id, object(fromJSON({}), 'session'),
    { now, attemptRevision:get(job, 'revision'), ats:get(job, 'ats'), existing:null, answers:tx.answers });
  const old = get(updated, 'browserHandoff');
  const revision = old === null ? 0n : int(get(object(old, 'browser handoff'), 'revision'))!;
  const handoff = object(fromJSON(isolated ? { state:'required', reasonCode:'captcha-required' }
    : { state:'complete', reasonCode:'none' }), 'browser handoff');
  const blockers = ((get(updated, 'blockers') ?? []) as Value[])
    .filter(item => string(get(object(item, 'blocker'), 'code')) !== 'captcha-required');
  if (isolated) blockers.push(fromJSON({ type:'browser_handoff', code:'captcha-required', reference:challengeReference(tx) }));
  else if (has(updated, 'handoffChecklist')) {
    const steps = get(updated, 'handoffChecklist') as Value[];
    set(updated, 'handoffChecklist', steps.filter(item => !challengeStep(item)));
  }
  if (int(get(updated, 'attemptRevision')) !== int(get(job, 'revision'))) {
    set(updated, 'approvals', []);
    set(updated, 'readiness', null);
    set(updated, 'attemptRevision', get(job, 'revision'));
  }
  set(updated, 'blockers', blockers);
  set(updated, 'browserHandoff', set(handoff, 'revision', integer(revision + 1n)));
  set(updated, 'updatedAt', text(now));
  await tx.saveSession(updated);
}
