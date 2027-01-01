// Independent reviews and final adjudication of this locked pass only.
// The question generator cannot import this module or read these rulings.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { digest, once, read } from './pilot.js';
import { combined } from './recovery.js';
import { type Approved, rehearse, scoreApproved } from './offline.js';

const pin = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
const predictions = 'f7cea17a673b8d3dccd120f933823bd531eaa19836e2dd11dfff543687eae6f3';

const granted: Record<string, string[]> = {
  'D01-003': ['preferred_name'],
  'D01-009': ['mail_street'],
  'D01-010': ['mail_city'],
  'D01-011': ['mail_state'],
  'D01-012': ['mail_zip'],
  'D01-015': ['linkedin'],
  'D31-029': ['affiliate_history'],
  'D31-030': ['community_source'],
  'D31-035': ['related_professional_tenure'],
  'D03-012': ['named_office_proximity'],
  'D03-013': ['base_target', 'total_target'],
  'D04-031': ['gross_annual'],
  'D05-003': ['preferred_name'],
  'D05-009': ['management_years', 'high_volume_years'],
  'D05-010': ['managed_full_pnl', 'consistent_kpis'],
  'D05-012': ['cycle_counts', 'shrink_reduction', 'loss_prevention'],
  'D05-013': ['social_creation', 'store_activations'],
  'D05-014': ['visual_standards', 'brand_directives'],
  'D05-015': ['base_range_low', 'base_range_high'],
};

const limited = new Set(['D05-012', 'D05-014']);
const unasked = new Set(['D31-033', 'D31-036', 'D02-007', 'D03-010', 'D03-011', 'D04-032']);
const withheld: Record<string, string> = {
  'D31-023': 'link_invitation', 'D31-024': 'link_invitation', 'D03-008': 'link_invitation',
  'D04-023': 'link_invitation', 'D04-024': 'link_invitation', 'D04-025': 'link_invitation',
  'D04-026': 'link_invitation', 'D05-017': 'link_invitation',
  'D31-028': 'disputed_scope', 'D31-034': 'repeats_license_status',
  'D03-015': 'legal_determination', 'D03-016': 'third_party_details',
  'D05-018': 'third_party_details', 'D05-011': 'repeats_staff_development',
};

type Proposals = ReturnType<typeof combined>;

export function adjudicate(batch: Proposals) {
  check(digest(batch) === predictions);
  const csv = ['id,stratum,pass,route,question,eligible,review,topics'];
  const approved: Approved[] = [];
  let asked = 0;
  let permitted = 0;
  for (const { packet, plan, recovered } of batch) {
    const { formRevision, profile, profileRevision } = packet;
    for (const { ids, route, question } of plan.rows) {
      const allow = ids.every(id => granted[id]);
      check(allow || ids.every(id => !granted[id]));
      if (question) asked++;
      if (allow) permitted++;
      for (const id of ids) {
        const topics = granted[id];
        const reason = withheld[id];
        const eligible = !!(topics || unasked.has(id) ||
          (reason && !['disputed_scope', 'legal_determination'].includes(reason)));
        check(!!question === !!(reason || topics));
        check(!unasked.has(id) || !question);
        if (topics) {
          check(question && !reason);
          approved.push({ id, question, topics, formRevision, profile, profileRevision });
        }
        const control = packet.controls.find(c => c.id === id)!;
        const outcome = topics ? limited.has(id) ? 'partial_scope' : 'approved'
          : reason ?? (unasked.has(id) ? 'missed' : 'no_query');
        csv.push([id, control.required ? 'required' : 'optional', recovered ? 'recovery' : 'first',
          route, question ? ids[0] : '', Number(eligible), outcome, topics?.length ?? 0].join(','));
      }
    }
  }
  check(csv.length === 73 && approved.length === Object.keys(granted).length);
  return { approved, csv: csv.join('\n') + '\n', asked, permitted };
}

function decision() {
  const batch = combined(pin);
  check(read('supplemented').predictions === predictions && digest(read('proposals-for-review')) === predictions);
  const result = adjudicate(batch);
  const files = ['review', 'recovery'].map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  const lock = { pin, predictions, files, review: digest(result) };
  return { result, lock };
}

function run(args: string[]) {
  const { result, lock } = decision();
  if (args.length === 1 && args[0] === '--lock-review') {
    once('review', lock);
    return { approval: digest(lock), asked: result.asked, permitted: result.permitted,
      approvedControls: result.approved.length, topics: result.approved.flatMap(r => r.topics).length };
  }
  check(args.length === 2 && args[0] === '--measure' && args[1] === digest(lock)
    && args[1] === digest(read('review')));
  rehearse();
  once('dispatch', { approval: args[1] });
  // Two disjoint sets. A recovered proposal cannot earn first-pass credit.
  const primary = scoreApproved(result.approved.filter(r => !r.id.startsWith('D03-')));
  const supplement = scoreApproved(result.approved.filter(r => r.id.startsWith('D03-')));
  const receipt = { approval: args[1], primary, supplement };
  once('receipt', receipt);
  return receipt;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch {
    console.error('Clarification review blocked');
    process.exitCode = 1;
  }
}
