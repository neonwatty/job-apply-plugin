// Both passes use the original instructions. Only the revised planner triggers a repair.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { rehearse } from './offline.js';
import { digest, locked } from './pilot.js';
import { type Packet, prompt, validate } from './propose.js';
import { proposePlan, validatePlan, type Validation } from './plan.js';
import { eligibility } from './repeat.js';
import { forms, visible } from './visible.js';

const original = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
export const directory = '.qa-private/contract-pilot-06/questions-v5';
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
  const code = ['evaluation', 'wording', 'plan', 'repeat', '../freeze/policy']
    .map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  return { original, model, inputs, code, protocol: hash(readFileSync('tools/application-training/clarify/evaluation.md')) };
}

function verify(pin: string) {
  const manifest = read('manifest');
  check(digest(manifest) === pin && digest(manifest.snapshot) === digest(snapshot()));
  const labels = manifest.labels as string[];
  check(labels.length === cells.length && new Set(labels).size === cells.length);
  return { labels, model: manifest.snapshot.model };
}

function strict(packet: Packet, raw: string) {
  try { validate(packet, raw); return true; }
  catch { return false; }
}

function draft(pin: string, id: string) {
  const { model } = verify(pin);
  const cell = cells.find(c => c.id === id);
  check(cell);
  const packet = visible(cell.form);
  once(id + '-start', { pin, id });
  const calls: { digest: string; strict: boolean }[] = [];
  const attempt = proposePlan(packet, input => {
    if (!calls.length) check(input === prompt(packet));
    const raw = hosted(input, model);
    calls.push({ digest: hash(raw), strict: strict(packet, raw) });
    return raw;
  });
  once(id, { pin, id, calls, attempt });
  const status = (r: Validation) => r.status === 'review' ? 'review' : r.issue.rule;
  return { id, first: status(attempt.first), repair: attempt.repair && status(attempt.repair) };
}

function outcomes(pin: string) {
  const { labels } = verify(pin);
  return cells.map(({ form, arm, id }, index) => {
    check(digest(read(id + '-start')) === digest({ pin, id }));
    const packet = visible(form);
    const saved = read(id);
    check(saved.pin === pin && saved.id === id && !saved.attempt.stopped);
    const { first, repair }: ReturnType<typeof proposePlan> = saved.attempt;
    const results = repair ? [first, repair] : [first];
    check((first.status === 'invalid') === !!repair && results.length === saved.calls.length);
    for (const [i, result] of results.entries()) {
      const call = saved.calls[i];
      check(/^[a-f0-9]{64}$/.test(call.digest) && typeof call.strict === 'boolean');
      if (result.status === 'review') {
        const raw = JSON.stringify(result.plan);
        check(digest(validatePlan(packet, raw)) === digest(result) && strict(packet, raw) === call.strict);
        check(call.strict === (result.warnings.length === 0));
      } else check(result.status === 'invalid' && result.issue.rule !== 'unclassified');
    }
    const final = repair ?? first;
    return { arm, packet, label: labels[index]!, first, repair, calls: saved.calls as {digest: string; strict: boolean}[],
      plan: final.status === 'review' ? final.plan : null };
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
    console.error('Evidence evaluation blocked');
    process.exitCode = 1;
  }
}
