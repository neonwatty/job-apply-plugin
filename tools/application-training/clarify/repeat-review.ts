// Adjudication for exactly one blind comparison, after all six outcomes were locked.
// The new prompt never sees this table, the eligibility map, or private replies.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { type Approved, rehearse, scoreApproved } from './offline.js';
import { digest } from './pilot.js';
import { eligibility, once, proposals, read } from './repeat.js';

export const pin = '32da5a1d02ebab4649165ea715f613d74f9e8920186b84b586f8bdace237bc4c';
const predictions = 'b18db89246b0d34a2e61505ee43b5db36b7d624fd8a9bbb62f4ba8e15b7dcf63';

// Both readers approved these exact scopes. Five retail questions only
// cover a strict subset. Record the disagreement on pay before dispatch.
const grants: Record<string, string[]> = {
  'D31-023': ['linkedin'],
  'D31-024': ['website'],
  'D31-029': ['affiliate_history'],
  'D31-030': ['community_source'],
  'D31-033': ['accredited_nursing_graduation'],
  'D31-035': ['related_professional_tenure'],
  'D04-023': ['linkedin'],
  'D04-024': ['facebook'],
  'D04-025': ['x_url'],
  'D04-026': ['website'],
  'D04-031': ['gross_annual'],
  'D04-032': ['preferred_start_window'],
  'D05-003': ['preferred_name'],
  'D05-009': ['high_volume_years'],
  'D05-010': ['managed_full_pnl'],
  'D05-011': ['full_cycle_hiring', 'performance_management'],
  'D05-012': ['shrink_reduction', 'loss_prevention'],
  'D05-013': ['social_creation', 'store_activations'],
  'D05-014': ['visual_standards', 'brand_directives'],
  'D05-017': ['linkedin'],
  'D05-018': ['any_referral'],
};
const narrower = new Set(['D05-009', 'D05-010', 'D05-011', 'D05-012', 'D05-014']);
const withheld: Record<string, string> = {
  'D31-005': 'known_residence_missing_options',
  'D31-026': 'applicant_age',
  'D31-027': 'applicant_declaration',
  'D31-028': 'disputed_scope',
  'D31-034': 'repeats_license_status',
  'D31-036': 'future_commitment',
  'D31-037': 'commute_commitment',
  'D02-005': 'unresolved_location',
  'D02-007': 'attendance_commitment',
  'D02-010': 'applicant_exercise',
  'D04-033': 'unresolved_condition',
  'D05-015': 'unclear_pay_period',
};

export function adjudicate(batch: ReturnType<typeof proposals>) {
  check(digest(batch) === predictions);
  const baseline = eligibility();
  const csv = ['id,stratum,pass,route,question,eligible,review,topics'];
  const approved: Approved[] = [];
  const failures: string[] = [];
  let asked = 0;
  for (const { packet, plan, status } of batch) {
    const { formRevision, profile, profileRevision } = packet;
    if (!plan) failures.push(packet.form);
    for (const { id } of packet.controls) {
      const old = baseline.get(id);
      check(old && baseline.delete(id));
      const row = plan?.rows.find(r => r.ids.includes(id));
      // Every actual ask in this locked comparison is ungrouped.
      check(!plan || row?.ids.length === 1);
      const topics = grants[id];
      const reason = withheld[id];
      check(!!row?.question === !!(topics || reason) && !(topics && reason));
      let decision = plan ? 'no_query' : 'failed_plan';
      if (row?.question) {
        asked++;
        if (topics) {
          check(old.eligible);
          approved.push({ id, question: row.question, topics, formRevision, profile, profileRevision });
          decision = narrower.has(id) ? 'partial_scope' : 'approved';
        } else {
          check(reason);
          decision = reason;
        }
      } else if (plan && old.eligible) decision = 'missed';
      csv.push([id, old.stratum, plan ? 'first' : status, row?.route ?? '', row?.question ? id : '',
        Number(old.eligible), decision, topics?.length ?? 0].join(','));
    }
  }
  check(!baseline.size && approved.length === Object.keys(grants).length);
  check(asked === approved.length + Object.keys(withheld).length);
  return { approved, asked, failures, csv: csv.join('\n') + '\n' };
}

export function decision() {
  const result = adjudicate(proposals(pin));
  const lock = { pin, predictions, controller: hash(readFileSync(new URL(import.meta.url))),
    review: digest(result) };
  return { result, lock };
}

function run(args: string[]) {
  const { result, lock } = decision();
  const approval = digest(lock);
  if (args.length === 1 && args[0] === '--lock-review') {
    once('review', lock);
    return { approval, asked: result.asked, approved: result.approved.length, failures: result.failures };
  }
  check(args.length === 2 && args[0] === '--measure' && args[1] === approval && digest(read('review')) === approval);
  // The two invalid forms have no approved requests, so the common valid
  // group is the entire lookup. All six forms remain in the denominator.
  check(result.failures.join() === 'D01,D03');
  rehearse();
  once('dispatch', { approval });
  const receipt = { approval, first: scoreApproved(result.approved) };
  once('receipt', receipt);
  return receipt;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch {
    console.error('Clarification comparison review blocked');
    process.exitCode = 1;
  }
}
