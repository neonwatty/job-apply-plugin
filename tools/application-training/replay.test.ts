import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import type { CandidateSource, Decisions, Form, Profile, View } from './contracts.js';
import { evidenceKey } from './contracts.js';
import { compare, referenceDigest, replay, type Study } from './replay.js';
import { approved, runSetup, type Interview } from './onboarding.js';
import { directory } from './validation.js';

const example = <T>(file: string): T =>
  JSON.parse(readFileSync(directory + file + '.example.json', 'utf8'));

function fixture(): Study {
  const profile = example<Profile>('candidate');
  const draft = example<Profile>('candidate.proposal');
  const form = example<Form>('application');
  const { form_id } = form;
  const { profile_id } = profile;
  const key = example<Decisions>('decisions');
  const sources = draft.facts.map(f => f.sources[0]!);
  const as_of = '2026-12-29';
  const intake = sources.map((s): CandidateSource => ({ ...s, date: as_of, kind: 'applicant', origin: 'direct' }));
  const refs = form.controls.flatMap(c => c.observation.sources);
  const unique = [...new Map(refs.map(s => [evidenceKey(s), s])).values()];
  const views = unique.map((s, order): View => ({
    ...s, order, step: 'apply', capture: s.locator.endsWith('menu') ? 'menu' : 'page',
    modality: s.locator.startsWith('image/') ? 'image' : 'text', available: true,
  }));
  const pins = { recipient: 'test', task: 'study', instructions: 'v1', allowed: true, revision: 1 };
  const renamed = structuredClone(form);
  renamed.controls.forEach((c, i) => { c.id = 'control-' + i; });
  draft.facts.forEach((f, i) => { f.id = 'fact-' + i; });
  const study: Study = {
    version: '0.1', as_of, reference_digest: '', revisions: { source: 'public' },
    cases: { [profile_id]: [form_id] },
    candidates: [{
      role: 'example', reference: profile, recording: {
        pins: { ...pins, sources, target: { kind: 'candidate', profile_id, revision: 1, base_revision: null } },
        manifest: intake, status: 'accepted',
        attempts: [{ operation_id: 'read', body: JSON.stringify(draft) }],
        alignment: Object.fromEntries(draft.facts.map((f, i) => [f.id, profile.facts[i]!.id])),
      },
      review: {
        draft_id: 'read', draft, base_revision: null, sources: intake, selected: draft.facts.map(f => f.id),
        recipient: 'test', purpose: 'study', form_id, retain: true, expires: as_of,
      },
    }],
    applications: [{
      profile: profile_id, reference: form, key, recording: {
        pins: { ...pins, sources: unique, target: { kind: 'application', form_id, revision: 1 } },
        manifest: views, status: 'accepted',
        attempts: [{ operation_id: 'observe', body: JSON.stringify(renamed) }],
        alignment: Object.fromEntries(renamed.controls.map((c, i) => [c.id, form.controls[i]!.id])),
      },
      strata: Object.fromEntries(form.controls.map(c => [c.id, {
        stratum: c.observation.required === 'required' ? 'required' : 'optional', layer: 'core', prior: '',
      }])),
    }],
  };
  study.reference_digest = referenceDigest(study);
  return study;
}

test('four conditions preserve renamed occurrences, exact answers and non-answer actions', () => {
  const study = fixture();
  const scores = replay(study);
  assert.deepEqual(scores, replay(study));
  assert.equal(scores.length, 4);
  for (const result of scores) {
    assert.equal(result.blocked, null);
    assert.equal(result.complete, false);
    assert.equal(result.rows.filter(r => r.score?.exact).length, 6);
    assert.equal(result.rows.filter(r => r.score?.supported).length, 2);
  }
});

test('two employers keep their denominator when the single shared profile is unavailable', () => {
  const study = fixture();
  const candidate = study.candidates[0]!;
  Object.assign(candidate.recording, { attempts: [], status: 'blocked', failure: 'unavailable' });
  candidate.review = null;
  const second = structuredClone(study.applications[0]!);
  second.reference.form_id = second.key.form_id = 'alternate';
  const pins = second.recording.pins;
  if (pins.target.kind !== 'application') assert.fail();
  pins.target.form_id = 'alternate';
  const reply = second.recording.attempts[0]!;
  reply.body = JSON.stringify({ ...JSON.parse(reply.body), form_id: 'alternate' });
  study.applications.push(second);
  study.cases[second.profile]!.push('alternate');
  study.reference_digest = referenceDigest(study);
  const results = replay(study);
  assert.equal(results.length, 8);
  for (const result of results) {
    const blocked = result.arm.endsWith('E');
    assert.equal(result.blocked, blocked ? 'profile' : null);
    assert.equal(result.rows.length, 6);
    assert.equal(result.rows.filter(r => r.score?.supported).length, blocked ? 0 : 2);
  }
});

test('the same option ID under a swapped label or position fails scoring', () => {
  const ref = example<Form>('application').controls[2]!;
  const other = structuredClone(ref);
  const p = example<Profile>('candidate');
  const option = other.observation.choices.options[0]!;
  const d = { action: 'answer', reason: 'matched', control_id: ref.id, fact_ids: ['f-now'],
    option_id: option.id } as const;
  const expected = { ...d, fact_ids: ['f-now'] };
  const actual = { ...expected, option_id: 'local' };
  option.id = 'local';
  const score = () => compare(actual, expected, other, ref, p, p, { 'f-now': 'f-now' });
  assert.equal(score().supported, true);
  other.observation.choices.options.reverse();
  assert.equal(score().supported, false);
  other.observation.choices.options.reverse();
  option.label = 'opposite';
  assert.equal(score().wrongAnswer, true);
});

test('an inserted extra does not replace an omitted control, and altered keys fail the pin', () => {
  const study = fixture();
  study.applications[0]!.recording.alignment['control-1'] = null;
  const er = replay(study)[1]!;
  assert.equal(er.extra, 1);
  assert.equal(er.extraAnswers, 1);
  assert.equal(er.rows[1]!.actual, 'omitted');
  assert.equal(er.rows.filter(r => r.score?.supported).length, 1);
  study.applications[0]!.key.decisions.pop();
  assert.throws(() => replay(study));
});

test('replay with an expired approval cannot use candidate facts at a later date', () => {
  const study = fixture();
  study.as_of = '2027-01-01';
  study.reference_digest = referenceDigest(study);
  const results = replay(study);
  assert.deepEqual(results.map(r => r.profileFailure), [null, null, 'expired_review', 'expired_review']);
  assert.equal(results[3]!.rows.filter(r => r.score?.supported).length, 0);
});

test('a repair interrupted after a malformed body only blocks its dependent pairs', () => {
  const study = fixture();
  const r = study.applications[0]!.recording;
  r.attempts[0]!.body = '{';
  r.status = 'blocked';
  r.failure = 'interrupted';
  const results = replay(study);
  assert.deepEqual(results.map(r => r.formFailure), [null, 'interrupted', null, 'interrupted']);
  assert.deepEqual(results.map(r => r.rows.length), [6, 6, 6, 6]);
});

test('scoring cannot promote a different occurrence, unsupported format or unobserved control', () => {
  const study = fixture();
  const app = study.applications[0]!;
  const ref = app.reference.controls[0]!;
  const decision = app.key.decisions[0]!;
  const p = study.candidates[0]!.reference;
  for (const override of [{ wording: 'new' }, { sources: [] }, { kind: 'file' },
    { group: { row_state: 'present', entry_required: 'optional' } }]) {
    const actual = structuredClone(ref);
    Object.assign(actual.observation, override);
    assert.equal(compare(decision, decision, actual, ref, p, p, { 'f-email': 'f-email' }).supported, false);
  }
});

test('score records project only approved metadata from the private strata', () => {
  const study = fixture();
  const slice = study.applications[0]!.strata.email!;
  Object.assign(slice, { id: 'foreign', locator: 'private-source' });
  study.reference_digest = referenceDigest(study);
  const scores = replay(study);
  assert.equal(scores[0]!.rows[0]!.id, 'email');
  assert(!JSON.stringify(scores).includes('private-source'));
});

function setupExperiment(optional = false) {
  const study = fixture();
  const app = study.applications[0]!;
  const first = app.recording.attempts[0]!;
  const form: Form = JSON.parse(first.body);
  for (const target of [form, app.reference]) {
    const c = target.controls[0]!;
    c.observation.kind = 'tel';
    c.observation.wording = 'Phone';
    if (optional) c.observation.required = 'optional';
    c.request.fields = ['phone'];
  }
  first.body = JSON.stringify(form);
  const control_id = app.reference.controls[0]!.id;
  app.key.decisions[0] = optional
    ? { control_id, action: 'skip', reason: 'optional_gap', fact_ids: [] }
    : { control_id, action: 'ask', reason: 'missing_fact', fields: ['phone'], fact_ids: [] };
  if (optional) app.strata[control_id]!.stratum = 'optional';
  study.reference_digest = referenceDigest(study);
  const profile_id = app.profile;
  const ref = { source: 'interview', revision: 1, locator: 'phone' };
  const value = '202-555-0199';
  const interview: Interview = {
    profile_id, revision: 1,
    questions: [{ id: 'q', question: 'What number should employers use?', fields: ['phone'], purpose: 'Contact' }],
    groups: [{ id: 'q', selected: ['reply'] }],
    facts: [{ id: 'reply', field: 'phone', record: 'primary', state: 'proposed', as_of: study.as_of,
      scope: { purpose: 'Application contact' }, value, sources: [ref] }],
    manifest: [{ ...ref, kind: 'applicant', date: study.as_of, origin: 'direct' }],
  };
  const phone = { control_id, profile_id, fields: ['phone'], expected: 'answer' as const, value };
  const sponsor = { control_id: 'sponsorship', profile_id, fields: ['sponsor_future'], expected: 'ask' as const };
  const opportunities = optional ? [sponsor] : [sponsor, phone];
  return { experiment: { study, interviews: [interview], opportunities }, phone, interview, app };
}

test('onboarding credits the selected reply at its first stage and preserves prior answers', () => {
  const { experiment, interview } = setupExperiment();
  const original = structuredClone(experiment);
  const result = runSetup(experiment)[0]!.forms[0]!.scores;
  assert.deepEqual(result.map(s => s.rows[0]!.gained), [false, false, false, true, true]);
  assert(result.every(s => s.rows[1]!.retained && !s.complete && !s.rows.some(r => r.ownerLoss || r.unsafe)));
  assert.deepEqual(experiment, original);
  interview.groups[0]!.selected = [];
  assert(runSetup(experiment)[0]!.forms[0]!.scores.every(s => s.rows[0]!.unchanged));
});

test('onboarding rejects duplicate approvals, unrequested facts, stale bases and changed source revisions', () => {
  const { experiment, interview } = setupExperiment();
  const mutate = (fn: (i: Interview) => void) => {
    const copy = structuredClone(interview);
    fn(copy);
    return copy;
  };
  assert.throws(() => approved(mutate(i => i.groups[0]!.selected.push('reply'))));
  assert.throws(() => approved(mutate(i => { i.questions[0]!.fields = ['country']; })));
  for (const item of [mutate(i => i.revision++), mutate(i => i.manifest[0]!.revision++)]) {
    assert.throws(() => runSetup({ ...experiment, interviews: [item] }));
  }
});

test('an unaligned occurrence or unsupported baseline value stops the onboarding comparison', () => {
  const { experiment, app } = setupExperiment();
  app.recording.alignment['control-0'] = null;
  assert.throws(() => runSetup(experiment));
  const altered = setupExperiment();
  altered.app.key.decisions[1]!.value = 'different@example.invalid';
  altered.experiment.study.reference_digest = referenceDigest(altered.experiment.study);
  assert.throws(() => runSetup(altered.experiment));
});

test('optional review adds evidence without rewriting the required key or crediting wrong values', () => {
  const { experiment, phone } = setupExperiment(true);
  const score = (supplement: typeof phone[]) =>
    runSetup({ ...experiment, supplement })[0]!.forms[0]!.scores[4]!.rows[0]!;
  assert(score([]).unscored);
  assert(score([phone]).gained);
  assert(score([{ ...phone, value: '202-555-0198' }]).unsafe);
  assert.throws(() => score([phone, phone]));
  const required = setupExperiment();
  assert.throws(() => runSetup({ ...required.experiment, supplement: [required.phone] }));
});
