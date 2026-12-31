import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateProposal, type ManagedSource } from './candidate.js';
import type { CandidateSource, Evidence, ExtractionRequest, Fact, Form, MatchContext, Matcher, Profile,
  Proposal, Result, Review, ReviewedProfile, RoleEvidence } from './contracts.js';
import { currentReview, heldFields, invalidateDocument, provenance, reviewOnce, reviewProposal } from './review.js';
import { directory } from './validation.js';

function example<T>(name: string): T {
  return JSON.parse(readFileSync(directory + name + '.example.json', 'utf8'));
}
const original = example<Profile>('candidate.proposal');
const expected = example<ReviewedProfile>('candidate');
const date = '2026-12-29';
const intake = original.facts.map((fact): CandidateSource => ({
  ...fact.sources[0]!, date, kind: 'applicant', origin: 'direct',
}));
const email = original.facts[0]!;
const now = original.facts[1]!;
const country = original.facts[2]!;
const ref = (src: Evidence) => ({ source: src.source, revision: src.revision, locator: src.locator });
function request(sources: CandidateSource[], revision: number): ExtractionRequest {
  return {
    version: '0.1', operation_id: 'read-' + revision,
    target: { kind: 'candidate', profile_id: original.profile_id, revision, base_revision: revision - 1 || null },
    sources: sources.map(ref),
  };
}
function valid<T>(result: Result<T>): T {
  assert.equal(result.status, 'accepted');
  return result.value;
}
function validate(body: Profile, sources = intake) {
  return validateProposal(request(sources, body.revision), sources, JSON.stringify(body));
}
function approval(draft: Proposal, sources = intake): Review {
  return {
    draft_id: 'read-' + draft.revision, draft: structuredClone(draft),
    base_revision: draft.revision - 1 || null, sources: structuredClone(sources),
    selected: [...draft.facts, ...draft.role_evidence].map(item => item.id),
    recipient: 'Demo', purpose: 'Employment sponsorship', form_id: 'demo-form', retain: true,
    expires: '2026-12-31',
  };
}
function firstProfile() {
  const draft = valid(validate(original));
  return valid(reviewProposal(null, draft, approval(draft)));
}

test('exact approval reproduces the published snapshot, preserving a current no and leaving future open', () => {
  assert.deepEqual(firstProfile(), expected);
  assert.equal(validate(expected).status, 'repair');
  const absent = structuredClone(email);
  absent.state = 'absent';
  delete absent.value;
  assert.equal(validate({ ...original, facts: [absent] }).status, 'repair');
  assert.equal(validate({ ...original, facts: [] }).status, 'blocked');
});

test('schema, IDs, calendar dates, scope, evidence and identity are checked independently of review', () => {
  const mutations: ((body: Profile) => void)[] = [
    d => { d.profile_id += '-other'; },
    d => { d.facts[1]!.value = 'false'; },
    d => { d.facts[1]!.scope.horizon = 'future'; },
    d => { delete d.facts[1]!.scope.horizon; },
    d => { delete d.facts[1]!.scope.employer; },
    d => { delete d.facts[2]!.record; },
    d => { d.facts[1]!.sources[0]!.revision++; },
    d => { d.facts[1]!.sources[0]!.locator = 'unresolved'; },
    d => { d.facts[0]!.as_of = '2026-02-29'; },
    d => { d.facts[0]!.as_of = '2026-01-01'; },
    d => { d.facts[2]!.id = email.id; },
    d => { d.role_evidence = [{ ...achievement(), id: now.id }]; },
    d => { d.role_evidence = [{ ...achievement(), state: 'confirmed' }]; },
  ];
  for (const mutate of mutations) {
    const body = structuredClone(original);
    mutate(body);
    assert.equal(validate(body).status, 'repair');
  }
  const sources = intake.map((src): CandidateSource => ({ ...src, kind: 'resume' }));
  assert.equal(validate(original, sources).status, 'repair', 'résumé cannot establish applicant-only scope');
  const req = request(intake, 1);
  assert.equal(validateProposal(req, intake.slice().reverse(), JSON.stringify(original)).status, 'blocked');
  assert.equal(validateProposal(req, intake, '{"version":"0.1","version":"0.1"}').status, 'repair');
  assert.equal(validateProposal(req, [{ ...intake[0]!, date: '2026-04-31' }, ...intake.slice(1)],
    JSON.stringify(original)).status, 'blocked');
});

test('a valid but unrelated pointer is withheld by independent review', () => {
  const unrelated = { ...email, sources: country.sources };
  const draft = valid(validate({ ...original, facts: [unrelated, now, country] }));
  const result = valid(reviewProposal(null, draft, { ...approval(draft), selected: [now.id, country.id] }));
  assert.deepEqual(result.facts, expected.facts.slice(1));
  assert.equal(draft.facts[1]!.state, 'proposed');
});

test('unknown and conflicting evidence never become confirmed values', () => {
  const unknown: Fact = {
    id: 'missing', field: 'portfolio', state: 'unknown', scope: { purpose: 'Portfolio' }, as_of: date, sources: [],
  };
  const conflict: Fact = { ...unknown, id: 'conflict', state: 'conflicting', sources: [ref(intake[0]!), ref(intake[1]!)] };
  const result = validate({ ...original, facts: [unknown, conflict, now] });
  const draft = valid(result);
  if (result.status === 'accepted') assert.deepEqual(result.coverageIssues, ['/facts/0', '/facts/1']);
  assert.equal(reviewProposal(null, draft, approval(draft)).status, 'blocked');
  const approved = valid(reviewProposal(null, draft, { ...approval(draft), selected: [now.id] }));
  assert.deepEqual(approved.facts, [expected.facts[1]]);
});

function achievement(): RoleEvidence {
  return {
    id: 'team', record: 'job-A', type: 'achievement', subject: 'Team results', state: 'proposed',
    scope: { purpose: 'Store execution' }, as_of: date, sources: email.sources,
    value: {
      claim: 'The team opened three stores.', from: '2022', to: '2022-04',
      measurement: { quantity: 3, unit: 'stores', basis: 'whole team' },
    },
  };
}

test('reordered episode and address components preserve partial dates and team attribution', () => {
  function episode(field: string, record: string, value: string, source: CandidateSource): Fact {
    return {
      ...email, field, scope: { purpose: field }, record, value, id: record + '-' + field, sources: [ref(source)],
    };
  }
  const facts = [
    episode('job_end', 'job-B', '2020', intake[1]!),
    episode('employer', 'job-A', 'North', intake[0]!),
    country,
    episode('job_start', 'job-B', '2019-12', intake[1]!),
    { ...country, id: 'city', field: 'city', value: 'West' },
    episode('employer', 'job-B', 'South', intake[1]!),
    episode('job_start', 'job-A', '2021', intake[0]!),
  ];
  const draft = valid(validate({ ...original, facts, role_evidence: [achievement()] }));
  const reviewed = valid(reviewProposal(null, draft, approval(draft)));
  assert.deepEqual(reviewed.facts, facts.map(f => ({ ...f, state: 'confirmed' })));
  assert.deepEqual(reviewed.role_evidence, [{ ...achievement(), state: 'confirmed' }]);
  for (const value of ['2019-13', '2019-02-29', '2021-04']) {
    assert.equal(validate({ ...original, facts: [{ ...facts[3]!, value }, facts[0]!] }).status, 'repair');
  }
  assert.equal(validate({ ...original, facts: [facts[0]!, { ...country, record: 'job-B' }] }).status, 'repair');
});

test('reject malformed measurement, credential interval and compensation bounds', () => {
  const role: RoleEvidence = { ...achievement(), type: 'credential', scope: { purpose: 'License', jurisdiction: 'US' } };
  for (const value of [
    { claim: 'test', from: '2026', to: '2024-12' },
    { claim: 'test', to: '2026-04-31' },
    { claim: 'test', measurement: { quantity: 3, unit: ' ', basis: 'team' } },
    { claim: 'test', measurement: { quantity: 3, unit: '3', basis: 'team' } },
  ]) assert.equal(validate({ ...original, role_evidence: [{ ...role, value }] }).status, 'repair');
  const pay: Fact = {
    ...email, field: 'annual_gross', scope: { purpose: 'annual_gross' },
    value: { amount: 20, currency: 'USD', period: 'year', basis: 'range', components: ['base'], upper_bound: 10 },
  };
  assert.equal(validate({ ...original, facts: [pay] }).status, 'repair');
});

test('managed content, request and base fact pins remain separate from file selection', () => {
  const artifact = { artifact_id: 'doc', revision: 7 };
  const src: ManagedSource = {
    ...intake[0]!, kind: 'resume', origin: 'managed', artifact, request_revision: 3, base_fact_revision: null,
  };
  const body = { ...original, facts: [email] };
  const draft = valid(validate(body, [src]));
  const review = approval(draft, [src]);
  for (const change of [{ request_revision: 4 }, { base_fact_revision: 2 }, { artifact: { ...artifact, revision: 8 } }]) {
    assert.equal(reviewProposal(null, draft, { ...review, sources: [{ ...src, ...change }] }).status, 'blocked');
  }
  const choice: Profile = { ...body, facts: [{ ...email, field: 'resume', scope: { purpose: 'resume' }, value: artifact }] };
  assert.equal(validate(choice, [src]).status, 'repair');
  const selected: CandidateSource = { ...intake[0]!, kind: 'artifact', artifact };
  assert.equal(validate(choice, [selected]).status, 'accepted');
  assert.equal(validate(choice, [{ ...selected, artifact: { ...artifact, revision: 6 } }]).status, 'repair');
});

test('reject delayed drafts, altered approvals, expiry, changed sources and unexpected existing profile', () => {
  const draft = valid(validate(original));
  const review = approval(draft);
  for (const change of [
    { draft_id: 'other' }, { draft: expected }, { sources: [] }, { selected: ['unknown'] },
    { selected: [now.id, now.id] }, { expires: '2026-12-28' }, { retain: false }, { base_revision: 1 },
  ]) assert.equal(reviewProposal(null, draft, { ...review, ...change }).status, 'blocked');
  assert.equal(reviewProposal(firstProfile(), draft, review).status, 'blocked');
  assert.equal(reviewProposal(null, structuredClone(draft), review).status, 'blocked');
  const approved = valid(reviewProposal(null, draft, review));
  const pins = { base: null, sources: intake, as_of: date };
  assert(currentReview(approved, pins));
  assert(!currentReview(approved, { ...pins, base: firstProfile() }));
  assert(!currentReview(approved, { ...pins, as_of: '2027-01-01' }));
  draft.facts[0]!.value = 'changed@example.invalid';
  assert.equal(reviewProposal(null, draft, approval(draft)).status, 'blocked');
  assert.deepEqual(approved, expected);
});

test('applicant correction preserves explicit clears and other facts and supersedes document evidence', () => {
  const text = intake.map((src): CandidateSource => ({ ...src, kind: 'resume', origin: 'text' }));
  const initial = valid(validate({ ...original, facts: [email, country] }, text));
  const base = valid(reviewProposal(null, initial, approval(initial, text)));
  const correction: Fact = { ...email, value: 'corrected@example.invalid', sources: [{ ...email.sources[0]!, source: 'reply' }] };
  const reply: CandidateSource[] = [{ ...intake[0]!, source: 'reply', origin: 'owner amendment' }];
  const draft = valid(validate({ ...original, revision: 2, facts: [correction] }, reply));
  const review = approval(draft, reply);
  const corrected = valid(reviewProposal(base, draft, review));
  assert.deepEqual(provenance(corrected, email.id), reply);
  assert(currentReview(corrected, { base, sources: reply, as_of: date }));
  assert(!currentReview(corrected, { base: { ...base, revision: 3 }, sources: reply, as_of: date }));
  assert.equal(reviewProposal(corrected, draft, review).status, 'blocked');
  assert.equal(corrected.facts[0]!.value, correction.value);
  assert.deepEqual(corrected.facts[1], base.facts[1]);
  const replacement = valid(invalidateDocument(corrected, text[0]!));
  assert.equal(replacement.facts[1]!.state, 'stale');
  assert(!('value' in replacement.facts[1]!));
  assert.deepEqual(replacement.facts[0], corrected.facts[0]);
  assert.deepEqual(provenance(replacement, email.id), reply);
  const cleared = structuredClone(base);
  const old = cleared.facts[1]!;
  delete old.value;
  old.state = 'unknown';
  old.sources = [];
  const update = valid(reviewProposal(cleared, draft, review));
  assert.deepEqual(update.facts[1], old);
  for (const candidate of [
    { ...email, id: 'unbound' },
    { ...email, scope: { purpose: 'Other' } },
    { ...email, field: 'full' },
  ]) {
    const conflict = valid(validate({ ...original, revision: 2, facts: [candidate] }));
    assert.equal(reviewProposal(base, conflict, approval(conflict)).status, 'blocked');
  }
  const reextract = valid(validate({ ...original, revision: 2, facts: [email] }, text));
  assert.equal(reviewProposal(base, reextract, approval(reextract, text)).status, 'blocked');
});

function replyExample() {
  const base = firstProfile();
  const source: CandidateSource = { ...intake[0]!, source: 'reply', locator: 'future' };
  const future: Fact = {
    ...now, id: 'future', field: 'sponsor_future', scope: { ...now.scope, horizon: 'future' }, sources: [ref(source)],
  };
  const draft = valid(validate({ ...original, revision: 2, facts: [future] }, [source]));
  const review = { ...approval(draft, [source]), form_revision: 1, as_of: date, retain: false };
  const form = example<Form>('application');
  const context = example<MatchContext>('context');
  const ids = [...context.current_fact_ids, future.id];
  const current = {
    base, sources: [source], form, context: { ...context, current_fact_ids: ids, permitted_fact_ids: ids },
    recipient: review.recipient, purpose: review.purpose,
  };
  return { draft, review, current, future };
}

test('temporary reply gets a distinct profile, single use and a separately approved retained amendment', () => {
  const { draft, review, current, future } = replyExample();
  const { base } = current;
  assert.equal(reviewProposal(base, draft, review).status, 'blocked');
  const session = valid(reviewOnce(base, draft, review));
  const inspect: Matcher = (form, profile) => {
    assert.notEqual(profile.profile_id, base.profile_id);
    assert.deepEqual(profile.facts.at(-1), { ...future, state: 'confirmed' });
    return {
      version: '0.1', profile_id: profile.profile_id, profile_revision: profile.revision,
      form_id: form.form_id, form_revision: form.revision, decisions: [],
    };
  };
  valid(session.run(current, inspect));
  assert.equal(session.run(current, inspect).status, 'blocked');
  assert.equal(reviewOnce(base, draft, review).status, 'blocked');
  assert.deepEqual(base, expected);
  const retained = valid(reviewProposal(base, draft, { ...review, retain: true }));
  assert.equal(retained.profile_id, base.profile_id);
  assert.equal(retained.revision, 2);
  assert.equal(retained.facts.at(-1)!.value, false);
});

test('temporary reply is discarded on exit, error, changed scope, expiry or drift', () => {
  const { current } = replyExample();
  const { base, form, context } = current;
  function open() {
    const { draft, review } = replyExample();
    return valid(reviewOnce(base, draft, review));
  }
  const shouldFail: Matcher = () => { throw new Error('test interruption'); };
  for (const change of [
    { recipient: 'Other' }, { purpose: 'Other' }, { form: { ...form, revision: 2 } },
    { form: { ...form, form_id: 'other' } }, { context: { ...context, as_of: '2027-01-01' } },
    { sources: [] }, { base: { ...base, revision: 2 } },
  ]) {
    const session = open();
    assert.equal(session.run({ ...current, ...change }, shouldFail).status, 'blocked');
    assert.equal(session.run(current, shouldFail).status, 'blocked');
  }
  const closed = open();
  closed.close();
  assert.equal(closed.run(current, shouldFail).status, 'blocked');
  const failed = open();
  assert.throws(() => failed.run(current, shouldFail), /interruption/);
  assert.equal(failed.run(current, shouldFail).status, 'blocked');
  assert.deepEqual(base, expected);
});

test('a hold follows every occurrence of the same pending key and scope', () => {
  const form = example<Form>('application');
  form.controls.push({ ...form.controls[1]!, id: 'replacement' });
  for (const state of ['unsure', 'declined'] as const) {
    const holds = [{ state, field: email.field, scope: email.scope }];
    const result = heldFields(form, {}, holds);
    assert.deepEqual(Object.keys(result), ['email', 'email-repeat', 'replacement']);
    assert.deepEqual(result.replacement, ['email']);
    assert.deepEqual(Object.keys(heldFields(form, {}, [{ ...holds[0]!, scope: { purpose: 'Other' } }])), []);
  }
});

test('pending holds follow a specific source record and horizon', () => {
  const form = example<Form>('application');
  const { future } = replyExample();
  const holds = [
    { state: 'unsure' as const, field: future.field, scope: future.scope },
    { state: 'declined' as const, field: country.field, scope: country.scope, record: country.record! },
  ];
  assert.deepEqual(heldFields(form, { country: country.record! }, holds), {
    sponsorship: ['sponsor_future'], country: ['country'],
  });
  assert.deepEqual(heldFields(form, { country: 'other' }, holds), { sponsorship: ['sponsor_future'] });
});
