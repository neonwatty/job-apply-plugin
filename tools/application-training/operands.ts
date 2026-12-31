import { horizons, purposes, qualifiedFields } from './contracts.js';
import type { Control, Fact, Form, MatchContext, ReviewedProfile, Scope } from './contracts.js';

type Value = NonNullable<Fact['value']>;
type Blocker = 'candidate_undecided' | 'review_evidence' | 'unsupported_value' | 'permission_required';
type Operand = { ids: string[] } & (
  | { kind: 'missing' }
  | { kind: 'blocked'; reason: Blocker }
  | { kind: 'settled'; value: Value }
);
export type Resolution = Operand & { missing: string[] };

const phone = ['phone', 'dial'];
const address = ['street', 'street2', 'address', 'postal', 'city', 'state', 'country', 'residence'];

function scopeKey(scope: Partial<Scope>) {
  return JSON.stringify([
    scope.purpose, scope.jurisdiction, scope.employer, scope.role, scope.conditions, scope.horizon,
  ]);
}

function requestScope(control: Control, field: string): Partial<Scope> {
  const { scope, horizons } = control.request;
  const horizon = horizons[field];
  return horizon ? { ...scope, horizon } : scope;
}

function unitKey(control: Control) {
  const { group } = control.observation;
  if (group) return JSON.stringify(['row', group.id, group.row_id]);
  const [field] = control.request.fields;
  if (field && (phone.includes(field) || address.includes(field))) {
    return JSON.stringify([phone.includes(field) ? 'phone' : 'address', scopeKey(requestScope(control, field))]);
  }
  return JSON.stringify(['single', control.id]);
}

type Unit = {
  record: string | undefined;
  explicit: boolean;
  ambiguous: boolean;
  multipleSets: boolean;
};

function bind(controls: Control[], facts: Fact[], context: MatchContext): Unit {
  const bindings = new Set<string>();
  const records = new Set<string>();
  const components = new Set<string>();
  let multipleSets = false;
  let unrecorded = false;
  for (const control of controls) {
    if (Object.hasOwn(context.records, control.id)) bindings.add(context.records[control.id]!);
    for (const field of control.request.fields) {
      if (!control.observation.group && components.has(field)) multipleSets = true;
      components.add(field);
      // An ungrouped boolean aggregate does not create a record relationship.
      if (!control.observation.group && control.request.fields.length > 1) continue;
      const expected = scopeKey(requestScope(control, field));
      for (const fact of facts) {
        if (fact.field !== field || scopeKey(fact.scope) !== expected) continue;
        if (fact.record) records.add(fact.record);
        else unrecorded = true;
      }
    }
  }
  if (bindings.size > 1) throw new Error('Contradictory record bindings');
  const explicit = bindings.size === 1;
  const ambiguous = !explicit && (records.size > 1 || (unrecorded && records.size > 0));
  const record = ambiguous ? undefined : [...bindings][0] ?? [...records][0];
  return { record, explicit, ambiguous, multipleSets };
}

function pending(control: Control, field: string, unit: Unit, facts: Fact[]) {
  const scope = scopeKey(requestScope(control, field));
  let record = unit.record;
  // Follow the same held fact from a direct question into a compound one.
  if (!record && !control.observation.group && control.request.fields.length > 1) {
    const matches = facts.filter(fact => fact.field === field && scopeKey(fact.scope) === scope);
    if (matches.length === 1) record = matches[0]!.record;
  }
  return JSON.stringify([field, scope, record]);
}

// Noncanonical evidence needs review before declaring a gap. A different employer,
// jurisdiction, role or condition never supplies evidence for this request.
function unreconciled(fact: Fact, expected: Partial<Scope>) {
  const { field, scope } = fact;
  if (scope.role !== expected.role || scope.conditions !== expected.conditions ||
      (scope.employer && scope.employer !== expected.employer) ||
      (scope.jurisdiction && scope.jurisdiction !== expected.jurisdiction)) return false;
  const missingQualifier = qualifiedFields.includes(field) &&
    (!scope.jurisdiction || !scope.employer || !scope.horizon);
  return missingQualifier || (horizons[field] && horizons[field] !== scope.horizon) ||
    (purposes[field] && purposes[field] !== scope.purpose);
}

function classify(control: Control, field: string, unit: Unit, held: Set<string>,
  facts: Fact[], context: MatchContext): Operand {
  if (held.has(pending(control, field, unit, facts))) {
    return { kind: 'blocked', reason: 'candidate_undecided', ids: [] };
  }
  const expected = requestScope(control, field);
  const scope = scopeKey(expected);
  const candidates = facts.filter(fact =>
    fact.field === field && (unit.record === undefined || fact.record === unit.record));
  const matches = candidates.filter(fact => scopeKey(fact.scope) === scope);
  const ids = matches.map(fact => fact.id).sort();
  const review: Operand = { kind: 'blocked', reason: 'review_evidence', ids };
  if (unit.ambiguous || matches.length > 1 || candidates.some(fact => unreconciled(fact, expected))) {
    return review;
  }
  const [fact] = matches;
  if (!fact) return { kind: 'missing', ids };
  if (fact.as_of > context.as_of || !context.current_fact_ids.includes(fact.id)) return review;
  if (fact.state === 'absent') return { kind: 'blocked', reason: 'unsupported_value', ids };
  if (fact.state !== 'confirmed' || fact.value === undefined) return review;
  if (!context.permitted_fact_ids.includes(fact.id)) {
    return { kind: 'blocked', reason: 'permission_required', ids };
  }
  return { kind: 'settled', value: fact.value, ids };
}

function resolve(control: Control, operand: (field: string) => Operand): Resolution {
  const { op, fields, polarity } = control.request;
  const missing: string[] = [];
  const ids: string[] = [];
  let blocked: Blocker | undefined;
  for (const field of fields) {
    const item = operand(field);
    ids.push(...item.ids);
    if (item.kind === 'missing') missing.push(field);
    else if (item.kind === 'blocked') blocked ??= item.reason;
    else if (op === 'direct' || item.value === (op === 'any')) {
      // A decisive operand alone supports the result, even with earlier gaps.
      const value = polarity === 'negative' ? !item.value : item.value;
      return { kind: 'settled', value, ids: item.ids, missing: [] };
    }
  }
  if (blocked) return { kind: 'blocked', reason: blocked, ids, missing };
  if (missing.length) return { kind: 'missing', ids, missing };
  const aggregate = op === 'all';
  return { kind: 'settled', value: polarity === 'negative' ? !aggregate : aggregate, ids, missing };
}

export function prepareLookups(form: Form, profile: ReviewedProfile, context: MatchContext) {
  const facts = profile.facts.filter(fact => fact.state !== 'unknown');
  const groups = new Map<string, Control[]>();
  for (const control of form.controls) {
    const key = unitKey(control);
    const related = groups.get(key) ?? [];
    related.push(control);
    groups.set(key, related);
  }
  const units = new Map<string, Unit>();
  const rows = new Map<string, Unit[]>();
  for (const controls of groups.values()) {
    const unit = bind(controls, facts, context);
    for (const control of controls) units.set(control.id, unit);
    const group = controls[0]!.observation.group;
    if (group?.row_state === 'present' && unit.record) {
      const key = JSON.stringify([group.id, unit.record]);
      const related = rows.get(key) ?? [];
      related.push(unit);
      rows.set(key, related);
    }
  }
  // One episode cannot identify which of several present rows should receive it.
  for (const related of rows.values()) {
    if (related.length < 2) continue;
    for (const unit of related) {
      if (!unit.explicit) unit.ambiguous = true;
    }
  }
  const held = new Set<string>();
  for (const control of form.controls) {
    if (!Object.hasOwn(context.held_fields, control.id)) continue;
    for (const field of context.held_fields[control.id]!) {
      held.add(pending(control, field, units.get(control.id)!, facts));
    }
  }
  return {
    multipleSets: (control: Control) => units.get(control.id)!.multipleSets,
    resolve: (control: Control) => resolve(control, field =>
      classify(control, field, units.get(control.id)!, held, facts, context)),
  };
}
