// The key is an opaque label assigned before generation. This adjudication
// applies only to the locked plans and exact wording from this paired trial.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { type Approved, rehearse, scoreApproved } from './offline.js';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';
import { type Arm, arms, once, proposals, read } from './split-run.js';
import { checkWording } from './wording.js';

function warning(question: string) {
  const result = checkWording(question, 400);
  check(result.status !== 'invalid');
  return result.status === 'warning' ? result.rule : '';
}

export const pin = 'b5207b3b1d8bb891d84875d88a58e5a1befcb6c05ec85e8cffcc02f9a1a1413c';
const predictions = '8173fb60262c3372fc8514d5ca8717b8b0fc090d75981dd0539575bb4fe29bed';

const allow = (...topics: string[]) => ({ topics, limited: false });
const limit = (...topics: string[]) => ({ topics, limited: true });
type Ruling = string | ReturnType<typeof allow>;
const mailing = {
  'D01-003': allow('preferred_name'),
  'D01-009': allow('mail_street'),
  'D01-010': allow('mail_city'),
  'D01-011': allow('mail_state'),
  'D01-012': allow('mail_zip'),
};
const shop = {
  'D05-009': allow('management_years', 'high_volume_years'),
  'D05-011': 'repeats_staff_development',
  'D05-012': 'repeats_inventory_work',
  'D05-013': allow('social_creation', 'store_activations'),
  'D05-014': limit('visual_standards', 'brand_directives'),
  'D05-017': 'link_invitation',
  'D05-018': 'third_party_details',
};
const linksAndSalary = {
  'D04-023': allow('linkedin'),
  'D04-024': allow('facebook'),
  'D04-025': allow('x_url'),
  'D04-026': allow('website'),
  'D04-031': allow('gross_annual'),
};
const rulings: Record<string, Record<string, Ruling>> = {
  '18f8700f': { 'D02-007': 'attendance_commitment' },
  '21c674c0': { ...mailing, 'D01-015': allow('linkedin') },
  '316b851d': {
    ...shop,
    'D05-003': allow('preferred_name'),
    'D05-010': limit('managed_full_pnl'),
    'D05-015': 'unspecified_pay_units',
  },
  '601be9a1': {
    'D03-008': allow('portfolio_url'),
    'D03-012': allow('named_office_proximity'),
    'D03-013': 'unspecified_pay_units',
    'D03-015': 'legal_determination',
    'D03-016': 'third_party_details',
  },
  '8b308103': linksAndSalary,
  '9c7939c3': {
    ...shop,
    'D05-010': 'assumes_kpi_success',
    'D05-015': allow('base_range_low', 'base_range_high'),
  },
  'aefc27f8': {
    'D31-023': 'link_invitation',
    'D31-024': 'link_invitation',
    'D31-032': 'applicant_intent',
    'D31-035': allow('related_professional_tenure'),
  },
  'b3b92a6e': { ...mailing, 'D01-015': 'link_invitation' },
  'cb804d60': {
    'D03-008': 'link_invitation',
    'D03-012': allow('named_office_proximity'),
    'D03-016': 'third_party_details',
  },
  'cf4a2998': { ...linksAndSalary, 'D04-032': allow('preferred_start_window') },
  'd15d1a7c': {},
  'fff51353': {
    'D31-005': 'repeats_residence',
    'D31-023': allow('linkedin'),
    'D31-024': allow('website'),
    'D31-026': 'personal_decision',
    'D31-027': 'repeats_authorization',
    'D31-028': 'disputed_scope',
    'D31-034': 'repeats_license_status',
    'D31-035': allow('related_professional_tenure'),
  },
};

// Each blind reader's differences from final adjudication, by asked field.
// Empty lists mean withhold. All other requested topics matched the ruling.
// Readers agreed on which eligible controls were entirely unasked.
export const readerDifferences = [
  { '316b851d': { 'D05-010': [] } },
  {
    '316b851d': {
      'D05-011': ['full_cycle_hiring', 'performance_management'],
      'D05-012': ['cycle_counts', 'shrink_reduction', 'loss_prevention'],
      'D05-014': [],
    },
    '9c7939c3': {
      'D05-010': ['managed_full_pnl'],
      'D05-011': ['full_cycle_hiring', 'performance_management'],
      'D05-012': ['shrink_reduction', 'loss_prevention'],
      'D05-014': [],
    },
    'fff51353': { 'D31-034': ['nclex_passed'] },
  },
];

export const stages = ['first', 'split', 'repair', 'repair_split'] as const;
type Stage = typeof stages[number];
export function adjudicate(batch: ReturnType<typeof proposals>) {
  check(digest(batch) === predictions);
  const rows = ['pass,id,stratum,stage,route,question,eligible,review,topics,warning'];
  const empty = (): Record<Stage, Approved[]> => ({ first: [], split: [], repair: [], repair_split: [] });
  const approved: Record<Arm, Record<Stage, Approved[]>> = { A: empty(), B: empty() };
  const remaining = new Set(Object.keys(rulings));
  for (const arm of arms) {
    const baseline = eligibility();
    for (const item of batch.filter(r => r.arm === arm)) {
      const { label, packet, plan, stage } = item;
      const { profile, profileRevision, formRevision } = packet;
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
    console.error('Split study review blocked');
    process.exitCode = 1;
  }
}
