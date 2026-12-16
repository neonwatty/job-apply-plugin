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
  const incoming = { pendingFields: pending.map(item => item.field) };
  const rebuilt = JSON.parse(serialize(buildClaimPending(fromJSON(incoming), fromJSON(stored),
    fromJSON(current.platformFamily), fromJSON({ answers: {} }))));
  requireContext(prior.every((item, index) => rebuilt[index].reference === item.reference));
  requireContext(codes.every((code, index) => code === checklist[index].action));
  validateHandoffChecklist(fromJSON(checklist.map(item => item.action)));

  const verified = new Set(packet.audit.results.filter(item => item.status === 'verified').map(item => item.id));
  const matchesControl = item => {
    const source = sources.find(row => row.page + '.' + row.key === item.id);
    if (!source) return false;
    if (item.action === 'resume_upload' || item.action === 'cover_letter') {
      return source.role === 'file' && source.document === (item.action === 'resume_upload' ? 'resume' : 'letter');
    }
    if (['sign_in', 'verification', 'captcha'].includes(item.action)) return false;
    if (item.action === 'consent_choice') return source.consent === true && source.liveApproval === true;
    return source.role !== 'file';
  };
  const resolved = item => verified.has(item.id) && matchesControl(item);
  const outstanding = pending.filter(item => !resolved(item));
  const actions = checklist.filter(item => !resolved(item));
  const tracked = new Set([...outstanding, ...actions].map(item => item.id));
  const handoffChecklist = actions.map(item => item.action);
  for (const item of packet.audit.results) {
    if (tracked.has(item.id) || ['verified', 'owner-declined', 'not-applicable', 'unrequested'].includes(item.status)) continue;
    const field = observation.fields.find(row => row.page + '.' + row.key === item.id);
    const source = sources.find(row => row.page + '.' + row.key === item.id);
    if (source?.document === 'resume') handoffChecklist.push('resume_upload');
    else if (source?.document === 'letter') handoffChecklist.push('cover_letter');
    else if (field?.required) handoffChecklist.push('other_required_field');
  }
  validateHandoffChecklist(fromJSON(handoffChecklist));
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
    session: { pendingFields: outstanding.map(item => item.field), handoffChecklist,
      answerKeys: stored?.answerKeys ?? [] }
  };
}
