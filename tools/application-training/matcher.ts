import { isDeepStrictEqual } from 'node:util';
import { accepted, blocked } from './contracts.js';
import type {
  Control, Decisions, Form, MatchContext, Matcher, Result, ReviewedProfile,
} from './contracts.js';
import { decide } from './decisions.js';
import { prepareLookups } from './operands.js';
import { calendarDate, validateShape } from './validation.js';

function valid(test: unknown): asserts test {
  if (!test) throw new Error('Invalid matcher input');
}

function record(value: unknown) {
  return value !== null && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function references(ids: readonly string[], known: ReadonlySet<string>) {
  return Array.isArray(ids) && new Set(ids).size === ids.length &&
    [...ids].every(id => known.has(id));
}

function validateContext(controls: Map<string, Control>, profile: ReviewedProfile, context: MatchContext) {
  valid(record(context));
  const keys = ['as_of', 'current_fact_ids', 'permitted_fact_ids', 'records', 'held_fields'];
  valid(Object.keys(context).length === keys.length && keys.every(k => Object.hasOwn(context, k)));
  const { as_of, current_fact_ids, permitted_fact_ids, records, held_fields } = context;
  valid(typeof as_of === 'string' && calendarDate(as_of));
  const facts = new Set(profile.facts.map(fact => fact.id));
  valid(references(current_fact_ids, facts) && references(permitted_fact_ids, facts));
  valid(record(records) && record(held_fields));
  const recordIds = new Set([...profile.facts, ...profile.role_evidence].map(item => item.record));
  for (const [id, binding] of Object.entries(records)) {
    valid(controls.has(id) && typeof binding === 'string' && recordIds.has(binding));
  }
  for (const [id, fields] of Object.entries(held_fields)) {
    const control = controls.get(id);
    valid(control && references(fields, new Set(control.request.fields)));
  }
}

function validateReferences(control: Control, controls: Map<string, Control>) {
  const { observation: obs, request } = control;
  const { horizons = {}, ...scope } = request.qualifiers;
  const refs = [...obs.instructions, ...Object.values(scope), ...Object.values(horizons)];
  valid(refs.every(ref => ref.evidence < obs.sources.length));
  const { evidence, options } = obs.choices;
  valid(evidence === undefined || evidence < obs.sources.length);
  const ids = new Set(options.map(option => option.id));
  valid(ids.size === options.length && references(request.option_values.map(item => item.id), ids));
  valid([...Object.keys(request.horizons), ...Object.keys(horizons)]
    .every(key => request.fields.includes(key)));
  if (obs.condition) {
    const { parent_id, option_ids } = obs.condition;
    if (parent_id === null) {
      valid(option_ids.length === 0);
    } else {
      const parent = controls.get(parent_id);
      valid(parent && references(option_ids, new Set(parent.observation.choices.options.map(o => o.id))));
    }
  }
}

function checkInputs(form: Form, profile: ReviewedProfile, context: MatchContext) {
  valid(validateShape('application', form).status === 'accepted');
  valid(validateShape('candidate', profile).status === 'accepted');
  valid(Number.isSafeInteger(form.revision) && Number.isSafeInteger(profile.revision));
  const items = [...profile.facts, ...profile.role_evidence];
  valid(new Set(items.map(item => item.id)).size === items.length);
  for (const item of items) {
    valid(calendarDate(item.as_of) && item.sources.every(s => Number.isSafeInteger(s.revision)));
  }
  for (const { value } of profile.facts) {
    if (typeof value === 'object' && 'artifact_id' in value) valid(Number.isSafeInteger(value.revision));
  }
  const controls = new Map(form.controls.map(control => [control.id, control]));
  valid(controls.size === form.controls.length);
  const rows = new Map<string, Control['observation']['group']>();
  for (const control of form.controls) {
    validateReferences(control, controls);
    valid(control.observation.sources.every(s => Number.isSafeInteger(s.revision)));
    const group = control.observation.group;
    if (group) {
      const key = JSON.stringify([group.id, group.row_id]);
      valid(!rows.has(key) || isDeepStrictEqual(rows.get(key), group));
      rows.set(key, group);
    }
    const seen = new Set<string>();
    let cursor: Control | undefined = control;
    while (cursor) {
      valid(!seen.has(cursor.id));
      seen.add(cursor.id);
      const parent: string | null | undefined = cursor.observation.condition?.parent_id;
      cursor = parent ? controls.get(parent) : undefined;
    }
  }
  validateContext(controls, profile, context);
}

// Check the wire contract and joins even for decisions produced in process.
function joined(form: Form, profile: ReviewedProfile, batch: Decisions) {
  if (batch.form_id !== form.form_id || batch.form_revision !== form.revision ||
      batch.profile_id !== profile.profile_id || batch.profile_revision !== profile.revision ||
      batch.decisions.length !== form.controls.length) return false;
  const facts = new Map(profile.facts.map(f => [f.id, f]));
  return batch.decisions.every((decision, index) => {
    const control = form.controls[index]!;
    const { fields } = control.request;
    if (decision.control_id !== control.id) return false;
    if (decision.fields?.some(field => !fields.includes(field))) return false;
    if (decision.option_id && !control.observation.choices.options.some(o => o.id === decision.option_id)) {
      return false;
    }
    return decision.fact_ids.every(id => {
      const fact = facts.get(id);
      return fact && fact.state !== 'unknown' && fields.includes(fact.field);
    });
  });
}

export const match: Matcher = (form, profile, context) => {
  checkInputs(form, profile, context);
  const lookups = prepareLookups(form, profile, context);
  const batch: Decisions = {
    version: '0.1',
    form_id: form.form_id,
    form_revision: form.revision,
    profile_id: profile.profile_id,
    profile_revision: profile.revision,
    decisions: form.controls.map(control => decide(control, lookups)),
  };
  if (validateShape('decisions', batch).status !== 'accepted' || !joined(form, profile, batch)) {
    throw new Error('Invalid matcher result');
  }
  return batch;
};

// Recompute once against the current pins: the validator has no separate decision policy.
export function validateDecisions(form: Form, profile: ReviewedProfile, context: MatchContext,
  batch: unknown): Result<Decisions> {
  const parsed = validateShape('decisions', batch);
  if (parsed.status !== 'accepted') return blocked('invalid_decisions');
  let expected: Decisions;
  try {
    expected = match(form, profile, context);
  } catch {
    return blocked('invalid_match');
  }
  return isDeepStrictEqual(expected, parsed.value) ? accepted(expected) : blocked('inconsistent_decisions');
}
