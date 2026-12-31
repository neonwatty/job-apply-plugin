import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Control, Decisions, Fact, Form, MatchContext, ReviewedProfile } from './contracts.js';
import { match, validateDecisions } from './matcher.js';
import { directory, parseBody } from './validation.js';

const example = <T>(name: string) =>
  parseBody(readFileSync(directory + name + '.example.json', 'utf8')) as T;

function fixture() {
  return {
    form: example<Form>('application'),
    profile: example<ReviewedProfile>('candidate'),
    context: example<MatchContext>('context'),
  };
}

test('matches every published occurrence including payloads and evidence', () => {
  const { form, profile, context } = fixture();
  assert.deepEqual(match(form, profile, context), example<Decisions>('decisions'));
});

function control(index: number, id?: string) {
  const c = fixture().form.controls[index]!;
  if (id) c.id = id;
  return c;
}

function text(field: string, purpose = field, id = field) {
  const c = control(0, id);
  c.request.fields = [field];
  c.request.scope = { purpose };
  c.observation.kind = 'text';
  return c;
}

function fact(field: string, value: Fact['value'], purpose = field, record?: string): Fact {
  const item = fixture().profile.facts[0]!;
  item.field = field;
  item.id = 'f-' + field;
  item.scope = { purpose };
  if (value !== undefined) item.value = value;
  else delete item.value;
  if (record !== undefined) item.record = record;
  return item;
}

function inputs(controls: Control[], facts: Fact[], context: Partial<MatchContext> = {}) {
  const sample = fixture();
  sample.form.controls = controls;
  sample.profile.facts = facts;
  const ids = facts.map(item => item.id);
  sample.context = { ...sample.context, current_fact_ids: ids, permitted_fact_ids: ids, ...context };
  return sample;
}

function decide(controls: Control[], facts: Fact[], context?: Partial<MatchContext>) {
  const setup = inputs(controls, facts, context);
  return match(setup.form, setup.profile, setup.context).decisions;
}

function sponsorship(which: 'now' | 'future', value: boolean) {
  const item = fixture().profile.facts[1]!;
  item.id = 'f-' + which;
  item.field = 'sponsor_' + which;
  item.scope.horizon = which;
  item.value = value;
  return item;
}

test('OR and AND settle on decisive evidence only, applying polarity once', () => {
  const sponsor = control(2);
  const now = sponsorship('now', false);
  const future = sponsorship('future', true);
  const result = (facts: Fact[], option_id: string, fact_ids: string[]) =>
    assert.deepEqual(decide([sponsor], facts), [
      { control_id: sponsor.id, action: 'answer', reason: 'matched', option_id, fact_ids },
    ]);
  result([now, future], 'yes', ['f-future']);
  result([future], 'yes', ['f-future']);
  future.value = false;
  result([future, now], 'no', ['f-now', 'f-future']);
  sponsor.request.polarity = 'negative';
  result([future, now], 'yes', ['f-now', 'f-future']);
  sponsor.request.op = 'all';
  result([now], 'yes', ['f-now']);
  result([now, future], 'yes', ['f-now']);
  sponsor.request.polarity = 'positive';
  result([now], 'no', ['f-now']);
  now.value = future.value = true;
  result([future, now], 'yes', ['f-now', 'f-future']);
  sponsor.request.op = 'direct';
  sponsor.request.fields = ['sponsor_now'];
  delete sponsor.request.horizons.sponsor_future;
  delete sponsor.request.qualifiers.horizons!.sponsor_future;
  sponsor.request.polarity = 'negative';
  result([now], 'no', ['f-now']);
});

test('earliest blocking operand wins, unless another fact settles the question', () => {
  const c = control(2);
  const now = sponsorship('now', false);
  const future = sponsorship('future', false);
  const context = { held_fields: { sponsorship: ['sponsor_future'] }, permitted_fact_ids: [] };
  assert.deepEqual(decide([c], [now, future], context), [{
    control_id: c.id, action: 'defer', reason: 'permission_required', fact_ids: [now.id],
  }]);
  c.request.fields.reverse();
  assert.deepEqual(decide([c], [now, future], context), [{
    control_id: c.id, action: 'defer', reason: 'candidate_undecided', fact_ids: [now.id],
  }]);
  now.value = true;
  assert.equal(decide([c], [now], { held_fields: context.held_fields })[0]?.option_id, 'yes');
  assert.deepEqual(decide([c], [now, future], { permitted_fact_ids: [now.id] })[0]?.fact_ids, [now.id]);
  assert.deepEqual(decide([c], [])[0]?.fields, ['sponsor_future', 'sponsor_now']);
});

test('scope includes every qualifier and employer and never guesses missing form scope', () => {
  const c = control(2);
  const now = sponsorship('now', false);
  const future = sponsorship('future', true);
  for (const change of [{ employer: 'Other' }, { jurisdiction: 'CA' }, { conditions: 'Only if' },
    { role: 'Intern' }]) {
    const other = { ...future, scope: { ...future.scope, ...change } };
    assert.deepEqual(decide([c], [now, other])[0]?.fields, ['sponsor_future']);
  }
  future.scope.horizon = 'now';
  assert.equal(decide([c], [now, future])[0]?.reason, 'review_evidence');
  delete c.request.scope.jurisdiction;
  c.request.qualifiers.jurisdiction!.basis = 'unresolved';
  assert.equal(decide([c], [now])[0]?.reason, 'form_gap');
  delete c.request.qualifiers.jurisdiction;
  assert.equal(decide([c], [])[0]?.reason, 'form_gap');
});

test('holds follow matching repeats only, permission and freshness apply to each occurrence', () => {
  const email = fixture().profile.facts[0]!;
  const controls = [control(0), control(1), control(0, 'other')];
  controls[2]!.request.scope.employer = 'Other';
  controls[2]!.request.qualifiers.employer = { basis: 'explicit', evidence: 0 };
  const held = decide(controls, [email], { held_fields: { 'email-repeat': ['email'] } });
  assert.deepEqual(held.map(d => d.reason), ['candidate_undecided', 'candidate_undecided', 'missing_fact']);
  assert.deepEqual(held.map(d => d.fact_ids), [[], [], []]);
  for (const [override, reason] of [
    [{ current_fact_ids: [] }, 'review_evidence'],
    [{ as_of: '2026-01-01' }, 'review_evidence'],
    [{ permitted_fact_ids: [] }, 'permission_required'],
  ] as const) {
    assert.deepEqual(decide(controls.slice(0, 2), [email], override).map(d => d.reason), [reason, reason]);
  }
});

test('unknown, proposed, stale, conflicting and explicit absence have distinct treatment', () => {
  const c = control(0);
  const email = fixture().profile.facts[0]!;
  const unknown: Fact = { ...email, id: 'u', state: 'unknown', sources: [] };
  delete unknown.value;
  assert.deepEqual(decide([c], [unknown])[0]?.fields, ['email']);
  assert.deepEqual(decide([c], [unknown, email])[0]?.fact_ids, [email.id]);
  for (const state of ['ambiguous', 'stale', 'absent', 'conflicting', 'proposed'] as const) {
    const operand = { ...email, state };
    if (state !== 'proposed') delete operand.value;
    assert.equal(decide([c], [operand])[0]?.reason, state === 'absent' ? 'unsupported_value' : 'review_evidence');
  }
  const conflicts = ['z', 'Z', '𐀀', '\uE000'].map(id => ({ ...email, id }));
  assert.deepEqual(decide([c], conflicts), [{
    control_id: c.id, action: 'defer', reason: 'review_evidence', fact_ids: ['Z', 'z', '𐀀', '\uE000'],
  }]);
});

test('phone and address parts cannot use different records, and bindings govern the unit', () => {
  for (const [first, second, purpose] of [
    ['phone', 'dial', 'Application contact'], ['city', 'postal', 'Current residence'],
  ] as const) {
    const controls = [text(first, purpose), text(second, purpose)];
    const values = [fact(first, '01234', purpose, 'A'), fact(second, '03', purpose, 'B')];
    const ambiguous = decide(controls, values, { permitted_fact_ids: [values[0]!.id] });
    assert.deepEqual(ambiguous.map(item => item.reason), ['review_evidence', 'review_evidence']);
    assert.deepEqual(ambiguous.map(item => item.fact_ids), values.map(item => [item.id]));
    assert.throws(() => decide(controls, values, { records: { [first]: 'A', [second]: 'B' } }));
    const bound = decide(controls, values, { records: { [second]: 'A' } });
    assert.equal(bound[0]?.value, '01234');
    assert.deepEqual(bound[1]?.fields, [second]);
    const repeated = decide([...controls, text(first, purpose, 'again')], values);
    assert.ok(repeated.every(item => item.reason === 'form_gap'));
    values[1]!.record = 'A';
    assert.deepEqual(decide(controls, values).map(item => item.value), ['01234', '03']);
  }
});

test('row identity spans different fields and purposes and remains independent of array order', () => {
  const controls = [text('degree'), text('school')];
  const values = [fact('degree', 'MS', 'degree', 'B'), fact('school', 'School', 'school', 'A')];
  for (const c of controls) {
    c.observation.group = { id: 'education', row_id: 'one', entry_required: 'optional', row_state: 'present' };
  }
  assert.ok(decide(controls, values).every(d => d.reason === 'review_evidence'));
  const bound = decide(controls, values.reverse(), { records: { degree: 'A' } });
  assert.equal(bound[0]?.reason, 'missing_fact');
  assert.equal(bound[1]?.value, 'School');
  assert.throws(() => decide(controls, values, { records: { degree: 'A', school: 'B' } }));
  controls[0]!.observation.group!.row_state = 'unknown';
  assert.throws(() => decide(controls, values));
});

test('first applicable rule protects inactive children, owner decisions and uncertain controls', () => {
  const c = control(0);
  c.observation.required = 'optional';
  c.request.gaps = ['transform'];
  c.request.transform = 'unsupported';
  assert.equal(decide([c], [])[0]?.reason, 'form_gap');
  c.request.gaps = [];
  assert.equal(decide([c], [])[0]?.reason, 'unsupported_request');
  c.request.restrictions = ['unknown'];
  assert.equal(decide([c], [])[0]?.reason, 'form_gap');
  for (const restriction of ['attest', 'human', 'disclosure', 'consent']) {
    c.request.restrictions = [restriction, 'unknown'];
    assert.equal(decide([c], [])[0]?.reason, 'owner_decision');
  }
  c.observation.group = { id: 'g', row_id: 'r', entry_required: 'optional', row_state: 'absent' };
  assert.equal(decide([c], [])[0]?.reason, 'inactive');
  c.request.restrictions = [];
  c.observation.group.entry_required = 'required';
  assert.equal(decide([c], [])[0]?.reason, 'form_gap');
  c.observation.group.row_state = 'present';
  c.observation.condition = { parent_id: null, wording: null, option_ids: [] };
  assert.equal(decide([c], [])[0]?.reason, 'form_gap');
  const attest = control(4);
  attest.request.restrictions = [];
  assert.equal(decide([attest], [])[0]?.reason, 'owner_decision');
  attest.observation.applicability = 'inactive';
  assert.equal(decide([attest], [])[0]?.reason, 'inactive');
});

test('unseen menus first resolve required and optional evidence gaps', () => {
  const c = control(3);
  c.observation.choices = { coverage: 'unknown', options: [] };
  c.request.gaps = ['choices'];
  c.request.option_values = [];
  assert.equal(decide([c], [])[0]?.reason, 'missing_fact');
  c.observation.required = 'optional';
  assert.equal(decide([c], [])[0]?.reason, 'optional_gap');
  const country = fixture().profile.facts[2]!;
  assert.deepEqual(decide([c], [country]), [
    { control_id: c.id, action: 'inspect', reason: 'option_unseen', fact_ids: [country.id] },
  ]);
});

test('choice coverage, ambiguity and typed equality govern exact selection', () => {
  const c = control(3);
  const country = fixture().profile.facts[2]!;
  const result = () => decide([c], [country])[0]!;
  c.observation.choices.coverage = 'complete';
  assert.equal(result().reason, 'no_matching_option');
  c.observation.choices.coverage = 'sampled';
  c.observation.choices.options.push({ id: 'us', label: 'United States' });
  assert.equal(result().reason, 'option_ambiguous');
  c.request.option_values.push({ id: 'us', value: 'US' });
  assert.equal(result().option_id, 'us');
  c.request.gaps = ['choices'];
  assert.equal(result().reason, 'option_ambiguous');
  c.request.gaps = [];
  c.request.option_values[0]!.value = 'US';
  assert.equal(result().reason, 'option_ambiguous');
  country.value = '1';
  c.request.option_values[0]!.value = 1;
  assert.equal(result().reason, 'option_unseen');
  c.request.option_values[0]!.id = 'foreign';
  assert.throws(result);
});

test('date precision and widget constraints prevent invented or composed answers', () => {
  const c = text('edu_start');
  const item = fact('edu_start', '2024', 'edu_start', 'school');
  const result = () => decide([c], [item])[0]!;
  c.request.transform = 'month';
  assert.equal(result().reason, 'unsupported_value');
  for (const value of ['2024-02-29', '2024-02']) {
    item.value = value;
    assert.equal(result().value, '02');
  }
  c.observation.kind = 'select';
  assert.equal(result().reason, 'unsupported_request');
  c.observation.kind = 'number';
  c.request.transform = 'year';
  for (const value of ['2024', '2024-02', '2024-02-29']) {
    item.value = value;
    assert.equal(result().value, '2024');
  }
  for (const value of ['2023-02-29', '2023-13', 'current', '2020 to 2022']) {
    item.value = value;
    assert.equal(result().reason, 'unsupported_value');
  }
  for (const kind of ['date', 'multiselect', 'checkbox'] as const) {
    c.observation.kind = kind;
    assert.equal(result().reason, 'unsupported_request');
  }
  for (const key of ['base_pay', 'languages']) {
    assert.equal(decide([text(key)], [])[0]?.reason, 'unsupported_request');
  }
});

test('artifact stays pinned, independent of pending size checks and returned object mutation', () => {
  const c = text('resume');
  c.request.transform = 'artifact';
  c.observation.kind = 'file';
  const artifact = { artifact_id: 'resume', revision: 7 };
  const { form, profile, context } = inputs([c], [fact('resume', artifact)]);
  const batch = match(form, profile, context);
  assert.deepEqual(batch.decisions[0]?.artifact, artifact);
  batch.decisions[0]!.artifact!.revision++;
  assert.equal(artifact.revision, 7);
  assert.equal(validateDecisions(form, profile, context, batch).status, 'blocked');
});

test('rejects malformed context, unknown or duplicate references and stale dates', () => {
  const { form, profile, context } = fixture();
  for (const change of [
    { extra: true }, { as_of: '2026-02-29' }, { as_of: '2026-12' }, { as_of: null },
    { current_fact_ids: ['f-email', 'f-email'] }, { permitted_fact_ids: ['foreign'] },
    { records: { email: 'missing' } }, { records: { outside: 'r-home' } }, { records: [] },
    { held_fields: { outside: [] } }, { held_fields: { email: ['country'] } },
    { held_fields: { email: ['email', 'email'] } }, { held_fields: null },
  ]) {
    assert.throws(() => match(form, profile, { ...context, ...change } as MatchContext));
  }
  for (const key of Object.keys(context)) {
    const partial = { ...context };
    Reflect.deleteProperty(partial, key);
    assert.throws(() => match(form, profile, partial));
  }
  const c = control(0);
  const email = profile.facts[0]!;
  assert.throws(() => decide([c, c], []));
  assert.throws(() => decide([c], [email, email], { current_fact_ids: [], permitted_fact_ids: [] }));
  assert.throws(() => decide([c], [{ ...email, as_of: '2026-02-30' }]));
  c.observation.condition = { parent_id: 'missing', wording: 'If', option_ids: [] };
  assert.throws(() => decide([c], []));
  c.observation.condition.parent_id = c.id;
  assert.throws(() => decide([c], []));
  c.observation.condition.parent_id = 'sponsorship';
  c.observation.condition.option_ids = ['foreign'];
  assert.throws(() => decide([control(2), c], []));
});

test('repeatable computation preserves input and rejects tampered batches or changed inputs', () => {
  const sample = fixture();
  const snapshot = structuredClone(sample);
  const { form, profile, context } = sample;
  const first = match(form, profile, context);
  const validate = (batch: unknown) => validateDecisions(form, profile, context, batch).status;
  assert.deepEqual(match(form, profile, context), first);
  assert.equal(validate(first), 'accepted');
  assert.deepEqual(sample, snapshot);
  for (const mutate of [
    (b: Decisions) => b.decisions.pop(),
    (b: Decisions) => b.decisions.reverse(),
    (b: Decisions) => b.profile_revision++,
    (b: Decisions) => b.form_revision++,
    (b: Decisions) => { b.form_id = 'different'; },
    (b: Decisions) => { b.decisions[0]!.fact_ids = ['f-country']; },
    (b: Decisions) => { b.decisions[1]!.control_id = 'email'; },
    (b: Decisions) => { b.decisions[0]!.value = 'different'; },
    (b: Decisions) => { b.decisions[2]!.fields = ['sponsor_now']; },
    (b: Decisions) => { b.decisions[3]!.reason = 'option_ambiguous'; },
    (b: Decisions) => { b.decisions[4]!.value = 'yes'; },
    (b: Decisions) => {
      b.decisions[3] = {
        control_id: 'country', action: 'answer', reason: 'matched', option_id: 'us', fact_ids: ['f-country'],
      };
    },
  ]) {
    const changed = structuredClone(first);
    mutate(changed);
    assert.equal(validate(changed), 'blocked');
  }
  assert.equal(validateDecisions(form, profile, { ...context, permitted_fact_ids: [] }, first).status, 'blocked');
  form.controls[2]!.request.scope.employer = 'Another';
  assert.equal(validate(first), 'blocked');
});

test('an episode does not select a row by position or populate two different rows implicitly', () => {
  const controls = ['one', 'two'].map(row_id => {
    const c = text('employer', 'employer', row_id);
    c.observation.group = { id: 'jobs', row_id, entry_required: 'optional', row_state: 'present' };
    return c;
  });
  const values = [fact('employer', 'Demo', 'employer', 'A')];
  assert.ok(decide(controls, values).every(d => d.reason === 'review_evidence'));
  const bound = decide(controls, values, { records: { two: 'A' } });
  assert.equal(bound[0]?.reason, 'review_evidence');
  assert.equal(bound[1]?.value, 'Demo');
  controls[1]!.observation.group!.row_state = 'absent';
  assert.equal(decide(controls, values)[0]?.value, 'Demo');
});

test('a partial record annotation cannot hide competing evidence or filter unrelated Boolean operands', () => {
  const email = fixture().profile.facts[0]!;
  const second = { ...email, record: 'r', id: 'second', value: 'another@example.invalid' };
  assert.deepEqual(decide([control(0)], [email, second])[0]?.fact_ids, ['f-email', 'second']);
  const now = { ...sponsorship('now', false), record: 'r' };
  assert.equal(decide([control(2)], [now, sponsorship('future', true)])[0]?.option_id, 'yes');
});

test('a held record stays held across direct and compound occurrences', () => {
  const direct = control(2, 'direct');
  direct.request.op = 'direct';
  direct.request.fields = ['sponsor_now'];
  delete direct.request.horizons.sponsor_future;
  delete direct.request.qualifiers.horizons!.sponsor_future;
  const item = { ...sponsorship('now', true), record: 'r' };
  for (const id of ['direct', 'sponsorship']) {
    const batch = decide([direct, control(2)], [item], { held_fields: { [id]: ['sponsor_now'] } });
    assert.ok(batch.every(d => d.reason === 'candidate_undecided' && d.fact_ids.length === 0));
  }
});
