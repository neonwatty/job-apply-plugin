// A paired experiment on the previously pinned six development forms.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { rehearse } from './offline.js';
import { digest, locked } from './pilot.js';
import { type Packet, prompt, validate } from './propose.js';
import { type Attempt, generate } from './repair.js';
import { eligibility } from './repeat.js';
import { forms, visible } from './visible.js';

const original = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
export const directory = '.qa-private/contract-pilot-06/questions-v3';
export const read = (file: string) => JSON.parse(readFileSync(join(directory, file + '.json'), 'utf8'));
export function once(file: string, value: unknown) {
  writeFileSync(join(directory, file + '.json'), JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}
export const arms = ['original', 'url'] as const;
export type Arm = typeof arms[number];
export const addition = 'For an optional link, explicitly ask for the URL the applicant would like to provide, if any.';

export function instructions(packet: Packet, arm: Arm) {
  const text = prompt(packet);
  if (arm === 'original') return text;
  const boundary = '\nAssigned packet\n';
  check(arm === 'url' && text.endsWith(boundary + JSON.stringify(packet)));
  return text.replace(boundary, addition + '\n' + boundary);
}

const cells = forms.flatMap(form => arms.map(arm => ({ form, arm, id: arm + '-' + form })));

function snapshot() {
  const { packets, model } = locked(original);
  check(model.model === 'gpt-6-luna' && model.effort === 'medium');
  const eligible = eligibility();
  const inputs = cells.map(({ form, arm, id }) => {
    const packet = visible(form);
    check(hash(prompt(packet)) === packets[form]);
    if (arm === 'original') for (const c of packet.controls) {
      check(eligible.get(c.id)?.stratum === (c.required ? 'required' : 'optional'));
      check(eligible.delete(c.id));
    }
    return [id, hash(instructions(packet, arm))];
  });
  check(!eligible.size);
  const code = ['trial', 'diagnosis', 'repair', 'repeat'].map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  return { original, model, inputs, code, protocol: hash(readFileSync('tools/application-training/clarify/trial.md')) };
}

function verify(pin: string) {
  const manifest = read('manifest');
  check(digest(manifest) === pin && digest(manifest.snapshot) === digest(snapshot()));
  const labels = manifest.labels as string[];
  check(labels.length === cells.length && new Set(labels).size === cells.length);
  return { labels, model: manifest.snapshot.model };
}

function draft(pin: string, id: string) {
  const { model } = verify(pin);
  const cell = cells.find(c => c.id === id);
  check(cell);
  const packet = visible(cell.form);
  const input = instructions(packet, cell.arm);
  once(id + '-start', { pin, id });
  const stages: string[] = [];
  generate(packet, input, text => hosted(text, model), (stage, result) => {
    once(id + '-' + stage, { pin, id, stage, result });
    stages.push(result.status === 'invalid' ? result.issue.rule : result.status);
  });
  return { id, stages };
}

function outcomes(pin: string) {
  const { labels } = verify(pin);
  return cells.map(({ form, arm, id }, index) => {
    check(digest(read(id + '-start')) === digest({ pin, id }));
    const packet = visible(form);
    const attempt = (stage: string) => {
      const value = read(id + '-' + stage);
      check(value.pin === pin && value.id === id && value.stage === stage);
      const result: Attempt = value.result;
      check(result.status === 'valid' || result.status === 'invalid');
      if (result.status === 'valid') validate(packet, JSON.stringify(result.plan));
      else check(result.issue.rule !== 'unclassified' && /^[a-f0-9]{64}$/.test(result.digest));
      return result;
    };
    const first = attempt('first');
    const hasRepair = existsSync(join(directory, id + '-repair.json'));
    check(hasRepair === (first.status === 'invalid'));
    const repair = hasRepair ? attempt('repair') : null;
    const final = repair ?? first;
    return { arm, packet, label: labels[index]!, first, repair, plan: final.status === 'valid' ? final.plan : null };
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
    console.error('Paired clarification trial blocked');
    process.exitCode = 1;
  }
}
