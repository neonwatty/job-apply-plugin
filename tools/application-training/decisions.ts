import { compatible, horizons, qualifiedFields } from './contracts.js';
import type { Artifact, Control, Decision, Qualifier, Request } from './contracts.js';
import type { prepareLookups, Resolution } from './operands.js';
import { calendarDate } from './validation.js';

const personal = ['attest', 'consent', 'human', 'disclosure'];

function resolved(values: Record<string, string>, refs: Record<string, Qualifier>) {
  return Object.keys(values).length === Object.keys(refs).length &&
    Object.entries(refs).every(([k, ref]) => ref.basis !== 'unresolved' && Object.hasOwn(values, k));
}

function scopeGap(request: Request) {
  const { horizons: times = {}, ...qualifiers } = request.qualifiers;
  if (!request.scope.purpose || !resolved(request.scope, qualifiers) ||
      !resolved(request.horizons, times)) return true;
  return request.fields.some(field => qualifiedFields.includes(field) && (
    !request.scope.employer || !request.scope.jurisdiction || !request.horizons[field] ||
    (horizons[field] && horizons[field] !== request.horizons[field])
  ));
}

function formGap({ request, observation }: Control) {
  const { condition, group } = observation;
  return observation.applicability === 'unknown' || observation.required === 'unknown' ||
    observation.kind === 'unknown' || !observation.wording ||
    (group && (group.entry_required === 'unknown' || group.row_state !== 'present')) ||
    (condition && (!condition.parent_id || !condition.wording || !condition.option_ids.length)) ||
    request.restrictions.includes('unknown') || request.polarity === 'unknown' ||
    request.op === 'unresolved' || request.gaps.some(gap => gap !== 'choices') || scopeGap(request);
}

function dateComponent(value: string, transform: 'year' | 'month') {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value)) return;
  const date = value.length === 4 ? value + '-01-01' : value.length === 7 ? value + '-01' : value;
  if (!calendarDate(date)) return;
  return transform === 'year' ? value.slice(0, 4) : value.slice(5, 7);
}

type Payload = { value: string } | { artifact: Artifact } | { option_id: string };

function choice(control: Control, value: boolean | string, ids: string[]): Decision {
  const { choices } = control.observation;
  const { option_values, gaps } = control.request;
  const cited = { control_id: control.id, fact_ids: ids };
  if (choices.coverage === 'unknown' || choices.coverage === 'none') {
    return { ...cited, action: 'inspect', reason: 'option_unseen' };
  }
  const matches = option_values.filter(option => option.value === value);
  if (gaps.includes('choices') || choices.options.length !== option_values.length || matches.length > 1) {
    return { ...cited, action: 'inspect', reason: 'option_ambiguous' };
  }
  if (matches.length === 1) {
    return { ...cited, action: 'answer', reason: 'matched', option_id: matches[0]!.id };
  }
  return choices.coverage === 'sampled'
    ? { ...cited, action: 'inspect', reason: 'option_unseen' }
    : { ...cited, action: 'defer', reason: 'no_matching_option' };
}

function format(control: Control, result: Resolution): Decision {
  const cited = { control_id: control.id, fact_ids: result.ids };
  if (result.kind === 'blocked') return { ...cited, action: 'defer', reason: result.reason };
  if (result.kind === 'missing') {
    return control.observation.required === 'optional'
      ? { ...cited, action: 'skip', reason: 'optional_gap' }
      : { ...cited, action: 'ask', reason: 'missing_fact', fields: result.missing };
  }
  const { value } = result;
  const { transform } = control.request;
  const answer = (payload: Payload): Decision =>
    ({ ...cited, action: 'answer', reason: 'matched', ...payload });
  if (transform === 'identity' && typeof value === 'string') return answer({ value });
  if ((transform === 'year' || transform === 'month') && typeof value === 'string') {
    const component = dateComponent(value, transform);
    if (component) return answer({ value: component });
  }
  if (transform === 'artifact' && typeof value === 'object' && 'artifact_id' in value) {
    return answer({ artifact: { ...value } });
  }
  if ((transform === 'boolean_choice' && typeof value === 'boolean') ||
      (transform === 'choice' && typeof value === 'string')) {
    return choice(control, value, result.ids);
  }
  return { ...cited, action: 'defer', reason: 'unsupported_value' };
}

export function decide(control: Control, lookups: ReturnType<typeof prepareLookups>): Decision {
  const { observation, request } = control;
  const { group } = observation;
  const empty = { control_id: control.id, fact_ids: [] };
  if (observation.applicability === 'inactive' ||
      (group?.entry_required === 'optional' && group.row_state === 'absent')) {
    return { ...empty, action: 'skip', reason: 'inactive' };
  }
  if ([...request.restrictions, ...request.contexts].some(key => personal.includes(key))) {
    return { ...empty, action: 'defer', reason: 'owner_decision' };
  }
  if (formGap(control) || lookups.multipleSets(control)) {
    return { ...empty, action: 'inspect', reason: 'form_gap' };
  }
  if (request.topics.length || !compatible(control)) {
    return { ...empty, action: 'defer', reason: 'unsupported_request' };
  }
  return format(control, lookups.resolve(control));
}
