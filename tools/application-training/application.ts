import { accepted, blocked, compatible, evidenceKey, horizons, qualifiedFields, repair } from './contracts.js';
import type {
  ApplicationValidator, Control, Evidence, ExtractionRequest, Form, Observation, Qualifier, Result, RowState, View,
} from './contracts.js';
import { parseBody, parseBodyAs } from './validation.js';

type Index = {
  available: Map<string, View>;
  missing: string[];
  rows: Map<string, RowState>;
  verified: Map<string, string>;
};
type Failure = Result<never> | undefined;
type Rows = Map<string, NonNullable<Observation['group']>>;

function indexViews(request: ExtractionRequest, views: readonly View[]): Index | undefined {
  const expected = new Set(request.sources.map(evidenceKey));
  const available = new Map<string, View>();
  const seen = new Set<string>();
  const rows = new Map<string, RowState>();
  const verified = new Map<string, string>();
  for (const view of views) {
    const key = evidenceKey(view);
    if (!expected.has(key) || seen.has(key)) return;
    seen.add(key);
    if (!view.available) continue;
    available.set(key, view);
    // Conflicting pins require the controller to reconcile the evidence under a new revision.
    for (const [row, state] of Object.entries(view.rows ?? {})) {
      if (rows.has(row) && rows.get(row) !== state) return;
      rows.set(row, state);
    }
    for (const [id, selected] of Object.entries(view.verifiedOptions ?? {})) {
      if (verified.has(id) && verified.get(id) !== selected) return;
      verified.set(id, selected);
    }
  }
  const missing: string[] = [];
  for (const [i, ref] of request.sources.entries()) {
    if (!available.has(evidenceKey(ref))) missing.push(`missing_view:${i}`);
  }
  return { available, missing, rows, verified };
}

// A malformed body may have invalid citation objects. Only return references from the pinned input.
function schemaEvidence(body: string, path: string, index: Index): Evidence[] {
  const match = /^\/controls\/(\d+)\//.exec(path);
  if (!match) return [];
  const partial = parseBody(body) as Partial<Form>;
  const sources = partial.controls?.[Number(match[1])]?.observation?.sources;
  if (!Array.isArray(sources)) return [];
  return sources.flatMap(source => {
    const view = source && index.available.get(evidenceKey(source));
    return view ? [{ source: view.source, revision: view.revision, locator: view.locator }] : [];
  });
}

function checkObservation(control: Control, path: string, index: Index, rows: Rows): Failure {
  const obs = control.observation;
  const { sources, choices, group } = obs;
  for (const [i, ref] of sources.entries()) {
    const view = index.available.get(evidenceKey(ref));
    if (!view) {
      const valid = sources.filter(s => index.available.has(evidenceKey(s)));
      return repair(`${path}/sources/${i}`, 'exact available source, revision and locator', valid, 'reference');
    }
    if (i === 0 && obs.step !== view.step) {
      return repair(path + '/step', 'step of the primary view', [ref], 'reference');
    }
  }
  for (const [i, note] of obs.instructions.entries()) {
    if (!sources[note.evidence]) {
      return repair(`${path}/instructions/${i}/evidence`, 'local source index', sources, 'reference');
    }
  }
  if (choices.evidence !== undefined && !sources[choices.evidence]) {
    return repair(path + '/choices/evidence', 'local source index', sources, 'reference');
  }
  const list = ['select', 'combobox', 'radio', 'multiselect'].includes(obs.kind);
  if (obs.kind !== 'unknown' && list === (choices.coverage === 'none')) {
    return repair(path + '/choices/coverage', list ? 'unknown, sampled or complete' : 'none', sources);
  }
  if (group) {
    const key = JSON.stringify([group.id, group.row_id]);
    const prior = rows.get(key);
    if (prior && prior.entry_required !== group.entry_required) {
      return repair(path + '/group/entry_required', 'consistent requirement within the row', sources);
    }
    const pinned = index.rows.get(group.row_id);
    if ((prior && prior.row_state !== group.row_state) || (pinned && pinned !== group.row_state)) {
      return repair(path + '/group/row_state', 'consistent observed row state', sources);
    }
    rows.set(key, group);
  }
}

function checkOptions(control: Control, path: string, index: Index): Failure {
  const { observation: { choices, sources }, request } = control;
  const options = new Map<string, string>();
  for (const [i, { id, label }] of choices.options.entries()) {
    if (options.has(id)) {
      return repair(`${path}/observation/choices/options/${i}/id`, 'unique local option ID', sources);
    }
    options.set(id, label);
  }
  const verified = index.verified.get(control.id);
  if (verified !== undefined && !options.has(verified)) {
    return repair(path + '/observation/choices/options', 'include the verified selection', sources, 'reference');
  }
  const mapped = new Set<string>();
  for (const [i, { id, value }] of request.option_values.entries()) {
    const base = `${path}/request/option_values/${i}`;
    const label = options.get(id)?.trim().toLowerCase();
    if (label === undefined) return repair(base + '/id', 'observed local option ID', sources, 'reference');
    if (mapped.has(id)) return repair(base + '/id', 'map each option at most once', sources);
    mapped.add(id);
    if (request.transform === 'boolean_choice') {
      if (typeof value !== 'boolean' || (label === 'yes' && !value) || (label === 'no' && value)) {
        return repair(base + '/value', 'literal boolean before applying polarity', sources);
      }
    } else if (request.transform === 'choice') {
      if (typeof value !== 'string') return repair(base + '/value', 'text or link value', sources);
    } else {
      return repair(path + '/request/option_values', 'empty without a choice transform', sources);
    }
  }
}

function checkScope({ request: req, observation: { sources } }: Control, path: string): Failure {
  const mandatory = req.fields.filter(field => qualifiedFields.includes(field));
  const check = (key: string, value: string | undefined, qualifier: Qualifier | undefined,
    required: boolean, horizon = false): Failure => {
    const suffix = (horizon ? '/horizons/' : '/') + key;
    const valuePath = path + (horizon ? '' : '/scope') + suffix;
    const qualifierPath = path + '/qualifiers' + suffix;
    if (horizon && !req.fields.includes(key)) {
      return repair(value === undefined ? qualifierPath : valuePath, 'requested field only', sources);
    }
    if (!qualifier) {
      if (required || value !== undefined) return repair(qualifierPath, 'cited qualifier or unresolved basis', sources);
      return;
    }
    if (!sources[qualifier.evidence]) {
      return repair(qualifierPath + '/evidence', 'local source index', sources, 'reference');
    }
    if (qualifier.basis === 'unresolved') {
      if (value !== undefined) return repair(valuePath, 'omit an unresolved value', sources);
      if (!req.gaps.includes('scope')) return repair(path + '/gaps', 'include scope', sources);
    } else if (value === undefined) {
      return repair(valuePath, 'value for resolved qualifier', sources);
    } else if (horizon && horizons[key] && horizons[key] !== value) {
      return repair(valuePath, `use ${horizons[key]} for ${key}`, sources);
    }
  };
  for (const key of ['purpose', 'jurisdiction', 'employer', 'role', 'conditions'] as const) {
    const required = key === 'purpose' || (mandatory.length > 0 && (key === 'jurisdiction' || key === 'employer'));
    const issue = check(key, req.scope[key], req.qualifiers[key], required);
    if (issue) return issue;
  }
  const refs = req.qualifiers.horizons ?? {};
  const keys = new Set([...Object.keys(req.horizons), ...Object.keys(refs), ...mandatory]);
  for (const key of keys) {
    const issue = check(key, req.horizons[key], refs[key], mandatory.includes(key), true);
    if (issue) return issue;
  }
}

function checkRequest(control: Control, path: string): Failure {
  const { request: req, observation: obs } = control;
  const { group, sources } = obs;
  const gaps = [
    [obs.wording === null, 'wording'],
    [obs.kind === 'unknown', 'kind'],
    [obs.required === 'unknown', 'required'],
    [group?.row_state === 'unknown' || group?.entry_required === 'unknown' ||
      (group?.row_state === 'absent' && group.entry_required === 'required'), 'group'],
    [obs.choices.coverage === 'unknown', 'choices'],
    [req.polarity === 'unknown', 'polarity'],
    [req.restrictions.includes('unknown'), 'restriction'],
    [req.contexts.includes('other'), 'meaning'],
  ] as const;
  for (const [needed, gap] of gaps) {
    if (needed && !req.gaps.includes(gap)) return repair(path + '/gaps', 'include ' + gap, sources);
  }
  for (const code of ['human', 'attest', 'consent', 'disclosure']) {
    if (req.contexts.includes(code) && !req.restrictions.includes(code)) {
      return repair(path + '/restrictions', 'include ' + code, sources);
    }
  }
  const decision = ['context', 'mixed', 'unresolved'].includes(req.op);
  if (!decision && req.transform !== 'unsupported' && !compatible(control)) {
    return repair(path + '/transform', 'compatible field, polarity and widget or unsupported', sources);
  }
  return checkScope(control, path);
}

type Occurrence = { control: Control; path: string };

function checkCycles(controls: Map<string, Occurrence>): Failure {
  const complete = new Set<string>();
  for (const start of controls.values()) {
    const chain = new Set<string>();
    let node: Occurrence | undefined = start;
    while (node && !complete.has(node.control.id)) {
      chain.add(node.control.id);
      const parent: string | null | undefined = node.control.observation.condition?.parent_id;
      if (!parent) break;
      const path = node.path + '/observation/condition/parent_id';
      const sources = node.control.observation.sources;
      if (!controls.has(parent)) return repair(path, 'observed parent ID or null', sources, 'reference');
      if (chain.has(parent)) return repair(path, 'acyclic parent links', sources);
      node = controls.get(parent);
    }
    for (const id of chain) complete.add(id);
  }
}

function checkApplicability({ control, path }: Occurrence, controls: Map<string, Occurrence>,
  index: Index): Failure {
  const { group, condition, applicability, sources } = control.observation;
  let state: Observation['applicability'] = 'active';
  if (group?.row_state === 'absent' && group.entry_required === 'optional') state = 'inactive';
  else if (group && group.row_state !== 'present') state = 'unknown';
  if (condition) {
    const { parent_id, wording, option_ids } = condition;
    const parent = parent_id && controls.get(parent_id)?.control;
    for (const [i, id] of option_ids.entries()) {
      if (!parent || !parent.observation.choices.options.some(option => option.id === id)) {
        return repair(`${path}/observation/condition/option_ids/${i}`, 'observed parent option ID', sources, 'reference');
      }
    }
    const selected = parent ? index.verified.get(parent.id) : undefined;
    if (!parent || parent.observation.applicability !== 'active' || selected === undefined ||
        !wording || !option_ids.length) {
      if (!control.request.gaps.includes('condition')) {
        return repair(path + '/request/gaps', 'include condition for an unresolved trigger', sources);
      }
      if (state !== 'inactive') state = 'unknown';
    } else if (!option_ids.includes(selected)) {
      state = 'inactive';
    }
  }
  if (state !== applicability) {
    return repair(path + '/observation/applicability', state + ' from the row and verified trigger', sources);
  }
}

export const validateApplication: ApplicationValidator = (request, views, body) => {
  const { target } = request;
  if (target.kind !== 'application') return blocked('wrong_target');
  const index = indexViews(request, views);
  if (!index) return blocked('inconsistent_views');
  if (!index.available.size) return blocked('no_available_views');
  const parsed = parseBodyAs('application', body);
  if (parsed.status === 'repair' && parsed.issue.rule === 'schema') {
    const { path, expected } = parsed.issue;
    if (path === '/controls') {
      const { controls } = parseBody(body) as Partial<Form>;
      if (Array.isArray(controls) && !controls.length) return blocked('no_observed_controls');
    }
    return repair(path, expected, schemaEvidence(body, path, index), 'schema');
  }
  if (parsed.status !== 'accepted') return parsed;
  const form = parsed.value;
  if (form.form_id !== target.form_id) return repair('/form_id', 'assigned form ID', [], 'identity');
  if (form.revision !== target.revision) return repair('/revision', 'assigned form revision', [], 'identity');

  const controls = new Map<string, Occurrence>();
  const rows: Rows = new Map();
  for (const [i, control] of form.controls.entries()) {
    const path = `/controls/${i}`;
    const observationIssue = checkObservation(control, path + '/observation', index, rows);
    if (observationIssue) return observationIssue;
    if (controls.has(control.id)) {
      return repair(path + '/id', 'unique occurrence ID', control.observation.sources, 'identity');
    }
    controls.set(control.id, { control, path });
    const issue = checkRequest(control, path + '/request') ?? checkOptions(control, path, index);
    if (issue) return issue;
  }
  const cycle = checkCycles(controls);
  if (cycle) return cycle;
  for (const occurrence of controls.values()) {
    const issue = checkApplicability(occurrence, controls, index);
    if (issue) return issue;
  }
  return accepted(form, index.missing);
};
