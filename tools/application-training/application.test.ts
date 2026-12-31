import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateApplication } from './application.js';
import { evidenceKey } from './contracts.js';
import type { Evidence, ExtractionRequest, Form, Issue, Result, View } from './contracts.js';
import { directory, Extraction } from './validation.js';

function fixture() {
  const form: Form = JSON.parse(readFileSync(directory + 'application.example.json', 'utf8'));
  const refs = new Map<string, Evidence>();
  for (const { observation } of form.controls) {
    for (const source of observation.sources) refs.set(evidenceKey(source), { ...source });
  }
  const request: ExtractionRequest = {
    version: '0.1', operation_id: 'one', target: { kind: 'application', form_id: 'demo-form', revision: 1 },
    sources: [...refs.values()],
  };
  const views = request.sources.map((source, order): View => ({
    ...source, order, step: 'apply', capture: source.locator.endsWith('menu') ? 'menu' : 'page',
    modality: source.locator.startsWith('image/') ? 'image' : 'text', available: true,
  }));
  const validate = (body = JSON.stringify(form)) => validateApplication(request, views, body);
  return { form, request, views, validate };
}

function failure(result: Result<Form>, path: string, rule: Issue['rule'] = 'consistency') {
  assert.equal(result.status, 'repair');
  assert.equal(result.issue.path, path);
  assert.equal(result.issue.rule, rule);
  return result.issue;
}

function passes(result: Result<Form>, form: Form, missing: string[] = []) {
  assert.deepEqual(result, { status: 'accepted', value: form, coverageIssues: missing });
}

test('overlapping images support both distinct emails and a later menu in original form order', () => {
  const { form, validate } = fixture();
  passes(validate(), form);
  form.controls[1]!.id = 'email';
  failure(validate(), '/controls/1/id', 'identity');
});

test('rejects wrong IDs, stale revisions, duplicate keys and invalid schema with pinned evidence', () => {
  const { form, validate } = fixture();
  failure(validate('{"version":"0.1","version":"0.1"}'), '', 'syntax');
  failure(validate(JSON.stringify({ ...form, form_id: 'different' })), '/form_id', 'identity');
  failure(validate(JSON.stringify({ ...form, revision: 2 })), '/revision', 'identity');
  const badMarker = JSON.stringify(form).replace('"required":"required"', '"required":true');
  const issue = failure(validate(badMarker), '/controls/0/observation/required', 'schema');
  assert.deepEqual(issue.evidence, form.controls[0]!.observation.sources);
});

test('only exact pins resolve including an image-only control and local evidence indexes', () => {
  const { form, validate } = fixture();
  const obs = form.controls[3]!.observation;
  obs.sources.reverse();
  obs.choices.evidence = 0;
  passes(validate(), form);
  obs.sources[0]!.revision++;
  failure(validate(), '/controls/3/observation/sources/0', 'reference');
  obs.sources[0]!.revision--;
  obs.step = 'other';
  failure(validate(), '/controls/3/observation/step', 'reference');
  obs.step = 'apply';
  obs.choices.evidence = 2;
  failure(validate(), '/controls/3/observation/choices/evidence', 'reference');
  obs.choices.evidence = 0;
  obs.instructions.push({ kind: 'notice', text: 'Stored privately.', evidence: 2 });
  failure(validate(), '/controls/3/observation/instructions/0/evidence', 'reference');
  obs.instructions[0]!.evidence = 1;
  obs.sources[0]!.locator += '#guess';
  failure(validate(), '/controls/3/observation/sources/0', 'reference');
});

test('coverage issues stay outside partial forms and empty inventories block', () => {
  const { form, views, validate } = fixture();
  const removed = form.controls.pop()!;
  const missingIndex = views.length - 1;
  views[missingIndex]!.available = false;
  passes(validate(), form, [`missing_view:${missingIndex}`]);
  views.pop();
  passes(validate(), form, [`missing_view:${missingIndex}`]);
  form.controls.push(removed);
  failure(validate(), '/controls/5/observation/sources/0', 'reference');
  form.controls = [];
  assert.deepEqual(validate(), { status: 'blocked', reason: 'no_observed_controls' });
  views.length = 0;
  assert.equal(validate().status, 'blocked');
});

test('unassigned, duplicate and internally contradictory manifest entries block', () => {
  const { views, validate } = fixture();
  views.push({ ...views[0]! });
  assert.equal(validate().status, 'blocked');
  views[views.length - 1]!.locator = 'unassigned';
  assert.equal(validate().status, 'blocked');
  views.pop();
  views[0]!.rows = { r: 'present' };
  views[1]!.rows = { r: 'absent' };
  assert.equal(validate().status, 'blocked');
});

test('required children stay required in an optional row and row pins are enforced', () => {
  const { form, views, validate } = fixture();
  const first = form.controls[0]!.observation;
  const repeat = form.controls[1]!.observation;
  views[0]!.rows = { r: 'absent' };
  first.group = { id: 'mail', row_id: 'r', entry_required: 'optional', row_state: 'absent' };
  first.applicability = 'inactive';
  repeat.group = { ...first.group };
  repeat.applicability = 'inactive';
  passes(validate(), form);
  repeat.group.entry_required = 'required';
  failure(validate(), '/controls/1/observation/group/entry_required');
  repeat.group.entry_required = 'optional';
  repeat.group.row_state = 'present';
  failure(validate(), '/controls/1/observation/group/row_state');
  views[0]!.rows.r = 'present';
  failure(validate(), '/controls/0/observation/group/row_state');
  first.group.row_state = 'present';
  failure(validate(), '/controls/0/observation/applicability');
  first.applicability = repeat.applicability = 'active';
  passes(validate(), form);
});

test('an absent required row and unreadable markers need inspection', () => {
  const { form, validate } = fixture();
  const { observation: obs, request } = form.controls[0]!;
  obs.group = { id: 'mail', row_id: 'r', entry_required: 'required', row_state: 'absent' };
  obs.applicability = 'unknown';
  obs.required = 'unknown';
  failure(validate(), '/controls/0/request/gaps');
  request.gaps = ['required', 'group'];
  passes(validate(), form);
  obs.applicability = 'inactive';
  failure(validate(), '/controls/0/observation/applicability');
});

test('unverified parent choices cannot activate a child or support skipping it', () => {
  const { form, views, validate } = fixture();
  const { observation: obs, request } = form.controls[5]!;
  obs.condition = { parent_id: 'sponsorship', option_ids: ['yes'], wording: 'If yes' };
  obs.applicability = 'unknown';
  failure(validate(), '/controls/5/request/gaps');
  request.gaps = ['condition'];
  passes(validate(), form);
  obs.applicability = 'inactive';
  failure(validate(), '/controls/5/observation/applicability');
  views[0]!.verifiedOptions = { sponsorship: 'no' };
  request.gaps = [];
  passes(validate(), form);
  views[0]!.verifiedOptions.sponsorship = 'yes';
  obs.applicability = 'active';
  passes(validate(), form);
  obs.condition.option_ids = ['unseen'];
  failure(validate(), '/controls/5/observation/condition/option_ids/0', 'reference');
  obs.condition = { parent_id: null, option_ids: [], wording: 'If applicable' };
  obs.applicability = 'unknown';
  request.gaps = ['condition'];
  passes(validate(), form);
});

test('detects dangling parents and the closing edge of a cycle, including forward references', () => {
  const { form, validate } = fixture();
  const first = form.controls[0]!.observation;
  first.condition = { parent_id: 'missing', option_ids: [], wording: null };
  failure(validate(), '/controls/0/observation/condition/parent_id', 'reference');
  first.condition.parent_id = 'email-repeat';
  form.controls[1]!.observation.condition = { parent_id: 'email', option_ids: [], wording: null };
  failure(validate(), '/controls/1/observation/condition/parent_id');
});

test('preserves restrictions across a section and keeps a neighboring privacy notice separate', () => {
  const { form, validate } = fixture();
  for (const { observation, request } of form.controls.slice(0, 2)) {
    observation.instructions.push({ kind: 'instruction', text: 'Complete personally.', evidence: 1 });
    request.restrictions = ['human'];
  }
  form.controls[2]!.observation.instructions.push({ kind: 'notice', text: 'Privacy policy', evidence: 0 });
  passes(validate(), form);
  form.controls[4]!.request.restrictions = [];
  failure(validate(), '/controls/4/request/restrictions');
});

test('late residence instruction, unresolved jurisdiction and negative polarity remain distinct', () => {
  const { form, validate } = fixture();
  form.controls[3]!.observation.instructions.push({
    kind: 'validation', text: 'Use current residence only.', evidence: 1,
  });
  const req = form.controls[2]!.request;
  req.polarity = 'negative';
  delete req.qualifiers.jurisdiction;
  failure(validate(), '/controls/2/request/qualifiers/jurisdiction');
  req.qualifiers.jurisdiction = { basis: 'unresolved', evidence: 1 };
  failure(validate(), '/controls/2/request/scope/jurisdiction');
  delete req.scope.jurisdiction;
  failure(validate(), '/controls/2/request/gaps');
  req.gaps = ['scope'];
  passes(validate(), form);
  req.option_values[0]!.value = false;
  failure(validate(), '/controls/2/request/option_values/0/value');
});

test('rejects reversed horizons, extra operands and missing or out-of-range qualifier evidence', () => {
  const { form, validate } = fixture();
  const req = form.controls[2]!.request;
  req.horizons.sponsor_future = 'now';
  failure(validate(), '/controls/2/request/horizons/sponsor_future');
  req.horizons.sponsor_future = 'future';
  req.horizons.work_auth = 'now';
  failure(validate(), '/controls/2/request/horizons/work_auth');
  delete req.horizons.work_auth;
  req.qualifiers.horizons!.sponsor_now!.evidence = 2;
  failure(validate(), '/controls/2/request/qualifiers/horizons/sponsor_now/evidence', 'reference');
  delete req.qualifiers.horizons!.sponsor_now;
  delete req.horizons.sponsor_now;
  failure(validate(), '/controls/2/request/qualifiers/horizons/sponsor_now');
  req.qualifiers.horizons!.sponsor_now = { basis: 'unresolved', evidence: 0 };
  req.gaps = ['scope'];
  passes(validate(), form);
  req.scope.role = 'Engineer';
  failure(validate(), '/controls/2/request/qualifiers/role');
});

test('unmapped, unseen and ambiguous options stay inspectable without inventing a value', () => {
  const { form, validate } = fixture();
  const { request, observation } = form.controls[3]!;
  request.option_values = [];
  passes(validate(), form);
  // Only independent source review can identify a plausible extra label.
  observation.choices.options.push({ id: 'other', label: 'Other' });
  passes(validate(), form);
  observation.choices = { coverage: 'unknown', options: [] };
  failure(validate(), '/controls/3/request/gaps');
  request.gaps = ['choices'];
  passes(validate(), form);
  observation.choices.coverage = 'none';
  failure(validate(), '/controls/3/observation/choices/coverage');
});

test('checks local option IDs, mappings and value types independently', () => {
  const { form, validate } = fixture();
  const { request, observation } = form.controls[3]!;
  observation.choices.options.push({ id: 'ca', label: 'Another' });
  failure(validate(), '/controls/3/observation/choices/options/1/id');
  observation.choices.options.pop();
  request.option_values.push({ id: 'ca', value: 'CA' });
  failure(validate(), '/controls/3/request/option_values/1/id');
  request.option_values[1]!.id = 'us';
  failure(validate(), '/controls/3/request/option_values/1/id', 'reference');
  request.option_values.pop();
  request.option_values[0]!.value = 1;
  failure(validate(), '/controls/3/request/option_values/0/value');
});

test('a shortcut and one real upload yield one observed file, including its constraints', () => {
  const { form, validate } = fixture();
  const upload = form.controls[0]!;
  form.controls = [upload];
  upload.observation.kind = 'file';
  upload.observation.wording = 'Résumé';
  upload.observation.instructions = [{ kind: 'constraint', text: 'PDF up to 2 MB.', evidence: 1 }];
  upload.request.fields = ['resume'];
  upload.request.scope.purpose = 'resume';
  upload.request.transform = 'artifact';
  passes(validate(), form);
  upload.request.transform = 'identity';
  failure(validate(), '/controls/0/request/transform');
  upload.request.transform = 'unsupported';
  passes(validate(), form);
});

test('unknown meaning is valid with citations and gaps, unsupported conversions stay explicit', () => {
  const { form, validate } = fixture();
  const { observation, request } = form.controls[0]!;
  observation.wording = null;
  observation.kind = 'unknown';
  request.op = 'unresolved';
  request.fields = [];
  request.contexts = ['other'];
  request.scope = {};
  request.qualifiers.purpose = { basis: 'unresolved', evidence: 0 };
  request.restrictions = ['unknown'];
  request.transform = 'unsupported';
  request.polarity = 'unknown';
  request.gaps = ['meaning', 'kind', 'wording', 'scope', 'polarity', 'restriction'];
  passes(validate(), form);
  request.gaps.pop();
  failure(validate(), '/controls/0/request/gaps');
});

test('date components and boolean inputs must use a compatible widget and field', () => {
  const { form, validate } = fixture();
  const { request, observation } = form.controls[0]!;
  observation.kind = 'number';
  request.fields = ['high_grad'];
  request.scope.purpose = 'high_grad';
  request.transform = 'year';
  passes(validate(), form);
  request.transform = 'month';
  failure(validate(), '/controls/0/request/transform');
  request.fields = ['job_end'];
  request.scope.purpose = 'job_end';
  passes(validate(), form);
  observation.kind = 'date';
  failure(validate(), '/controls/0/request/transform');
  request.transform = 'unsupported';
  passes(validate(), form);
  form.controls[2]!.request.fields = ['email', 'sponsor_future'];
  assert.equal(validate().status, 'repair');
});

test('same deterministic issue stops the shared repair loop on unchanged evidence', () => {
  const { request, views, form } = fixture();
  const pins = {
    target: request.target, sources: request.sources, allowed: true, recipient: 'demo',
    task: 'application', instructions: 'v1', revision: 1,
  };
  const extraction = new Extraction(pins);
  form.controls[1]!.id = 'email';
  const attempt = (id: string) => {
    const { operation_id } = extraction.issue(id);
    return extraction.consume({ operation_id, body: JSON.stringify(form) }, pins,
      (req, body) => validateApplication(req, views, body));
  };
  assert.equal(attempt('first').status, 'repair');
  assert.deepEqual(attempt('second'), { status: 'blocked', reason: 'repeated_error' });
  assert.throws(() => extraction.issue('third'));
});
