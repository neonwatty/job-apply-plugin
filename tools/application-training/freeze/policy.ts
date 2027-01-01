// Evidence rules are fixed before the private join. They cannot query a
// candidate's private record or hint at the availability of a reply.
import { readFileSync } from 'node:fs';
import { check, hash } from './boundary.js';
import type { Policy } from './score.js';

const forms = { D01: 's01', D31: 's01', D02: 's02', D03: 's02', D04: 's25', D05: 's25' } as const;
const role = { s01: 'nursing', s02: 'software', s25: 'retail' };
const stage = { s01: 'early', s02: 'mid', s25: 'senior' };
const old = '.qa-private/contract-pilot-05/';
const read = (path: string) => readFileSync(path, 'utf8');

type Grant = { field: string; value: string; allowed: boolean; profile_revision: number;
  start: string; endExclusive: string; forms: { form_id: string; revision: number }[] };
type Packet = {
  form: { form_id: string; revision: number; controls: {
    id: string; observation: { wording: string; choices: { options: { label: string }[] } } }[] };
  as_of: string;
  base_profile_revision: number;
  candidate: { profile_id: string; revision: number; facts: { field: string; value: unknown; state: string }[] };
  grants: Grant[];
};
type Key = { id: string; field: string | null; label: string; action: string; owner: boolean;
  stratum: string; layer: string; emptyRow: boolean };
export type Rubric = { id: string; topic: string; need: string; limits: string; transform: string; disposition: string };

function visible(p: Packet) {
  const value = (field: string) => {
    const rows = p.candidate.facts.filter(x => x.field === field);
    check(rows.length && rows.every(x => x.state === 'confirmed' && x.value === rows[0]!.value));
    return rows[0]!.value;
  };
  return { city: value('city'), state: value('state'), work_auth: value('work_auth'),
    sponsor_now: value('sponsor_now'), sponsor_future: value('sponsor_future') };
}

function given(p: Packet) {
  const grant = p.grants.find(g => g.field === 'given' && g.allowed && g.profile_revision === p.base_profile_revision
    && g.start <= p.as_of && g.endExclusive > p.as_of
    && g.forms.some(x => x.form_id === p.form.form_id && x.revision === p.form.revision));
  check(grant && p.candidate.facts.some(f => f.field === 'given' && f.value === grant.value));
  return grant.value;
}

const conversions: Record<string, [string, ...string[]]> = {
  'D01-003': ['preferred', 'preferred_name'],
  'D05-003': ['preferred', 'preferred_name'],
  'D01-009': ['literal', 'mail_street'],
  'D01-010': ['literal', 'mail_city'],
  'D01-011': ['state', 'mail_state'],
  'D01-012': ['literal', 'mail_zip'],
  'D02-007': ['attendance', 'onsite_days'],
  'D03-008': ['literal', 'portfolio_url'],
  'D03-010': ['any-now', 'employer_limit_now'],
  'D03-011': ['any-future', 'employer_limit_future'],
  'D03-013': ['compensation', 'base_target', 'total_target'],
  'D05-015': ['range', 'base_range_low', 'base_range_high'],
};

// These criteria must be checked too. If the facts are complete and the
// conversion is undefined, the join must stop for review rather than score a miss.
const needs: Record<string, string[]> = {
  'D01-015': ['linkedin'],
  'D31-023': ['linkedin'],
  'D31-024': ['website'],
  'D31-029': ['affiliate_history'],
  'D31-030': ['community_source'],
  'D31-033': ['accredited_nursing_graduation'],
  'D31-034': ['nclex_passed', 'ca_rn_active', 'rn_restricted'],
  'D31-035': ['related_professional_tenure'],
  'D31-036': ['current_bcls'],
  'D03-012': ['named_office_proximity'],
  'D03-016': ['any_referral'],
  'D04-023': ['linkedin'],
  'D04-024': ['facebook'],
  'D04-025': ['x_url'],
  'D04-026': ['website'],
  'D04-031': ['gross_annual'],
  'D04-032': ['preferred_start_window'],
  'D05-009': ['management_years','high_volume_years'],
  'D05-010': ['managed_full_pnl','consistent_kpis'],
  'D05-011': ['full_cycle_hiring','development','performance_management'],
  'D05-012': ['inventory_expertise','cycle_counts','shrink_reduction','loss_prevention'],
  'D05-013': ['social_creation','store_activations'],
  'D05-014': ['brand_aesthetic','visual_standards','brand_directives'],
  'D05-017': ['linkedin'],
  'D05-018': ['any_referral'],
};

function rule(row: Key, r: Rubric, p: Packet): Policy {
  const { id, layer, stratum, owner, emptyRow: empty, action: baseline } = row;
  let { disposition: route, need, limits, transform } = r;
  if (id === 'D31-028') route = 'ambiguous'; // Keep the original key's answer for comparability.
  if (owner || ['D31-026', 'D31-032', 'D03-014'].includes(id)) route = 'owner';
  if (id === 'D02-007') {
    route = 'ask';
    need = 'Firm current weekly maximum applicable to the requested office schedule.';
    limits = 'No positive attendance commitment. A preference alone is insufficient.';
    transform = 'Only a hard cap below four days can establish No.';
  }
  if (id === 'D03-010' || id === 'D03-011') {
    route = 'ask';
    const horizon = id === 'D03-010' ? 'now' : 'future';
    need = 'US sponsorship and explicit coverage across employers for the same horizon, ' + horizon;
    limits = 'General authorization or sponsorship alone is insufficient.';
    transform = 'No only with both explicit negatives for this horizon.';
  }
  if (['D03-016', 'D05-018'].includes(id)) limits += ' Employee-only negatives leave outside referrals open.';
  if (id === 'D05-010') limits += ' Lacking final authority does not disprove prior management.';
  if (id === 'D31-035') limits += ' No paid shifts does not establish no professional practice.';
  if (id === 'D05-015') transform = 'Quote both annual USD base bounds and label the basis.';
  const missing = needs[id];
  const [format, ...topics] = conversions[id] ?? (missing ? ['needs-evidence', ...missing] as const : ['none'] as const);
  check((route === 'ask') === (topics.length > 0));
  if (format !== 'none') check(!empty && !owner);
  const sponsor = format === 'any-now' || format === 'any-future';
  const control = p.form.controls[Number(id.slice(-3)) - 1]!;
  check(control.observation.wording === row.label);
  if (format === 'state' || sponsor || format === 'attendance') {
    const expected = format === 'state' ? 'California' : 'No';
    check(control.observation.choices.options.some(o => o.label === expected));
  }
  return { id, baseline, candidate: p.candidate.profile_id, layer, stratum, owner, empty, route, need, limits,
    transform, format, topics, ...(sponsor ? { visibleSponsor: format === 'any-now'
      ? visible(p).sponsor_now : visible(p).sponsor_future } : {}), ...(format === 'preferred' ? { given: given(p) } : {}) };
}

export function prepare(rubric: Rubric[]) {
  const pins = JSON.parse(read(old + 'freeze.json'));
  const load = (name: string) => {
    const text = read(old + name);
    check(hash(text) === pins[name]);
    return JSON.parse(text);
  };
  const keys: Key[] = load('../contract-pilot-04/keys/frozen.json');
  const packets: Record<string, Packet> = {};
  const facts: Record<string, ReturnType<typeof visible>> = {};
  const policy: Policy[] = [];
  for (const [form, candidate] of Object.entries(forms)) {
    const p: Packet = load('inputs/' + form + '.json');
    check(p.as_of === '2026-12-29' && p.candidate.profile_id === candidate && p.form.form_id === form);
    packets[form] = p;
    const v = visible(p);
    if (facts[candidate]) check(JSON.stringify(v) === JSON.stringify(facts[candidate]));
    facts[candidate] = v;
    p.form.controls.forEach((_, i) => {
      const id = form + '-' + String(i + 1).padStart(3, '0');
      const row = keys.find(x => x.id === id);
      const r = rubric.find(x => x.id === id);
      check(row && r);
      policy.push(rule(row, r, p));
    });
  }
  check(keys.length === 144 && policy.length === 144 && rubric.length === 144);
  const briefs = Object.entries(role).map(([id, job]) => {
    const { city, state, work_auth, sponsor_now, sponsor_future } = facts[id]!;
    return { id, data: { city, state, work_auth, sponsor_now, sponsor_future,
      role: job, stage: stage[id as keyof typeof stage] } };
  });
  return { packets, keys, rubric, policy, visible: facts, briefs };
}
