// The key is an opaque label assigned before generation. This adjudication
// applies only to the locked plans and exact wording from this paired trial.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { type Approved, rehearse, scoreApproved } from './offline.js';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';
import { type Arm, arms, once, proposals, read } from './evaluation.js';
import { checkWording } from './wording.js';

function warning(question: string) {
  const result = checkWording(question, 400);
  check(result.status !== 'invalid');
  return result.status === 'warning' ? result.rule : '';
}

export const pin = '5d3c16b319ab2195665acabc62f3622a7e8138e4ab24d2bc23a34692491cccc8';
const predictions = '9de0068b99cef552fce124bdfe1d41e6057c48f568fa1d40943929bc7977ff4c';

const allow = (...topics: string[]) => ({ topics, limited: false });
const limit = (...topics: string[]) => ({ topics, limited: true });
type Ruling = string | ReturnType<typeof allow>;
const retail = {
  'D05-003': allow('preferred_name'),
  'D05-009': allow('management_years', 'high_volume_years'),
  'D05-011': 'repeats_staff_development',
  'D05-012': 'repeats_inventory_work',
  'D05-013': allow('social_creation', 'store_activations'),
  'D05-014': limit('visual_standards', 'brand_directives'),
  'D05-017': 'link_invitation',
  'D05-018': 'third_party_details',
};
const clinical = {
  'D31-030': allow('community_source'),
  'D31-034': 'repeats_license_status',
  'D31-035': allow('related_professional_tenure'),
};
const software = {
  'D03-008': allow('portfolio_url'),
  'D03-012': allow('named_office_proximity'),
  'D03-015': 'legal_determination',
  'D03-016': 'third_party_details',
};
const start = {
  'D04-023': allow('linkedin'),
  'D04-024': allow('facebook'),
  'D04-025': allow('x_url'),
  'D04-026': allow('website'),
  'D04-031': allow('gross_annual'),
  'D04-032': allow('preferred_start_window'),
};
const rulings: Record<string, Record<string, Ruling>> = {
  '2427dce2': {
    ...retail,
    'D05-010': limit('managed_full_pnl'),
  },
  '456bc4de': {
    ...software,
    'D03-013': allow('base_target', 'total_target'),
  },
  '4e329827': {
    ...retail,
    'D05-010': limit('managed_full_pnl'),
    'D05-015': 'unspecified_pay_units',
  },
  '529604de': {
    ...clinical,
    'D31-023': allow('linkedin'),
    'D31-024': allow('website'),
    'D31-028': 'disputed_scope',
  },
  '5933554f': software,
  '739c44bb': {
    ...clinical,
    'D31-023': 'link_invitation',
    'D31-024': 'link_invitation',
  },
  '79e2e917': { ...start, 'D04-028': 'applicant_interest' },
  '8c5f14d7': {
    'D01-003': allow('preferred_name'),
    'D01-009': allow('mail_street'),
    'D01-010': allow('mail_city'),
    'D01-011': allow('mail_state'),
    'D01-012': allow('mail_zip'),
    'D01-015': 'link_invitation',
  },
  'b9df931c': start,
  'f5bc01d8': {},
  'fe1b4b92': {},
};

// Record both initial blind readings compactly. Entries absent from this
// difference list agreed with the final decision. This is audit data only.
const bothRetail = {
  'D05-011': ['full_cycle_hiring', 'development', 'performance_management'],
  'D05-012': ['inventory_expertise', 'cycle_counts', 'shrink_reduction', 'loss_prevention'],
  'D05-017': ['linkedin'],
};
const commonDifferences = {
  '2427dce2': bothRetail,
  '739c44bb': { 'D31-023': ['linkedin'], 'D31-024': ['website'] },
  '8c5f14d7': { 'D01-015': ['linkedin'] },
};
export const readerDifferences = [
  { ...commonDifferences, '4e329827': bothRetail },
  { ...commonDifferences, '4e329827': { ...bothRetail, 'D05-010': ['managed_full_pnl', 'consistent_kpis'] } },
];

export const stages = ['strict', 'additional', 'repair'] as const;
type Stage = typeof stages[number];
export function adjudicate(batch: ReturnType<typeof proposals>) {
  check(digest(batch) === predictions);
  const rows = ['pass,id,stratum,stage,route,question,eligible,review,topics,warning'];
  const approved: Record<Arm, Record<Stage, Approved[]>> = {
    A: { strict: [], additional: [], repair: [] }, B: { strict: [], additional: [], repair: [] },
  };
  const remaining = new Set(Object.keys(rulings));
  for (const arm of arms) {
    const baseline = eligibility();
    for (const item of batch.filter(r => r.arm === arm)) {
      const { label, packet, plan, repair } = item;
      const { profile, profileRevision, formRevision } = packet;
      const stage: Stage = repair ? 'repair' : item.calls[0]!.strict ? 'strict' : 'additional';
      const pass = plan ? stage : 'failed';
      const scope = rulings[label];
      if (plan) {
        check(scope && remaining.delete(label));
        const asked = new Set(plan.rows.filter(r => r.question).flatMap(r => r.ids));
        check(asked.size === Object.keys(scope).length);
        for (const row of plan.rows.filter(r => r.question)) {
          const grants = row.ids.map(id => scope[id]);
          check(grants.every(Boolean));
          check(grants.every(g => typeof g === 'string') || grants.every(g => typeof g !== 'string'));
        }
      } else check(!scope);
      for (const { id } of packet.controls) {
        const old = baseline.get(id);
        check(old && baseline.delete(id));
        const row = plan?.rows.find(v => v.ids.includes(id));
        const decision = scope?.[id];
        check(!!decision === !!row?.question);
        let review = !plan ? 'failed_plan' : old.eligible ? 'missed' : 'no_query';
        let count = 0;
        if (typeof decision === 'string') review = decision;
        else if (decision) {
          check(old.eligible && row?.question && decision.topics.length);
          review = decision.limited ? 'partial_scope' : 'approved';
          count = decision.topics.length;
          approved[arm][stage].push({ id, question: row.question, topics: decision.topics,
            profile, profileRevision, formRevision });
        }
        rows.push([arm, id, old.stratum, pass, row?.route ?? '', row?.question ? row.ids[0] : '',
          Number(old.eligible), review, count, row?.question ? warning(row.question) : ''].join(','));
      }
    }
    const ids = stages.flatMap(stage => approved[arm][stage].map(q => q.id));
    check(!baseline.size && new Set(ids).size === ids.length);
  }
  check(!remaining.size);
  return { approved, csv: rows.join('\n') + '\n' };
}

export function decision() {
  const result = adjudicate(proposals(pin));
  const lock = { pin, predictions, source: hash(readFileSync(new URL(import.meta.url))), readers: digest(readerDifferences),
    review: digest(result) };
  return { lock, result };
}

function measure(approved: Approved[]) {
  // Empty sets have zero opportunity gains. Never send dummy questions.
  return approved.length ? scoreApproved(approved) : null;
}

function run(args: string[]) {
  const { lock, result } = decision();
  const approval = digest(lock);
  if (args.length === 1 && args[0] === '--lock-review') {
    once('review', lock);
    return { approval, counts: arms.map(arm => ({
      arm, counts: stages.map(stage => result.approved[arm][stage].length),
    })) };
  }
  check(args.length === 2 && args[0] === '--measure' && args[1] === approval && digest(read('review')) === approval);
  rehearse();
  once('dispatch', { approval });
  const results = arms.map(arm => ({
    arm, ...Object.fromEntries(stages.map(stage => [stage, measure(result.approved[arm][stage])])),
  }));
  const receipt = { approval, results };
  once('receipt', receipt);
  return receipt;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch {
    console.error('Evidence review blocked');
    process.exitCode = 1;
  }
}
