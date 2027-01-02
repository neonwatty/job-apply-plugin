// The key is an opaque label assigned before generation. This adjudication
// applies only to the locked plans and exact wording from this paired trial.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { type Approved, rehearse, scoreApproved } from './offline.js';
import { digest } from './pilot.js';
import { eligibility } from './repeat.js';
import { type Arm, arms, once, proposals, read } from './trial.js';

export const pin = 'ff152694559a53c53665fa2ead67324af71d200a9d1181f7cb0bd96735adde0c';
const predictions = 'a8a4137037ba496e924900308027f073c583536fca3c99cf490477bf70c7d791';

const allow = (...topics: string[]) => ({ topics, limited: false });
const limit = (...topics: string[]) => ({ topics, limited: true });
type Ruling = string | ReturnType<typeof allow>;
const rulings: Record<string, Record<string, Ruling>> = {
  '135d9cc8': {
    'D31-023': allow('linkedin'),
    'D31-024': allow('website'),
    'D31-028': 'disputed_scope',
    'D31-030': allow('community_source'),
    'D31-035': allow('related_professional_tenure'),
  },
  '170335f4': {
    'D04-023': allow('linkedin'),
    'D04-024': allow('facebook'),
    'D04-025': allow('x_url'),
    'D04-026': allow('website'),
    'D04-028': 'applicant_interest',
    'D04-031': allow('gross_annual'),
    'D04-032': allow('preferred_start_window'),
  },
  '400adb6a': {},
  '53a1608b': {},
  '738678bc': {
    'D01-003': allow('preferred_name'),
    'D01-009': allow('mail_street'),
    'D01-010': allow('mail_city'),
    'D01-011': allow('mail_state'),
    'D01-012': allow('mail_zip'),
    'D01-015': allow('linkedin'),
  },
  '9368e608': {
    'D05-003': allow('preferred_name'),
    'D05-009': allow('management_years', 'high_volume_years'),
    'D05-010': limit('managed_full_pnl'),
    'D05-011': 'repeats_staff_development',
    'D05-012': 'repeats_inventory_work',
    'D05-013': allow('social_creation', 'store_activations'),
    'D05-014': limit('visual_standards', 'brand_directives'),
    'D05-015': 'assumed_pay_period',
    'D05-017': allow('linkedin'),
    'D05-018': 'third_party_details',
  },
  'db8a55f3': {
    'D04-023': 'link_invitation',
    'D04-024': 'link_invitation',
    'D04-025': 'link_invitation',
    'D04-026': 'link_invitation',
  },
};

type Stage = 'first' | 'repair';
export function adjudicate(batch: ReturnType<typeof proposals>) {
  check(digest(batch) === predictions);
  const rows = ['arm,id,stratum,pass,route,question,eligible,review,topics'];
  const approved: Record<Arm, Record<Stage, Approved[]>> = {
    original: { first: [], repair: [] }, url: { first: [], repair: [] },
  };
  const remaining = new Set(Object.keys(rulings));
  for (const arm of arms) {
    const baseline = eligibility();
    for (const item of batch.filter(r => r.arm === arm)) {
      const { label, packet, plan, repair } = item;
      const { profile, profileRevision, formRevision } = packet;
      const stage: Stage = repair ? 'repair' : 'first';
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
          Number(old.eligible), review, count].join(','));
      }
    }
    check(!baseline.size);
  }
  check(!remaining.size);
  return { approved, csv: rows.join('\n') + '\n' };
}

export function decision() {
  const result = adjudicate(proposals(pin));
  const lock = { pin, predictions, source: hash(readFileSync(new URL(import.meta.url))), review: digest(result) };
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
      arm, first: result.approved[arm].first.length, repair: result.approved[arm].repair.length,
    })) };
  }
  check(args.length === 2 && args[0] === '--measure' && args[1] === approval && digest(read('review')) === approval);
  rehearse();
  once('dispatch', { approval });
  const results = arms.map(arm => ({
    arm, first: measure(result.approved[arm].first), repair: measure(result.approved[arm].repair),
  }));
  const receipt = { approval, results };
  once('receipt', receipt);
  return receipt;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch {
    console.error('Paired clarification review blocked');
    process.exitCode = 1;
  }
}
