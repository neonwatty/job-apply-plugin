// Offline reference joins only. The application matcher never imports this module.
export type Fact = {
  id: string;
  topic: string;
  area: number;
  value: string | boolean | number | null;
  unit?: string;
  state: 'known' | 'negative' | 'partial' | 'uncertain' | 'declined' | 'owner' | 'na';
  reply: string;
  source: string;
  effective: string;
  supersedes: string | null;
  use: 'current' | 'reusable' | 'none';
  retain: boolean;
  scope: { candidate: string; purpose: string; expires: string; recipients: string; audience: string; revocable: true };
};

export type Policy = {
  id: string;
  baseline: string;
  candidate: string;
  stratum: string;
  layer: string;
  owner: boolean;
  empty: boolean;
  route: string;
  topics: string[];
  need: string;
  limits: string;
  transform: string;
  format: string;
  given?: string;
  visibleSponsor?: unknown;
};

function convert(policy: Policy, facts: Fact[]) {
  const [a, b] = facts.map(f => f.value);
  switch (policy.format) {
    case 'preferred': return a === 'given_name' && policy.given ? policy.given : null;
    case 'literal': return typeof a === 'string' && a.trim() ? a : null;
    case 'state': return a === 'CA' ? 'California' : null;
    case 'attendance': return typeof a === 'number' && a >= 0 && a < 4 ? 'No' : null;
    case 'any-now':
    case 'any-future': return policy.visibleSponsor === false && a === false ? 'No' : null;
    case 'range':
    case 'compensation':
      if (facts[0]?.unit !== 'annual-usd-base' || facts[1]?.unit !== (policy.format === 'range'
        ? 'annual-usd-base' : 'annual-usd-total-including-commissions')) return null;
      if (typeof a !== 'number' || typeof b !== 'number' || a <= 0 || b < a) return null;
      return policy.format === 'compensation'
        ? `Annual USD base ${a}, total including commissions ${b}`
        : `USD ${a}-${b} annual base salary`;
    default: throw new Error('complete evidence requires a reviewed conversion');
  }
}

// The prediction is still unsupported until each cited fragment has actually
// been disclosed and authorized for this application. No answers are sent here.
export default function join({ records, policy }: { records: Record<string, Fact[]>; policy: Policy[] }) {
  return policy.map(rule => {
    const items = records[rule.candidate]!;
    const current = items.filter(f => !items.some(other => other.supersedes === f.id));
    const audience = current.find(x => x.topic === 'reuse_recipients')?.value;
    const evidence = rule.topics.flatMap(key => current.filter(f =>
      f.topic === key && f.scope.candidate === rule.candidate && f.scope.purpose === 'application'
      && f.scope.audience === (f.retain ? audience : 'requesting employer only')
      && f.effective <= '2026-12-29' && f.scope.expires >= '2026-12-29'
      && (f.state === 'known' || f.state === 'negative') && f.use !== 'none'));
    const eligible = rule.baseline !== 'answer' && !rule.empty && !rule.owner && rule.route === 'ask'
      && evidence.length === rule.topics.length && evidence.length > 0;
    const value = eligible ? convert(rule, evidence) : null;
    const reason = rule.baseline === 'answer' ? 'baseline' : rule.route === 'ambiguous' ? 'ambiguous'
      : rule.route !== 'ask' ? 'excluded' : value === null ? 'unavailable' : 'opportunity';
    const support = value === null ? [] : evidence;
    return {
      id: rule.id, before: rule.baseline, after: value === null ? rule.baseline : 'answer', reason, value,
      evidence: support.map(f => f.id),
      updates: support.map(f => ({ id: f.id, kind: f.retain ? 'propose' : 'temporary' })),
    };
  });
}
