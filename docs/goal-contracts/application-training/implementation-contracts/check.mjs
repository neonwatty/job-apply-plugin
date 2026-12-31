// Offline contract check. Only the published fictional example and the fixed dictionaries are read.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const text = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(text(path));
const study = '../application-collection/schema-01/';
const formSchema = json('application.schema.json');
const profileSchema = json(study + 'candidate.schema.json');
const decisionSchema = json('decisions.schema.json');
const ajv = new Ajv2020({ strict: true, strictRequired: false });
const validators = {
  form: ajv.compile(formSchema),
  draft: ajv.compile(profileSchema),
  profile: ajv.compile(profileSchema),
  batch: ajv.compile(decisionSchema),
};

function dictionary(file, ...lists) {
  // The first CSV column contains simple unquoted codes. Ignore descriptive text.
  const keys = text(study + file).trimEnd().split(/\r?\n/).slice(1).map(row => row.split(',')[0]);
  assert.equal(new Set(keys).size, keys.length);
  for (const list of lists) assert.deepEqual([...list].sort(), [...keys].sort(), file);
}

const factVariants = profileSchema.$defs.fact.allOf.find(rule => rule.oneOf).oneOf;
const booleanKeys = factVariants.find(rule => rule.properties.value.type === 'boolean').properties.field.enum;
assert.deepEqual(formSchema.$defs.booleanField.enum, booleanKeys);
dictionary('fields.csv',
  formSchema.$defs.field.enum,
  factVariants.flatMap(branch => branch.properties.field.enum),
  decisionSchema.$defs.ask.properties.fields.items.enum);
dictionary('contexts.csv', formSchema.$defs.context.enum);
dictionary('phase-04-5/topics.csv', formSchema.$defs.topic.enum);

const example = {
  context: json('context.example.json'),
  form: json('application.example.json'),
  draft: json('candidate.proposal.example.json'),
  profile: json('candidate.example.json'),
  batch: json('decisions.example.json'),
};

function checkCandidate(draft, profile) {
  // For this one approval, review changes only the three states.
  const reviewed = structuredClone(draft);
  assert.equal(reviewed.facts.length, 3);
  assert.deepEqual(reviewed.role_evidence, []);
  for (const fact of reviewed.facts) {
    assert.equal(fact.state, 'proposed', 'extractor cannot confirm');
    fact.state = 'confirmed';
  }
  assert.deepEqual(profile, reviewed, 'review must preserve the approved evidence');
  const facts = new Map(profile.facts.map(fact => [fact.id, fact]));
  assert.equal(facts.size, 3);
  for (const [id, field, value, locator] of [
    ['f-email', 'email', 'case@example.invalid', 'answer-A'],
    ['f-now', 'sponsor_now', false, 'answer-B'],
    ['f-country', 'country', 'US', 'answer-C'],
  ]) {
    const fact = facts.get(id);
    assert.ok(fact, id);
    assert.equal(fact.field, field);
    assert.equal(fact.value, value);
    assert.equal(fact.as_of, '2026-12-29');
    assert.deepEqual(fact.sources, [{ source: 'demo-intake', revision: 1, locator }]);
  }
  return facts;
}

const expected = [
  ['email', 'answer', 'matched', ['f-email']],
  ['email-repeat', 'answer', 'matched', ['f-email']],
  ['sponsorship', 'ask', 'missing_fact', ['f-now']],
  ['country', 'inspect', 'option_unseen', ['f-country']],
  ['attest', 'defer', 'owner_decision', []],
  ['optional-link', 'skip', 'optional_gap', []],
];

function checkControl(control, index) {
  const { observation: obs, request } = control;
  const image = ['contact', 'contact', '3', '4-menu'][index];
  const locators = ['text/' + (index + 1)];
  if (image) locators.push('image/' + image);
  assert.deepEqual(obs.sources, locators.map(locator => ({ source: 'demo-view', revision: 1, locator })));
  assert.equal(obs.applicability, 'active');
  assert.equal(obs.required, index === 5 ? 'optional' : 'required');
  const { horizons = {}, ...scope } = request.qualifiers;
  assert.deepEqual(Object.keys(scope).sort(), Object.keys(request.scope).sort());
  assert.deepEqual(Object.keys(horizons).sort(), Object.keys(request.horizons).sort());
  for (const ref of [...obs.instructions, ...Object.values(scope), ...Object.values(horizons)]) {
    assert.ok(obs.sources[ref.evidence], 'invalid evidence index');
  }
  if (obs.choices.evidence !== undefined) assert.ok(obs.sources[obs.choices.evidence]);
  const ids = obs.choices.options.map(option => option.id);
  assert.equal(ids.length, new Set(ids).size);
  assert.deepEqual(request.option_values.map(option => option.id), ids, 'option mapping');
  assert.equal(request.polarity, 'positive');
  assert.deepEqual(request.gaps, []);
  assert.deepEqual(request.restrictions, index === 4 ? ['attest'] : [], 'restrictions');
  assert.equal(request.transform,
    ['identity', 'identity', 'boolean_choice', 'choice', 'none', 'identity'][index],
    'transform');
}

function checkExample({ form, draft, profile, batch, context }) {
  for (const [key, validate] of Object.entries(validators)) {
    assert.ok(validate({ form, draft, profile, batch }[key]), key + ' ' + ajv.errorsText(validate.errors));
  }
  const facts = checkCandidate(draft, profile);
  assert.deepEqual(context, {
    as_of: '2026-12-29',
    current_fact_ids: [...facts.keys()],
    permitted_fact_ids: [...facts.keys()],
    records: {},
    held_fields: {},
  }, 'one shared pool of facts');
  assert.equal(batch.form_id, form.form_id);
  assert.equal(batch.profile_id, profile.profile_id);
  assert.equal(batch.form_revision, form.revision, 'stale form');
  assert.equal(batch.profile_revision, profile.revision, 'stale profile');
  assert.deepEqual(form.controls.map(c => c.id), expected.map(row => row[0]), 'occurrence IDs');
  assert.deepEqual(batch.decisions.map(d => d.control_id), form.controls.map(c => c.id), 'coverage');
  for (const [i, d] of batch.decisions.entries()) {
    const control = form.controls[i];
    checkControl(control, i);
    const { request } = control;
    for (const id of d.fact_ids) {
      const fact = facts.get(id);
      assert.ok(fact && request.fields.includes(fact.field), 'unrelated fact');
      const scope = { ...request.scope };
      if (request.horizons[fact.field]) scope.horizon = request.horizons[fact.field];
      assert.deepEqual(fact.scope, scope, 'wrong scope');
    }
    if ('option_id' in d) {
      assert.ok(request.option_values.some(option => option.id === d.option_id), 'unseen option');
    }
    assert.deepEqual([d.control_id, d.action, d.reason, d.fact_ids], expected[i], 'expected decision');
    if (d.action === 'answer') assert.equal(d.value, facts.get('f-email').value);
    if (d.action === 'ask') assert.deepEqual(d.fields, ['sponsor_future'], 'ask only missing fact');
  }
  const [first, repeat, sponsor, country, attest, portfolio] = form.controls;
  for (const { request } of [first, repeat]) {
    assert.equal(request.op, 'direct');
    assert.equal(request.transform, 'identity');
  }
  assert.equal(sponsor.request.op, 'any');
  assert.deepEqual(sponsor.request.fields, ['sponsor_now', 'sponsor_future']);
  assert.deepEqual(sponsor.request.horizons, { sponsor_now: 'now', sponsor_future: 'future' });
  assert.deepEqual(sponsor.request.option_values, [{ id: 'yes', value: true }, { id: 'no', value: false }]);
  assert.equal(country.observation.choices.coverage, 'sampled');
  assert.deepEqual(country.request.option_values, [{ id: 'ca', value: 'CA' }]);
  assert.deepEqual(attest.request.contexts, ['attest']);
  assert.deepEqual(portfolio.request.fields, ['portfolio']);
}

checkExample(example);

// Separately exercise shape and cross-record failures without touching any files.
const mutations = [
  [/form /, ({ form }) => { form.controls[0].observation.required = true; }],
  [/form /, ({ form }) => { form.controls[0].request.fields = ['new_field']; }],
  [/draft /, ({ draft }) => { draft.facts[1].value = 'false'; }],
  [/draft /, ({ draft }) => { delete draft.facts[1].scope.horizon; }],
  [/draft /, ({ draft }) => { delete draft.facts[2].record; }],
  [/extractor cannot confirm/, ({ draft }) => { draft.facts[0].state = 'confirmed'; }],
  [/review must preserve/, ({ profile }) => { profile.facts[1].value = true; }],
  [/shared pool/, ({ context }) => { context.permitted_fact_ids = { email: ['f-email'] }; }],
  [/stale profile/, ({ batch }) => { batch.profile_revision++; }],
  [/occurrence IDs/, ({ form }) => { form.controls[1].id = 'email'; }],
  [/coverage/, ({ batch }) => { batch.decisions.splice(1, 1); }],
  [/invalid evidence index/, ({ form }) => { form.controls[0].request.qualifiers.purpose.evidence = 9; }],
  [/restrictions/, ({ form }) => { form.controls[0].request.restrictions = ['human']; }],
  [/transform/, ({ form }) => { form.controls[3].request.transform = 'identity'; }],
  [/wrong scope/, ({ form }) => { form.controls[2].request.scope.employer = 'Another'; }],
  [/unrelated fact/, ({ batch }) => { batch.decisions[0].fact_ids = ['f-country']; }],
  [/ask only missing/, ({ batch }) => { batch.decisions[2].fields = ['sponsor_now']; }],
  [/expected decision/, ({ batch }) => {
    batch.decisions[2] = {
      control_id: 'sponsorship', action: 'answer', reason: 'matched', fact_ids: ['f-now'], option_id: 'no',
    };
  }],
  [/unseen option/, ({ batch }) => {
    batch.decisions[3] = {
      control_id: 'country', action: 'answer', reason: 'matched', fact_ids: ['f-country'], option_id: 'us',
    };
  }],
  [/batch /, ({ batch }) => { batch.decisions[0].option_id = 'extra'; }],
  [/batch /, ({ batch }) => { batch.decisions[4].value = 'yes'; }],
];

for (const [expectedError, change] of mutations) {
  const copy = structuredClone(example);
  change(copy);
  assert.throws(() => checkExample(copy), expectedError);
}
console.log('Three schemas agree with the fixed vocabulary. Six expected decisions checked.');
console.log(mutations.length, 'invalid variants rejected. This checks the example only.');
