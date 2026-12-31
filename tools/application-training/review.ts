import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { checkRecords, draftBinding } from './candidate.js';
import { accepted, blocked, evidenceKey } from './contracts.js';
import type { CandidateSource, Decisions, Fact, Form, Matcher, MatchContext, Profile,
  Proposal, Result, Review, ReviewedProfile, RoleEvidence, Scope } from './contracts.js';
import { calendarDate, validateShape } from './validation.js';

type Item = Fact | RoleEvidence;
type Approval = Review & { as_of?: string };
type Current = {
  base: ReviewedProfile | null;
  sources: readonly CandidateSource[];
  as_of: string;
};
type Receipt = Current & {
  snapshot: Profile;
  expires: string;
  provenance: Map<string, CandidateSource[]>;
};
const receipts = new WeakMap<ReviewedProfile, Receipt>();
const issuedReplies = new WeakSet<Proposal>();
const items = (profile: Profile) => [...profile.facts, ...profile.role_evidence];

export function provenance(profile: ReviewedProfile, id: string) {
  return structuredClone(receipts.get(profile)?.provenance.get(id));
}

// Check a delayed result against the original base and current sources before use.
export function currentReview(profile: ReviewedProfile, current: Current): boolean {
  const pins = receipts.get(profile);
  return Boolean(pins && isDeepStrictEqual(profile, pins.snapshot) &&
    isDeepStrictEqual(pins.base, current.base) && isDeepStrictEqual(pins.sources, current.sources) &&
    calendarDate(current.as_of) && pins.as_of <= current.as_of && current.as_of <= pins.expires);
}

function sameAddress(a: Item, b: Item) {
  if (a.record !== b.record || !isDeepStrictEqual(a.scope, b.scope)) return false;
  if ('field' in a) return 'field' in b && a.field === b.field;
  return 'type' in b && a.type === b.type && a.subject === b.subject;
}

function checkedBase(base: ReviewedProfile) {
  const prior = receipts.get(base);
  if (prior && !isDeepStrictEqual(prior.snapshot, base)) return false;
  if (validateShape('candidate', base).status !== 'accepted') return false;
  const all = items(base);
  return new Set(all.map(item => item.id)).size === all.length &&
    all.every(item => item.state !== 'proposed' && calendarDate(item.as_of));
}

function applyItem(profile: Profile, item: Item, applicant: boolean, retain: boolean) {
  const existing = items(profile).find(prior => prior.id === item.id);
  if (existing && (!retain || !applicant || !sameAddress(existing, item))) return false;
  if ('field' in item && profile.facts.some(f => f.id !== item.id && sameAddress(f, item))) return false;
  const next = structuredClone(item);
  next.state = 'confirmed';
  if (existing) Object.assign(existing, next);
  else if ('field' in next) profile.facts.push(next);
  else profile.role_evidence.push(next);
  return true;
}

// Selection is the independent reviewer's attestation of passage support, precision,
// scope and attribution. A structurally valid pointer alone is never an approval.
function assemble(base: ReviewedProfile | null, draft: Proposal, review: Approval): Result<ReviewedProfile> {
  const pins = draftBinding(draft);
  if (!pins || pins.operation !== review.draft_id || !isDeepStrictEqual(pins.body, review.draft) ||
      !isDeepStrictEqual(pins.sources, review.sources)) return blocked('unbound_review');
  if ((base?.revision ?? null) !== pins.base || review.base_revision !== pins.base ||
      (base && (base.profile_id !== draft.profile_id || !checkedBase(base)))) return blocked('stale_base');
  const latest = pins.sources.map(s => s.date).sort().at(-1)!;
  const as_of = review.as_of ?? latest;
  if (![review.purpose, review.recipient, review.form_id].every(s => typeof s === 'string' && s.trim()) ||
      !calendarDate(as_of) || !calendarDate(review.expires) || as_of < latest || as_of > review.expires) {
    return blocked('invalid_review_scope');
  }

  const selected = new Set(review.selected);
  if (selected.size !== review.selected.length || (!selected.size && (base || !review.retain))) {
    return blocked('invalid_selection');
  }
  const profile: Profile = {
    version: draft.version,
    profile_id: review.retain ? draft.profile_id : randomUUID(),
    revision: review.retain ? draft.revision : 1,
    facts: structuredClone(base?.facts ?? []),
    role_evidence: structuredClone(base?.role_evidence ?? []),
  };
  const refs = new Map(pins.sources.map(src => [evidenceKey(src), src]));
  const origins = new Map(base ? receipts.get(base)?.provenance : undefined);
  for (const item of items(draft)) {
    if (!selected.delete(item.id)) continue;
    if (item.state !== 'proposed') return blocked('unresolved_selection');
    const cited = item.sources.map(ref => refs.get(evidenceKey(ref))!);
    const applicant = cited.some(source => source.kind === 'applicant');
    if (!review.retain && (!applicant || item.scope.purpose !== review.purpose ||
        (item.scope.employer && item.scope.employer !== review.recipient))) return blocked('reply_out_of_scope');
    if (!applyItem(profile, item, applicant, review.retain)) return blocked('conflicting_update');
    origins.set(item.id, cited);
  }
  if (selected.size) return blocked('unknown_selection');
  if (checkRecords(profile) || validateShape('candidate', profile).status !== 'accepted') {
    return blocked('invalid_snapshot');
  }
  const snapshot = profile as ReviewedProfile;
  receipts.set(snapshot, structuredClone({
    snapshot, base, sources: pins.sources, as_of, expires: review.expires, provenance: origins,
  }));
  return accepted(snapshot);
}

export function reviewProposal(base: ReviewedProfile | null, draft: Proposal,
  review: Approval): Result<ReviewedProfile> {
  if (review.retain !== true) return blocked('retention_not_approved');
  return assemble(base, draft, review);
}

// A replacement changes the profile revision, leaving applicant corrections intact.
export function invalidateDocument(base: ReviewedProfile, old: CandidateSource): Result<ReviewedProfile> {
  if (!checkedBase(base) || !['resume', 'artifact'].includes(old.kind)) return blocked('invalid_replacement');
  const next = structuredClone(base);
  let changed = false;
  for (const item of items(next)) {
    const usesText = item.sources.some(ref => ref.source === old.source && ref.revision === old.revision);
    const usesFile = old.artifact && 'field' in item && isDeepStrictEqual(item.value, old.artifact);
    if (!usesText && !usesFile) continue;
    item.state = 'stale';
    delete item.value;
    changed = true;
  }
  if (!changed) return accepted(base);
  next.revision++;
  if (!Number.isSafeInteger(next.revision) || validateShape('candidate', next).status !== 'accepted') {
    return blocked('invalid_replacement');
  }
  const receipt = receipts.get(base);
  if (receipt) receipts.set(next, structuredClone({ ...receipt, snapshot: next, base }));
  return accepted(next);
}

type ReplyApproval = Approval & { form_revision: number; as_of: string };
type Use = Omit<Current, 'as_of'> & {
  recipient: string;
  purpose: string;
  form: Form;
  context: MatchContext;
};
type SingleUse = {
  run(current: Use, match: Matcher): Result<Decisions>;
  close(): void;
};

// The temporary profile never leaves this closure except as input to the trusted matcher.
export function reviewOnce(base: ReviewedProfile, draft: Proposal, review: ReplyApproval): Result<SingleUse> {
  if (review.retain !== false || !Number.isSafeInteger(review.form_revision) || review.form_revision < 1) {
    return blocked('invalid_reply');
  }
  if (issuedReplies.has(draft)) return blocked('reply_already_issued');
  const result = assemble(base, draft, review);
  if (result.status !== 'accepted') return result;
  issuedReplies.add(draft);
  const { recipient, purpose, form_id, form_revision } = review;
  let snapshot: ReviewedProfile | undefined = result.value;
  return accepted({
    run(current, match) {
      const profile = snapshot;
      snapshot = undefined;
      if (!profile) return blocked('reply_closed');
      const { context, form } = current;
      if (recipient !== current.recipient || purpose !== current.purpose || form_id !== form.form_id ||
          form_revision !== form.revision || !currentReview(profile, { ...current, as_of: context.as_of })) {
        return blocked('stale_reply');
      }
      return accepted(match(form, profile, context));
    },
    close() { snapshot = undefined; },
  });
}

type Hold = {
  state: 'unsure' | 'declined';
  field: string;
  scope: Scope;
  record?: string;
};

// Rebuild by operand identity, including after control IDs or order change.
export function heldFields(form: Form, records: MatchContext['records'], holds: readonly Hold[]) {
  const result = new Map<string, string[]>();
  for (const { id, request } of form.controls) {
    const held = request.fields.filter(field => {
      const horizon = request.horizons[field];
      const scope = horizon ? { ...request.scope, horizon } : request.scope;
      return holds.some(h => h.field === field && h.record === records[id] && isDeepStrictEqual(h.scope, scope));
    });
    if (held.length) result.set(id, held);
  }
  return Object.fromEntries(result);
}
