import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateAgentDecisions } from './agent-validation.js';
import type { Decision, Decisions, Form, Profile, Result } from './contracts.js';
import { directory } from './validation.js';

function example() {
  const read = (name: string) => JSON.parse(readFileSync(directory + name + '.example.json', 'utf8'));
  const form: Form = read('application');
  const profile: Profile = read('candidate');
  const output: Decisions = read('decisions');
  const check = (body = JSON.stringify(output)) => validateAgentDecisions(form, profile, body);
  return { form, profile, output, rows: output.decisions, check };
}

function expectRepair(result: Result<Decisions>, path?: string) {
  assert.equal(result.status, 'repair');
  if (path !== undefined) assert.equal(result.issue.path, path);
  assert.deepEqual(result.issue.evidence, []);
  assert.doesNotMatch(JSON.stringify(result.issue), /private-marker/);
}

test('accepts all example actions and leaves incorrect text unchanged for scoring', () => {
  const { check, rows, output } = example();
  assert.equal(check().status, 'accepted');
  rows[0]!.value = 'deliberately wrong';
  assert.deepEqual(check(), { status: 'accepted', value: output, coverageIssues: [] });
});

test('rejects malformed JSON, duplicate keys and schema violations without echoing inputs', () => {
  const { check, rows } = example();
  expectRepair(check('{"private-marker":'), '');
  const duplicate = check('{"x":1,"x":2}');
  expectRepair(duplicate, '');
  assert(duplicate.status === 'repair' && duplicate.issue.rule === 'syntax');
  expectRepair(check('[]'), '');
  rows[0]!.option_id = 'private-marker';
  expectRepair(check());
});

test('pins both input identities and revisions', () => {
  for (const key of ['form_id', 'profile_id', 'form_revision', 'profile_revision'] as const) {
    const { output, check } = example();
    const changed = { ...output, [key]: typeof output[key] === 'string' ? 'private-marker' : 2 };
    expectRepair(check(JSON.stringify(changed)), '/' + key);
  }
});

test('rejects missing, extra, duplicated and reordered decisions', () => {
  const { check, rows } = example();
  const last = rows.pop()!;
  expectRepair(check(), '/decisions');
  rows.push(last, { ...last, control_id: 'extra' });
  expectRepair(check(), '/decisions');
  rows.pop();
  [rows[0], rows[1]] = [rows[1]!, rows[0]!];
  expectRepair(check(), '/decisions/0/control_id');
  rows[0] = { ...rows[1]!, value: 'distinct row' };
  expectRepair(check(), '/decisions/1/control_id');
});

test('checks every citation, including on non-answer actions', () => {
  const { check, rows, profile } = example();
  rows[0]!.fact_ids = [];
  expectRepair(check());
  rows[0]!.fact_ids = ['f-email', 'f-email'];
  expectRepair(check());
  rows[0]!.fact_ids = ['f-email'];
  rows[2]!.fact_ids.push('private-marker');
  expectRepair(check(), '/decisions/2/fact_ids/1');
  rows[2]!.fact_ids.pop();
  const fact = profile.facts[0]!;
  profile.facts.push({ ...fact });
  expectRepair(check(), '/decisions/0/fact_ids/0');
  profile.facts.pop();
  fact.state = 'proposed';
  expectRepair(check(), '/decisions/0/fact_ids/0');
  fact.state = 'confirmed';
  fact.sources = [];
  expectRepair(check(), '/decisions/0/fact_ids/0');
});

test('permits sourced, confirmed role evidence only', () => {
  const { check, rows, profile } = example();
  const { sources, as_of, scope } = profile.facts[0]!;
  profile.role_evidence.push({
    id: 'r', type: 'project', record: 'p', subject: 'demo', value: { claim: 'sample' },
    state: 'confirmed', sources, as_of, scope,
  });
  rows[4]!.fact_ids = ['r'];
  assert.equal(check().status, 'accepted');
  profile.role_evidence[0]!.state = 'stale';
  expectRepair(check(), '/decisions/4/fact_ids/0');
  profile.role_evidence[0]!.state = 'confirmed';
  profile.role_evidence[0]!.sources = [];
  expectRepair(check(), '/decisions/4/fact_ids/0');
});

test('requires a local observed option for a choice and text for an email', () => {
  const { check, rows } = example();
  const choice: Decision = {
    control_id: 'country', action: 'answer', reason: 'matched', fact_ids: ['f-country'],
  };
  rows[3] = { ...choice, option_id: 'ca' };
  assert.equal(check().status, 'accepted');
  rows[3]!.option_id = 'yes';
  expectRepair(check(), '/decisions/3/option_id');
  rows[3] = { ...choice, value: 'ca' };
  expectRepair(check(), '/decisions/3/option_id');
  delete rows[0]!.value;
  rows[0]!.option_id = 'ca';
  expectRepair(check(), '/decisions/0/value');
});

test('a file answer needs the exact artifact and revision in a cited fact', () => {
  const { check, form, profile, rows } = example();
  form.controls[0]!.observation.kind = 'file';
  const artifact = { artifact_id: 'resume-a', revision: 2 };
  profile.facts.push({ ...profile.facts[0]!, id: 'file', field: 'resume', value: artifact });
  const row = rows[0]!;
  row.fact_ids = ['file'];
  expectRepair(check(), '/decisions/0/artifact');
  delete row.value;
  row.artifact = { ...artifact };
  assert.equal(check().status, 'accepted');
  row.artifact.revision = 1;
  expectRepair(check(), '/decisions/0/artifact');
  row.artifact = { ...artifact, artifact_id: 'private-marker' };
  expectRepair(check(), '/decisions/0/artifact');
  row.artifact = artifact;
  row.fact_ids = ['f-email'];
  expectRepair(check(), '/decisions/0/artifact');
});
