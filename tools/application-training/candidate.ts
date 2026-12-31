import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { accepted, blocked, dateFields, evidenceKey, horizons, qualifiedFields, repair } from './contracts.js';
import type { CandidateSource, ExtractionRequest, Fact, Profile, Proposal, ProposalValidator,
  Result, RoleEvidence } from './contracts.js';
import { calendarDate, directory, parseBodyAs } from './validation.js';

// Managed résumé content pins are not an authorization to select that file.
export type ManagedSource = CandidateSource & {
  kind: 'resume';
  artifact: NonNullable<CandidateSource['artifact']>;
  request_revision: number;
  base_fact_revision: number | null;
};
type Binding = {
  operation: string;
  base: number | null;
  sources: readonly CandidateSource[];
  body: Profile;
};
const bindings = new WeakMap<Proposal, Binding>();
export function draftBinding(draft: Proposal): Binding | undefined {
  const pinned = bindings.get(draft);
  return pinned && isDeepStrictEqual(pinned.body, draft) ? structuredClone(pinned) : undefined;
}

// The first five dictionary columns are unquoted codes.
const fields = new Map(readFileSync(directory + '../application-collection/schema-01/fields.csv', 'utf8')
  .trimEnd().split(/\r?\n/).slice(1).map(row => {
    const [key, family, , , source] = row.split(',', 5);
    return [key!, { family, source }];
  }));

const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const nonblank = (s: string) => typeof s === 'string' && Boolean(s.trim());
function validSource(source: CandidateSource) {
  if (!['resume', 'applicant', 'profile', 'saved', 'artifact'].includes(source.kind) ||
      !positive(source.revision) || !calendarDate(source.date) ||
      ![source.source, source.locator, source.origin].every(nonblank)) return false;
  const artifact = source.artifact;
  if (artifact && (!positive(artifact.revision) || !nonblank(artifact.artifact_id))) return false;
  if (source.kind === 'artifact') return Boolean(artifact);
  if (source.kind !== 'resume') return !artifact;
  if (!artifact) return !('request_revision' in source || 'base_fact_revision' in source);
  const managed = source as ManagedSource;
  return positive(managed.request_revision) &&
    (managed.base_fact_revision === null || positive(managed.base_fact_revision));
}

function validManifest(request: ExtractionRequest, sources: readonly CandidateSource[]) {
  const target = request.target;
  if (target.kind !== 'candidate' || request.version !== '0.1' || !nonblank(request.operation_id) ||
      !nonblank(target.profile_id) || !positive(target.revision) || !sources.length ||
      sources.length !== request.sources.length ||
      (target.base_revision !== null && (!positive(target.base_revision) ||
        target.revision <= target.base_revision))) return false;
  const seen = new Set<string>();
  const documents = new Map<string, CandidateSource>();
  for (const [i, source] of sources.entries()) {
    const key = evidenceKey(source);
    if (!validSource(source) || key !== evidenceKey(request.sources[i]!) || seen.has(key)) return false;
    seen.add(key);
    const prior = documents.get(source.source);
    if (prior && (prior.kind !== source.kind || prior.revision !== source.revision ||
        !isDeepStrictEqual(prior.artifact, source.artifact))) return false;
    if (prior && source.kind === 'resume' &&
        !isDeepStrictEqual({ ...prior, locator: source.locator }, source)) return false;
    documents.set(source.source, source);
  }
  return true;
}

// Compare only components present on both sides. Qualitative dates require source review.
function validEvent(value: string) {
  if (/^\d{4}$/.test(value)) return true;
  if (/^\d{4}-\d{2}$/.test(value)) return calendarDate(value + '-01');
  if (/^\d{4}[-/]/.test(value)) return calendarDate(value);
  return !/^\d+([-/.]\d+)*$/.test(value);
}
function reversed(start: string, end: string) {
  const iso = /^\d{4}(-\d{2}(-\d{2})?)?$/;
  if (!iso.test(start) || !iso.test(end)) return false;
  const length = Math.min(start.length, end.length);
  return start.slice(0, length) > end.slice(0, length);
}

function checkFact(fact: Fact, path: string, cited: CandidateSource[]) {
  const { field, value, scope, sources } = fact;
  if (fact.state !== 'proposed') return;
  if (fields.get(field)?.source === 'applicant' && !cited.some(src => src.kind === 'applicant')) {
    return repair(path + '/sources', 'direct applicant evidence for this field', sources, 'reference');
  }
  const expected = horizons[field];
  if ((expected && scope.horizon !== expected) ||
      (qualifiedFields.includes(field) && !['now', 'future'].includes(scope.horizon!))) {
    return repair(path + '/scope/horizon', expected ?? 'now or future', sources);
  }
  if (typeof value === 'object' && 'artifact_id' in value) {
    if (!cited.some(src => src.kind === 'artifact' && isDeepStrictEqual(value, src.artifact))) {
      return repair(path + '/value', 'selected artifact and revision', sources, 'reference');
    }
  } else if (cited.some(src => src.kind === 'artifact')) {
    return repair(path + '/sources', 'content evidence separate from file selection', sources, 'reference');
  }
  if (typeof value === 'object' && 'amount' in value && value.upper_bound !== undefined &&
      value.amount > value.upper_bound) {
    return repair(path + '/value/upper_bound', 'at least the lower bound', sources);
  }
  if (typeof value === 'string' && (dateFields.includes(field) || field === 'high_grad') &&
      !validEvent(value)) {
    return repair(path + '/value', 'valid date at source precision', sources);
  }
}

function checkRole(role: RoleEvidence, path: string, cited: CandidateSource[]) {
  if (cited.some(src => src.kind === 'artifact')) {
    return repair(path + '/sources', 'claim evidence separate from file selection', role.sources, 'reference');
  }
  if (!role.value) return;
  const { from, to, measurement } = role.value;
  for (const part of ['from', 'to'] as const) {
    const date = role.value[part];
    if (date && !validEvent(date)) {
      return repair(path + '/value/' + part, 'valid date at source precision', role.sources);
    }
  }
  if (from && to && reversed(from, to)) {
    return repair(path + '/value/to', 'interval must not end before it starts', role.sources);
  }
  if (measurement && (!Number.isFinite(measurement.quantity) || !/[^\s\d]/u.test(measurement.unit))) {
    return repair(path + '/value/measurement', 'finite quantity and stated unit', role.sources);
  }
}

// Also check amendments that contain just one endpoint.
export function checkRecords(profile: Profile): Result<never> | undefined {
  const records = new Map<string, { kind: string; starts: string[]; ends: string[] }>();
  for (const [i, fact] of profile.facts.entries()) {
    if (!fact.record) continue;
    const def = fields.get(fact.field)!;
    const kind = def.source === 'contact' ? def.family === 'phone_record' ? 'phone' : 'address' : def.source!;
    const record = records.get(fact.record) ?? { kind, starts: [], ends: [] };
    if (record.kind !== kind) return repair('/facts/' + i + '/record', 'distinct record per episode or contact', fact.sources);
    records.set(fact.record, record);
    const value = fact.value;
    if (typeof value !== 'string' || !dateFields.includes(fact.field)) continue;
    const start = fact.field.endsWith('_start');
    if ((start ? record.ends : record.starts).some(other =>
      start ? reversed(value, other) : reversed(other, value))) {
      return repair('/facts/' + i + '/value', 'ordered dates for this record', fact.sources);
    }
    (start ? record.starts : record.ends).push(value);
  }
}

export const validateProposal: ProposalValidator = (request, sources, body) => {
  const target = request.target;
  if (target.kind !== 'candidate' || !validManifest(request, sources)) return blocked('invalid_candidate_pins');
  const parsed = parseBodyAs('candidate', body);
  if (parsed.status !== 'accepted') return parsed;
  const profile = parsed.value;
  for (const key of ['profile_id', 'revision'] as const) {
    if (profile[key] !== target[key]) return repair('/' + key, 'requested ' + key, [], 'identity');
  }
  const refs = new Map(sources.map(source => [evidenceKey(source), source]));
  const ids = new Set<string>();
  const gaps: string[] = [];
  for (const group of ['facts', 'role_evidence'] as const) {
    for (const [i, item] of profile[group].entries()) {
      const path = '/' + group + '/' + i;
      if (ids.has(item.id)) return repair(path + '/id', 'unique across both arrays', item.sources, 'identity');
      ids.add(item.id);
      if (item.state === 'confirmed' || item.state === 'absent') {
        return repair(path + '/state', 'no confirmation or absence before review', item.sources);
      }
      const cited: CandidateSource[] = [];
      for (const [j, ref] of item.sources.entries()) {
        const source = refs.get(evidenceKey(ref));
        if (!source) return repair(path + '/sources/' + j, 'authorized source, revision and locator', [], 'reference');
        cited.push(source);
      }
      if (!calendarDate(item.as_of) || !(cited.length ? cited : sources).some(src => src.date === item.as_of)) {
        return repair(path + '/as_of', 'applicable source date', item.sources);
      }
      if (item.state !== 'proposed') gaps.push(path);
      const issue = 'field' in item ? checkFact(item, path, cited) : checkRole(item, path, cited);
      if (issue) return issue;
    }
  }
  if (!ids.size) return blocked('empty_proposal');
  const issue = checkRecords(profile);
  if (issue) return issue;
  const draft = profile as Proposal;
  bindings.set(draft, structuredClone({
    operation: request.operation_id, base: target.base_revision, sources, body: profile,
  }));
  return accepted(draft, gaps);
};
