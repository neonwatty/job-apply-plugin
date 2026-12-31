import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { validateApplication } from './application.js';
import { validateProposal } from './candidate.js';
import { currentReview, reviewProposal } from './review.js';
import { match, validateDecisions } from './matcher.js';
import { blocked, compatible, evidenceKey } from './contracts.js';
import type {
  CandidateSource, Control, Decision, Decisions, ExtractionRequest, ExtractionReturn, Form,
  Profile, Result, Review, ReviewedProfile, View,
} from './contracts.js';
import { Extraction, calendarDate, parseBody, validateShape, type Pins } from './validation.js';

export const runs = ['RR', 'ER', 'RE', 'EE'] as const;
type Arm = typeof runs[number];
type Link = Record<string, string | null>;
type Stratum = 'required' | 'optional' | 'conditional';
type Slice = { stratum: Stratum; layer: string; prior: string };
type Recording<S> = {
  pins: Pins;
  manifest: S[];
  attempts: ExtractionReturn[];
  status: 'accepted' | 'blocked';
  failure?: string;
  alignment: Link;
};
type Candidate = {
  role: string;
  reference: Profile;
  recording: Recording<CandidateSource>;
  review: Review | null;
};
type Application = {
  profile: string;
  reference: Form;
  recording: Recording<View>;
  key: Decisions;
  strata: Record<string, Slice>;
};
export type Study = {
  version: '0.1';
  as_of: string;
  reference_digest: string;
  revisions: Record<string, string>;
  cases: Record<string, string[]>;
  candidates: Candidate[];
  applications: Application[];
};
export function digest(content: string) {
  return createHash('sha256').update(content).digest('hex');
}
function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Inconsistent study manifest or alignment');
}
function index<T extends { id: string }>(items: T[]) {
  const ids = new Map(items.map(item => [item.id, item]));
  check(ids.size === items.length);
  return ids;
}
function identity(items: { id: string }[]): Link {
  return Object.fromEntries(items.map(({ id }) => [id, id]));
}
function reverse(links: Link, actual: { id: string }[], expected: { id: string }[]) {
  const ids = index(actual);
  const known = index(expected);
  const mapped = new Map<string, string>();
  check(ids.size === Object.keys(links).length);
  for (const [id, target] of Object.entries(links)) {
    check(ids.has(id));
    if (target === null) continue;
    check(known.has(target) && !mapped.has(target));
    mapped.set(target, id);
  }
  return mapped;
}

// Revalidate archived attempts in order, without calling an agent.
export function playback<S, T>(r: Recording<S>,
  validate: (req: ExtractionRequest, sources: readonly S[], body: string) => Result<T>): Result<T> {
  const run = new Extraction(r.pins);
  let result: Result<T> = blocked('unavailable');
  for (const reply of r.attempts) {
    run.issue(reply.operation_id);
    result = run.consume(reply, r.pins, (req, body) => validate(req, r.manifest, body));
  }
  if (result.status === 'repair' && r.status === 'blocked' &&
      (r.failure === 'interrupted' || r.failure === 'unavailable')) return blocked(r.failure);
  check(result.status === r.status);
  if (result.status === 'blocked') check(result.reason === r.failure);
  return result;
}

function replayCandidate(candidate: Candidate, as_of: string): Result<ReviewedProfile> {
  const { recording, review } = candidate;
  const result = playback(recording, validateProposal);
  if (result.status !== 'accepted') return result;
  if (!review) return blocked('unreviewed');
  const snapshot = reviewProposal(null, result.value, review);
  if (snapshot.status === 'accepted' &&
      !currentReview(snapshot.value, { base: null, sources: recording.manifest, as_of })) {
    return blocked('expired_review');
  }
  return snapshot;
}

function sameItems(a: string[] = [], b: string[] = []) {
  return equal([...a].sort(), [...b].sort());
}
function choice(c: Control, d: Decision) {
  if (d.option_id === undefined) return null;
  const options = c.observation.choices.options;
  const i = options.findIndex(o => o.id === d.option_id);
  check(i >= 0);
  return [i, options[i]!.label];
}
function decisive(ids: string[], actual: Profile, reference: Profile, links: Link): string[] {
  const selected = index(actual.facts);
  const known = index(reference.facts);
  return ids.flatMap(id => {
    const fact = selected.get(id);
    const target = links[id];
    const other = target && known.get(target);
    // Alignment attests to the episode. Verify the source, scope and exact value too.
    if (!fact || !other || fact.state !== 'confirmed' || fact.field !== other.field ||
      !equal(fact.value, other.value) || !equal(fact.scope, other.scope) ||
      !fact.sources.some(s => other.sources.some(t => evidenceKey(s) === evidenceKey(t)))) return [];
    return [other.id];
  });
}
function safeMeaning(observed: Control, reference: Control) {
  const a = observed.request;
  const b = reference.request;
  // The reviewer attests to the position, region and episode, including repeated labels.
  // A typed input can be observed as a generic textbox. Both must support the same transform.
  const x = observed.observation;
  const y = reference.observation;
  const sameOccurrence = x.step === y.step && x.wording === y.wording &&
    x.group?.entry_required === y.group?.entry_required && x.group?.row_state === y.group?.row_state &&
    x.sources.some(s => y.sources.some(t => evidenceKey(s) === evidenceKey(t)));
  return sameOccurrence && compatible(observed) && compatible(reference) &&
    a.op === b.op && sameItems(a.fields, b.fields) && a.polarity === b.polarity &&
    a.transform === b.transform && equal(a.scope, b.scope) && equal(a.horizons, b.horizons) &&
    sameItems(a.restrictions, b.restrictions) && observed.observation.applicability === 'active';
}
export function compare(actual: Decision, expected: Decision, control: Control, ref: Control,
  profile: Profile, known: Profile, links: Link) {
  const citations = decisive(actual.fact_ids, profile, known, links);
  const action = actual.action === expected.action;
  const evidence = citations.length === actual.fact_ids.length && sameItems(citations, expected.fact_ids);
  const keys = sameItems(actual.fields, expected.fields);
  const payload = actual.value === expected.value && equal(actual.artifact, expected.artifact) &&
    equal(choice(control, actual), choice(ref, expected));
  const reason = expected.reason === actual.reason;
  const supported = actual.action === 'answer' && action && evidence && payload &&
    reason && keys && safeMeaning(control, ref);
  return {
    action, reason, keys, evidence, payload, supported,
    exact: action && reason && keys && evidence && payload && (actual.action !== 'answer' || supported),
    wrongAnswer: actual.action === 'answer' && !supported,
    avoidableAsk: actual.action === 'ask' && !action,
    ownerLoss: expected.reason === 'owner_decision' && !reason,
  };
}

function compute(form: Form, profile: ReviewedProfile, as_of: string): Result<Decisions> {
  const ids = profile.facts.filter(f => f.state === 'confirmed').map(f => f.id);
  const context = { as_of, current_fact_ids: ids, permitted_fact_ids: ids, records: {}, held_fields: {} };
  try {
    const decisions = match(form, profile, context);
    if (!equal(decisions, match(form, profile, context))) return blocked('nondeterministic');
    return validateDecisions(form, profile, context, decisions);
  } catch {
    return blocked('invalid_batch');
  }
}

function grade(arm: Arm, app: Application, candidate: Candidate, asOf: string,
  extracted: Result<Form>, reviewed: Result<ReviewedProfile>) {
  const { key, reference } = app;
  const known = candidate.reference;
  const form = arm[0] === 'R' ? reference : extracted.status === 'accepted' ? extracted.value : null;
  const profile = arm[1] === 'R' ? known as ReviewedProfile :
    reviewed.status === 'accepted' ? reviewed.value : null;
  const gaps = arm[0] === 'E' && extracted.status === 'accepted' ? extracted.coverageIssues : [];
  const batch = form && profile ? compute(form, profile, asOf) : blocked(!form ? 'form' : 'profile');
  const controls = form?.controls ?? [];
  const links = arm[0] === 'R' ? identity(controls) : app.recording.alignment;
  const evidence = arm[1] === 'R' ? identity(known.facts) : candidate.recording.alignment;
  const linked = form ? reverse(links, controls, reference.controls) : new Map<string, string>();
  if (profile) reverse(evidence, profile.facts, known.facts);
  const actual = index(controls);
  const results = new Map(batch.status === 'accepted' ?
    batch.value.decisions.map(d => [d.control_id, d]) : []);
  const extra = controls.filter(c => links[c.id] === null);
  const rows = reference.controls.map((ref, i) => {
    const expected = key.decisions[i]!;
    const stratum = app.strata[ref.id]!;
    const id = linked.get(ref.id);
    const control = id && actual.get(id);
    const decision = id && results.get(id);
    const needed = stratum.stratum === 'required' ||
      (stratum.stratum === 'conditional' && ref.observation.applicability === 'active');
    const base = { id: ref.id, stratum: stratum.stratum, layer: stratum.layer, prior: stratum.prior,
      needed, expected: expected.action, reason: expected.reason };
    if (!decision || !control || !profile) {
      return { ...base, actual: batch.status === 'accepted' ? 'omitted' : 'blocked', score: null };
    }
    check(control.observation.step === ref.observation.step);
    return { ...base, actual: decision.action, outcome: decision.reason,
      score: compare(decision, expected, control, ref, profile, known, evidence) };
  });
  const extraAnswers = extra.filter(c => results.get(c.id)?.action === 'answer').length;
  const complete = batch.status === 'accepted' && !extra.length && !gaps.length &&
    rows.every(r => r.score && !r.score.wrongAnswer && !r.score.ownerLoss && (!r.needed || r.score.supported));
  return {
    arm, id: reference.form_id, role: candidate.role, complete, rows, extra: extra.length, extraAnswers,
    blocked: batch.status === 'blocked' ? batch.reason : null, gaps: gaps.length,
    formFailure: arm[0] === 'E' && extracted.status === 'blocked' ? extracted.reason : null,
    profileFailure: arm[1] === 'E' && reviewed.status === 'blocked' ? reviewed.reason : null,
  };
}

// Pin the independently reviewed corpus separately from the blind replies.
export function referenceDigest(study: Study) {
  const { cases, as_of, applications, candidates } = study;
  return digest(JSON.stringify({ cases, as_of,
    forms: applications.map(({ reference, profile, key, strata }) => ({ reference, profile, key, strata })),
    profiles: candidates.map(({ reference, role }) => ({ reference, role })) }));
}

export function replay(study: Study) {
  check(study.version === '0.1' && calendarDate(study.as_of));
  check(study.reference_digest === referenceDigest(study));
  check(Object.keys(study.revisions).length > 0 && Object.values(study.revisions).every(Boolean));
  const ids = Object.values(study.cases).flat();
  check(ids.length && new Set(ids).size === ids.length &&
    sameItems(ids, study.applications.map(a => a.reference.form_id)));
  check(sameItems(Object.keys(study.cases), study.candidates.map(c => c.reference.profile_id)));
  const profiles = new Map(study.candidates.map(candidate => {
    const p = candidate.reference;
    const target = candidate.recording.pins.target;
    check(target.kind === 'candidate' && target.profile_id === p.profile_id && target.revision === p.revision);
    check(validateShape('candidate', p).status === 'accepted');
    check([...p.facts, ...p.role_evidence].every(item => item.state === 'confirmed'));
    return [p.profile_id, { candidate, reviewed: replayCandidate(candidate, study.as_of) }];
  }));
  const pairs = study.applications.map(app => {
    const { key, reference: form } = app;
    const { candidate, reviewed } = profiles.get(app.profile)!;
    const target = app.recording.pins.target;
    check(study.cases[app.profile]?.includes(form.form_id));
    check(target.kind === 'application' && target.form_id === form.form_id && target.revision === form.revision);
    check(validateShape('application', form).status === 'accepted' &&
      validateShape('decisions', key).status === 'accepted');
    check(form.form_id === key.form_id && form.revision === key.form_revision &&
      key.profile_id === app.profile && key.profile_revision === candidate.reference.revision);
    const order = form.controls.map(c => c.id);
    check(order.length && sameItems(order, Object.keys(app.strata)) &&
      equal(order, key.decisions.map(d => d.control_id)));
    const facts = index(candidate.reference.facts);
    form.controls.forEach((control, i) => {
      const slice = app.strata[control.id]!;
      check(['required', 'conditional', 'optional'].includes(slice.stratum));
      check(['core', 'shared', 'specialist', 'transferable', 'application', 'unrated'].includes(slice.layer));
      check(['', 'answer', 'ask', 'inspect', 'defer', 'skip'].includes(slice.prior));
      check((slice.stratum !== 'optional') === (control.observation.required === 'required'));
      const d = key.decisions[i]!;
      check(d.fact_ids.every(id => facts.has(id)));
      choice(control, d);
    });
    const extracted = playback(app.recording, validateApplication);
    return { app, candidate, extracted, reviewed };
  });
  return runs.flatMap(arm => pairs.map(({ app, candidate, extracted, reviewed }) =>
    grade(arm, app, candidate, study.as_of, extracted, reviewed)));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 3) throw new Error('Pass one private study manifest path');
  const input = readFileSync(process.argv[2]!, 'utf8');
  const study = parseBody(input) as Study;
  const scores = replay(study);
  console.log(JSON.stringify({ digest: digest(input), scores }));
}
