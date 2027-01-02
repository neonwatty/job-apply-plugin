import { parseBody } from '../validation.js';
import { proposePlan, validatePlan, type Validation } from './plan.js';
import type { Packet, Plan } from './propose.js';

export type Expansion = { index: number; size: number };

// Only the first reported row can be rewritten. The unchanged validator checks
// its keys, route and IDs before reporting grouping, but checks null afterwards.
function expand(packet: Packet, raw: string, original: Validation) {
  if (original.status !== 'invalid' || original.issue.rule !== 'nonask_grouping') return;
  const match = /^\/rows\/(\d+)\/ids$/.exec(original.issue.path);
  if (!match) return;
  const index = Number(match[1]);
  const plan = parseBody(raw) as Plan;
  const row = plan.rows[index];
  if (!row || row.question !== null || row.route === 'ask' || row.ids.length < 2) return;
  const rows = row.ids.map(id => ({ ...row, ids: [id] }));
  plan.rows.splice(index, 1, ...rows);
  const result = validatePlan(packet, JSON.stringify(plan));
  if (result.status === 'review') return { result, expansion: { index, size: rows.length } };
}

export function splitGroup(packet: Packet, raw: string): Validation {
  const original = validatePlan(packet, raw);
  return expand(packet, raw, original)?.result ?? original;
}

// Preserve the planner's exact model repair request for all remaining failures.
// An accepted expansion still has to pass independent review before any lookup.
export function proposeWithSplit(packet: Packet, call: (input: string) => string,
  observe?: (raw: string, original: Validation, expansion?: Expansion) => void) {
  return proposePlan(packet, input => {
    const raw = call(input);
    const original = validatePlan(packet, raw);
    const split = expand(packet, raw, original);
    observe?.(raw, original, split?.expansion);
    return split ? JSON.stringify(split.result.plan) : raw;
  });
}
