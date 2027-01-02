// Both passes use the original instructions. Normalize before the one model retry.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { rehearse } from './offline.js';
import { digest, locked } from './pilot.js';
import { type Packet, type Plan, prompt } from './propose.js';
import { validatePlan, type Validation } from './plan.js';
import { type Expansion, proposeWithSplit, splitGroup } from './split.js';
import { eligibility } from './repeat.js';
import { forms, visible } from './visible.js';

const original = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
export const directory = '.qa-private/contract-pilot-06/questions-v6';
export const read = (file: string) => JSON.parse(readFileSync(join(directory, file + '.json'), 'utf8'));
export function once(file: string, value: unknown) {
  writeFileSync(join(directory, file + '.json'), JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}
export const arms = ['A', 'B'] as const;
export type Arm = typeof arms[number];

const cells = forms.flatMap(form => arms.map(arm => ({ form, arm, id: arm + '-' + form })));

function snapshot() {
  const { packets, model } = locked(original);
  check(model.model === 'gpt-6-luna' && model.effort === 'medium');
  const eligible = eligibility();
  const inputs = cells.map(({ form, arm, id }) => {
    const packet = visible(form);
    check(hash(prompt(packet)) === packets[form]);
    if (arm === 'A') for (const c of packet.controls) {
      check(eligible.get(c.id)?.stratum === (c.required ? 'required' : 'optional'));
      check(eligible.delete(c.id));
    }
    return [id, packets[form]];
  });
  check(!eligible.size);
  const code = ['split-run', 'split', 'split.test', 'wording', 'plan', 'repeat', '../freeze/policy']
    .map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  return { original, model, inputs, code, protocol: hash(readFileSync('tools/application-training/clarify/split.md')) };
}

function verify(pin: string) {
  const manifest = read('manifest');
  check(digest(manifest) === pin && digest(manifest.snapshot) === digest(snapshot()));
  const labels = manifest.labels as string[];
  check(labels.length === cells.length && new Set(labels).size === cells.length);
  return { labels, model: manifest.snapshot.model };
}

type Call = { digest: string; before: string; split?: Expansion };

function draft(pin: string, id: string) {
  const { model } = verify(pin);
  const cell = cells.find(c => c.id === id);
  check(cell);
  const packet = visible(cell.form);
  once(id + '-start', { pin, id });
  const calls: Call[] = [];
  const attempt = proposeWithSplit(packet, input => {
    if (!calls.length) check(input === prompt(packet));
    return hosted(input, model);
  }, (raw, before, split) => {
    calls.push({ digest: hash(raw), before: before.status === 'review' ? 'review' : before.issue.rule,
      ...(split ? { split } : {}) });
  });
  once(id, { pin, id, calls, attempt });
  return { id, stages: calls.map(c => c.split ? 'split' : c.before) };
}

// Invert a recorded split without storing the rejected text. The pairing
// checks below use only parsed values and never supply questions to a model.
function regroup(plan: Plan, { index, size }: Expansion) {
  check(Number.isInteger(index) && index >= 0 && Number.isInteger(size) && size >= 2);
  const rows = plan.rows.slice();
  const group = rows.slice(index, index + size);
  const first = group[0];
  check(first && group.length === size && first.route !== 'ask');
  check(group.every(r => r.ids.length === 1 && r.route === first.route && r.question === null));
  rows.splice(index, size, { ...first, ids: group.flatMap(r => r.ids) });
  return JSON.stringify({ ...plan, rows });
}

function verifyStage(packet: Packet, result: Validation, call: Call) {
  check(/^[a-f0-9]{64}$/.test(call.digest) && call.before !== 'unclassified');
  if (result.status === 'invalid') {
    check(!call.split && result.issue.rule === call.before);
    return;
  }
  check(result.status === 'review' && digest(validatePlan(packet, JSON.stringify(result.plan))) === digest(result));
  if (!call.split) return check(call.before === 'review');
  const raw = regroup(result.plan, call.split);
  const before = validatePlan(packet, raw);
  check(before.status === 'invalid' && before.issue.rule === 'nonask_grouping' && call.before === before.issue.rule);
  check(digest(splitGroup(packet, raw)) === digest(result));
}

// Separate round-trip check. One adjacent pair at a time, never a scored attempt.
function probe(packet: Packet, result: Validation) {
  if (result.status !== 'review') return 0;
  let pairs = 0;
  for (const [index, row] of result.plan.rows.entries()) {
    if (row.route === 'ask' || row.route !== result.plan.rows[index + 1]?.route) continue;
    const synthetic = regroup(result.plan, { index, size: 2 });
    check(digest(splitGroup(packet, synthetic)) === digest(result));
    pairs++;
  }
  return pairs;
}

function outcomes(pin: string) {
  const { labels } = verify(pin);
  return cells.map(({ form, arm, id }, index) => {
    check(digest(read(id + '-start')) === digest({ pin, id }));
    const packet = visible(form);
    const saved = read(id);
    check(saved.pin === pin && saved.id === id && !saved.attempt.stopped);
    const { first, repair }: ReturnType<typeof proposeWithSplit> = saved.attempt;
    const calls: Call[] = saved.calls;
    check((first.status === 'invalid') === !!repair && calls.length === (repair ? 2 : 1));
    verifyStage(packet, first, calls[0]!);
    if (repair) verifyStage(packet, repair, calls[1]!);
    const final = repair ?? first;
    const stage = repair ? (calls[1]!.split ? 'repair_split' : 'repair') : (calls[0]!.split ? 'split' : 'first');
    return { arm, packet, label: labels[index]!, first, repair, calls, stage, pairs: probe(packet, final),
      plan: final.status === 'review' ? final.plan : null } as const;
  });
}

function blinded(rows: ReturnType<typeof outcomes>) {
  return rows.filter(r => r.plan).map(({ label, packet, plan }) => ({ label, packet, plan }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function proposals(pin: string) {
  const rows = outcomes(pin);
  check(digest(rows) === read('locked').predictions && read('locked').pin === pin);
  check(digest(blinded(rows)) === digest(read('blind')));
  return rows;
}

function main(args: string[]) {
  const [command, pin, id] = args;
  if (command === '--prepare' && args.length === 1) {
    check(!existsSync(directory));
    const before = snapshot();
    rehearse();
    rehearseHosted(before.model);
    check(digest(before) === digest(snapshot()));
    const manifest = { snapshot: before, labels: cells.map(() => randomUUID().slice(0, 8)) };
    mkdirSync(directory, { mode: 0o700 });
    once('manifest', manifest);
    return { pin: digest(manifest), model: before.model, cells: cells.length };
  }
  check(pin);
  if (command === '--lock' && args.length === 2) {
    const rows = outcomes(pin);
    const lock = { pin, predictions: digest(rows) };
    once('locked', lock);
    once('blind', blinded(rows));
    return { ...lock, plans: rows.filter(row => row.plan).length };
  }
  check(command === '--draft' && args.length === 3 && id);
  return draft(pin, id);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(main(process.argv.slice(2))));
  } catch {
    console.error('Grouped-row evaluation blocked');
    process.exitCode = 1;
  }
}
