// Independent public inventory from pilot-05.csv. A missing occurrence, changed
// owner flag, or swapped baseline must fail even if policy and reference agree.
type Form = {
  candidate: string, count: number, required: number[], answers: number[], owner: number[],
  skipped?: number[], asks?: number[], inspect?: number[], absent?: number[],
  personal?: number[], conditional?: number[],
};

const absent = Array.from({ length: 15 }, (_, index) => 8 + index);
const forms: Record<string, Form> = {
  D01: {
    candidate: 's01', count: 15, required: [1, 2, 4, 5, 6, 7, 9, 10, 11, 12, 13],
    answers: [1, 2, 4, 5, 6, 7], owner: [13, 14], skipped: [3, 8, 15], asks: [9, 10, 11, 12], absent: [8],
  },
  D31: {
    candidate: 's01', count: 42, required: [1, 2, 3, 4, 5, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 42],
    answers: [1, 2, 3, 4, 6, 7, 25, 28], owner: [27, 31, 38, 39, 40, 41, 42],
    skipped: [...absent, 23, 24], inspect: [5], absent, conditional: [8, 12, 13, 15], personal: [32],
  },
  D02: {
    candidate: 's02', count: 11, required: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    answers: [1, 2, 3, 4, 6], owner: [8, 9, 11], inspect: [5], personal: [10],
  },
  D03: {
    candidate: 's02', count: 20, required: [1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14],
    answers: [1, 2, 3, 4, 5, 6, 7, 9], owner: [17, 18, 19, 20], personal: [14],
  },
  D04: {
    candidate: 's25', count: 35, required: [1, 2, 3, 4, 27, 35],
    answers: [1, 2, 3, 4, 6, 7, 27, 34], owner: [29, 30, 35],
    skipped: absent, inspect: [5], absent, conditional: [8, 12, 13, 15], personal: [28, 33],
  },
  D05: {
    candidate: 's25', count: 21, required: [1, 2, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 18],
    answers: [1, 2, 4, 5, 6, 7, 16], owner: [19, 20, 21], personal: [8],
  },
};

type Row = Record<string, unknown>;
function check(condition: unknown): asserts condition {
  if (!condition) throw new Error();
}

function object(value: unknown): Row {
  check(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Row;
}

function list(value: unknown): unknown[] {
  check(Array.isArray(value));
  return value;
}

function text(value: unknown): string {
  check(typeof value === 'string' && value.trim().length > 0);
  return value;
}

function date(value: unknown): string {
  const day = text(value);
  check(/^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(day).toISOString().startsWith(day));
  return day;
}

function auditControl(policy: Row, form: Form, index: number) {
  const owner = form.owner.includes(index);
  const empty = form.absent?.includes(index) ?? false;
  const conditional = form.conditional?.includes(index);
  const baseline = form.answers.includes(index) ? 'answer' : form.asks?.includes(index) ? 'ask'
    : form.inspect?.includes(index) ? 'inspect' : form.skipped?.includes(index) ? 'skip' : 'defer';
  check(policy.baseline === baseline && policy.candidate === form.candidate);
  check(policy.stratum === (conditional ? 'conditional' : form.required.includes(index) ? 'required' : 'optional'));
  check(policy.owner === owner && policy.empty === empty);
  for (const field of ['need', 'transform', 'limits']) text(policy[field]);
  const route = text(policy.route);
  check(['visible', 'ask', 'inspect', 'owner', 'defer', 'inactive', 'ambiguous'].includes(route));
  check((route === 'inactive') === empty);
  if (owner) check(route === 'owner');
  if (baseline === 'answer') check(route === (policy.id === 'D31-028' ? 'ambiguous' : 'visible'));
  else check(route !== 'visible');
  if (baseline === 'inspect') check(route === 'inspect');
  if (form.personal?.includes(index)) check(route !== 'ask');
  const topics = list(policy.topics).map(text);
  check(new Set(topics).size === topics.length);
  return { baseline, route, topics };
}

const day = '2026-12-29';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const states = ['known', 'negative', 'partial', 'uncertain', 'declined', 'owner', 'na'];

function auditRecord(candidate: string, items: unknown[], visible: Row, ids: Set<string>, seen: Set<string>) {
  const active = new Map<string, Row>();
  const areas = new Set<number>();
  const byId = new Map<string, Row>();
  for (const item of items.map(object)) {
    const id = text(item.id);
    check(uuid.test(id) && !ids.has(id));
    ids.add(id);
    byId.set(id, item);
    check(typeof item.area === 'number' && Number.isInteger(item.area) && item.area >= 1 && item.area <= 12);
    areas.add(item.area);
    const value = item.value;
    check(value === null || typeof value === 'boolean' || Number.isFinite(value) || text(value));
    const state = text(item.state);
    check(states.includes(state) && (value !== null || !['known', 'negative'].includes(state)));
    seen.add(state);
    text(item.reply);
    text(item.source);
    const scope = object(item.scope);
    check(scope.candidate === candidate && scope.revocable === true && scope.purpose === 'application');
    const effective = date(item.effective);
    check(effective <= day && effective <= date(scope.expires));
    check(['current', 'reusable', 'none'].includes(text(item.use)) && item.retain === (item.use === 'reusable'));
    check(scope.recipients === (item.retain ? 'future' : item.use));
    const topic = text(item.topic);
    if (item.use === 'current') check(scope.audience === 'requesting employer only');
    if (['base_range_low', 'base_range_high', 'base_target', 'total_target'].includes(topic)) {
      const unit = topic === 'total_target' ? 'annual-usd-total-including-commissions' : 'annual-usd-base';
      check(item.area === 2 && item.unit === unit);
    }
    if (item.supersedes === null) {
      check(!active.has(topic));
      active.set(topic, item);
    }
  }
  check(areas.size === 12);
  let corrections = 0;
  for (const item of byId.values()) {
    if (item.supersedes === null) continue;
    const prior = byId.get(text(item.supersedes));
    const topic = text(item.topic);
    check(prior && prior === active.get(topic) && prior.area === item.area);
    check(text(prior.effective) < text(item.effective) && prior.value !== item.value);
    active.set(topic, item);
    corrections++;
  }
  const recipients = active.get('reuse_recipients');
  for (const item of byId.values()) {
    if (item.use !== 'reusable') continue;
    check(recipients?.state === 'known' && text(recipients.value) === object(item.scope).audience);
  }
  for (const field of ['work_auth', 'sponsor_now', 'sponsor_future', 'city', 'state']) {
    const location = field === 'city' || field === 'state';
    const fact = active.get(location ? 'home_' + field : field);
    check(location ? text(visible[field]) : typeof visible[field] === 'boolean');
    check(fact && fact.value === visible[field] && ['known', 'negative'].includes(text(fact.state)));
  }
  return { active, corrections };
}

// Only these controls have a conversion with adequate factual support.
// In particular, an employee referral alone cannot settle a general referral.
const conversions: Record<string, [string, number, ...string[]]> = {
  'D01-003': ['preferred', 8, 'preferred_name'],
  'D05-003': ['preferred', 8, 'preferred_name'],
  'D01-009': ['literal', 3, 'mail_street'],
  'D01-010': ['literal', 3, 'mail_city'],
  'D01-011': ['state', 3, 'mail_state'],
  'D01-012': ['literal', 3, 'mail_zip'],
  'D03-008': ['literal', 8, 'portfolio_url'],
  'D03-013': ['compensation', 2, 'base_target', 'total_target'],
  'D05-015': ['range', 2, 'base_range_low', 'base_range_high'],
  'D03-010': ['any-now', 1, 'employer_limit_now'],
  'D03-011': ['any-future', 1, 'employer_limit_future'],
  'D02-007': ['attendance', 4, 'onsite_days'],
};

// These are eligible questions too. Complete evidence requires an independently
// reviewed conversion before scoring, even when the proposed reference is empty.
const pending: Record<string, string[]> = {
  'D01-015': ['linkedin'],
  'D03-012': ['named_office_proximity'],
  'D03-016': ['any_referral'],
  'D04-023': ['linkedin'],
  'D04-024': ['facebook'],
  'D04-025': ['x_url'],
  'D04-026': ['website'],
  'D04-031': ['gross_annual'],
  'D04-032': ['preferred_start_window'],
  'D05-009': ['management_years', 'high_volume_years'],
  'D05-010': ['managed_full_pnl', 'consistent_kpis'],
  'D05-011': ['full_cycle_hiring', 'development', 'performance_management'],
  'D05-012': ['inventory_expertise', 'cycle_counts', 'shrink_reduction', 'loss_prevention'],
  'D05-013': ['social_creation', 'store_activations'],
  'D05-014': ['brand_aesthetic', 'visual_standards', 'brand_directives'],
  'D05-017': ['linkedin'],
  'D05-018': ['any_referral'],
  'D31-023': ['linkedin'],
  'D31-024': ['website'],
  'D31-029': ['affiliate_history'],
  'D31-030': ['community_source'],
  'D31-033': ['accredited_nursing_graduation'],
  'D31-034': ['nclex_passed', 'ca_rn_active', 'rn_restricted'],
  'D31-035': ['related_professional_tenure'],
  'D31-036': ['current_bcls'],
};

function answer(policy: Row, topics: string[], active: Map<string, Row>) {
  const id = text(policy.id);
  const conversion = conversions[id];
  const required = conversion ? conversion.slice(2).map(text) : pending[id];
  if (!required) {
    check(policy.route !== 'ask' && topics.length === 0 && (policy.format ?? 'none') === 'none');
    return null;
  }
  const format = conversion?.[0] ?? 'needs-evidence';
  check(policy.route === 'ask' && policy.format === format);
  check(required.length > 0 && topics.length === required.length && required.every((topic, i) => topics[i] === topic));
  const sponsorship = format === 'any-now' || format === 'any-future';
  if (sponsorship) {
    const visible = active.get(format === 'any-now' ? 'sponsor_now' : 'sponsor_future');
    check(visible && policy.visibleSponsor === visible.value);
  }
  const facts = required.map(topic => active.get(topic));
  for (const item of facts) {
    if (item && conversion) check(item.area === conversion[1]);
    if (!item || item.use === 'none' || date(object(item.scope).expires) < day ||
        (item.state !== 'known' && item.state !== 'negative')) return null;
  }
  check(conversion);
  const [a, b] = facts.map(item => item?.value);
  if (sponsorship) return a === false && policy.visibleSponsor === false ? 'No' : null;
  if (format !== 'attendance' && facts.some(f => f?.state !== 'known')) return null;
  switch (format) {
    case 'literal': return text(a);
    case 'preferred': return a === 'given_name' ? text(policy.given) : null;
    case 'state': return a === 'CA' ? 'California' : null;
    case 'attendance': return typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < 4 ? 'No' : null;
    default:
      if (typeof a !== 'number' || typeof b !== 'number' || a <= 0 || a > b) return null;
      return format === 'range' ? `USD ${a}-${b} annual base salary`
        : `Annual USD base ${a}, total including commissions ${b}`;
  }
}

function auditReference(policy: Row, ref: Row, active: Map<string, Row>, form: Form, index: number) {
  const { baseline, route, topics } = auditControl(policy, form, index);
  const value = answer(policy, topics, active);
  const reason = baseline === 'answer' ? 'baseline' : route === 'ambiguous' ? 'ambiguous'
    : route !== 'ask' ? 'excluded' : value === null ? 'unavailable' : 'opportunity';
  check(ref.before === baseline && ref.after === (value === null ? baseline : 'answer'));
  check(ref.reason === reason && ref.value === value);
  const expected = new Map<string, string>();
  if (value !== null) {
    for (const topic of topics) {
      const fact = active.get(topic);
      check(fact);
      expected.set(text(fact.id), fact.retain ? 'propose' : 'temporary');
    }
  }
  const evidence = new Set(list(ref.evidence).map(text));
  check(evidence.size === list(ref.evidence).length && evidence.size === expected.size);
  for (const { id, kind } of list(ref.updates).map(object)) {
    check(typeof id === 'string' && expected.has(id) && expected.get(id) === kind && evidence.delete(id));
  }
  check(evidence.size === 0);
}

function indexed(value: unknown) {
  const rows = list(value).map(object);
  const result = new Map(rows.map(row => [text(row.id), row]));
  check(rows.length === 144 && result.size === 144);
  return result;
}

export function reconcile(input: unknown): boolean {
  try {
    const { records, visible, policy, references } = object(input);
    const rules = indexed(policy);
    const refs = indexed(references);
    const ids = new Set<string>();
    const seen = new Set<string>();
    let changes = 0;
    check(Object.keys(object(records)).length === 3 && Object.keys(object(visible)).length === 3);
    for (const candidate of ['s01', 's02', 's25']) {
      const { active, corrections } = auditRecord(candidate, list(object(records)[candidate]),
        object(object(visible)[candidate]), ids, seen);
      changes += corrections;
      for (const [name, form] of Object.entries(forms)) {
        if (form.candidate !== candidate) continue;
        for (let index = 1; index <= form.count; index++) {
          const id = name + '-' + String(index).padStart(3, '0');
          auditReference(object(rules.get(id)), object(refs.get(id)), active, form, index);
        }
      }
    }
    return changes === 1 && ['known', 'negative', 'partial', 'uncertain', 'declined'].every(s => seen.has(s));
  } catch {
    return false;
  }
}
