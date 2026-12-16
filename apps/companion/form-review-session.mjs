import { buildClaimPending } from '../../runtime/contracts/workspace/claim-session-pending.js';
import { recomputeClaimReadiness } from '../../runtime/contracts/workspace/claim-session-readiness.js';
import { validateHandoffChecklist } from '../../runtime/contracts/workspace/handoff-checklist.js';
import { fromJSON, serialize } from '../../runtime/contracts/workspace/values.js';

function requireContext(valid) {
  if (!valid) throw Error('Unverified session continuity');
}

// Private inputs stay in memory. The Store reconstructs opaque references from
// the original pending inputs. Reject any loss or substitution before sending.
export function reviewSession({ current, sources, observation }, packet, correctionIds) {
  const context = current.session;
  requireContext(context && Object.hasOwn(context, 'stored') && Array.isArray(context.pending)
    && Array.isArray(context.checklist));
  const { stored, pending, checklist, screeningSources } = context;
  requireContext(stored === null || (stored?.applicationId && Array.isArray(stored.pendingFields)));
  const prior = stored?.pendingFields ?? [];
  const codes = stored?.handoffChecklist ?? [];
  requireContext(pending.length >= prior.length && checklist.length >= codes.length);
  // Implicit scope fingerprints retain the original ATS spelling.
  const ats = stored && Object.hasOwn(stored, 'ats') ? stored.ats : current.platformFamily;
  requireContext(ats === null || (typeof ats === 'string' &&
    ats.trim().toLowerCase().replace(/[ _]+/gu, '-') === current.platformFamily));
  function rebuild(pendingFields) {
    return JSON.parse(serialize(buildClaimPending(fromJSON({ pendingFields }), fromJSON(stored),
      fromJSON(ats), fromJSON({ answers: {} }))));
  }
  const rebuilt = rebuild(pending.map(item => item.field));
  requireContext(prior.every((item, index) => rebuilt[index].reference === item.reference));
  requireContext(codes.every((code, index) => code === checklist[index].action));
  // Codes must be valid even when the working list exceeds the Store limit.
  for (const item of checklist) validateHandoffChecklist(fromJSON([item.action]));

  const verified = new Set(packet.audit.results.filter(item => item.status === 'verified').map(item => item.id));
  const matchesControl = item => {
    const source = sources.find(row => row.page + '.' + row.key === item.id);
    if (!source) return false;
    if (item.action === 'cover_letter' && source.role === 'textbox') return true;
    if (item.action === 'resume_upload' || item.action === 'cover_letter') {
      return source.role === 'file' && source.document === (item.action === 'resume_upload' ? 'resume' : 'letter');
    }
    if (['sign_in', 'verification', 'captcha'].includes(item.action)) return false;
    if (item.action === 'consent_choice') return source.consent === true && source.liveApproval === true;
    return source.role !== 'file';
  };
  const resolved = item => verified.has(item.id) && matchesControl(item);
  // A confirmed decline answers the question even when the site still
  // requires an owner decision. Keep its checklist action unresolved.
  const declined = new Set(packet.audit.results
    .filter(item => item.status === 'site-required-opt-in-conflict').map(item => item.id));
  const outstanding = pending.flatMap((item, index) =>
    resolved(item) || declined.has(item.id) ? [] : [{ ...item, expected: prior[index]?.reference }]);
  const pendingFields = outstanding.map(item => item.field);
  // The Store reuses references FIFO per identity. Filtering can shift a later
  // duplicate onto an earlier approval, even when the full list matched.
  const history = new Set(prior.map(item => item.reference));
  const filtered = rebuild(pendingFields);
  requireContext(outstanding.every(({ expected }, index) => expected === undefined
    ? !history.has(filtered[index].reference) : filtered[index].reference === expected));
  const actions = checklist.filter(item => !resolved(item));
  const tracked = new Set([...outstanding, ...actions].map(item => item.id));
  const handoffChecklist = actions.map(item => item.action);
  for (const item of packet.audit.results) {
    if (item.status === 'site-required-opt-in-conflict') {
      if (!actions.some(action => action.id === item.id && action.action === 'consent_choice')) {
        handoffChecklist.push('consent_choice');
      }
      continue;
    }
    if (tracked.has(item.id) || ['verified', 'owner-declined', 'not-applicable', 'unrequested'].includes(item.status)) continue;
    const field = observation.fields.find(row => row.page + '.' + row.key === item.id);
    const source = sources.find(row => row.page + '.' + row.key === item.id);
    if (source?.document === 'resume') handoffChecklist.push('resume_upload');
    else if (source?.document === 'letter') handoffChecklist.push('cover_letter');
    else if (field?.required) handoffChecklist.push('other_required_field');
  }
  if (screeningSources && packet.readinessInput) {
    packet.readinessInput.screeningSources = structuredClone(screeningSources);
    packet.readiness = JSON.parse(serialize(recomputeClaimReadiness(fromJSON(packet.readinessInput),
      fromJSON(current.attemptRevision), fromJSON(current.platformFamily))));
  }
  // Generated fallback actions describe the current audit. Only existing or
  // explicitly supplied checklist items can add independent owner work.
  const requiresOwner = outstanding.length > 0 || actions.some(item =>
    !correctionIds.has(item.id) || !matchesControl(item));
  return {
    requiresOwner,
    session: { pendingFields, handoffChecklist,
      answerKeys: stored?.answerKeys ?? [] }
  };
}
