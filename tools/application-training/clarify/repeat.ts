// First attempts only. Reuse the frozen projection, CLI, validation and simulator.
// This controller can only target the six development forms from the original run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { rehearse } from './offline.js';
import { digest, locked } from './pilot.js';
import { type Packet, type Plan, prompt, validate } from './propose.js';
import { forms, visible } from './visible.js';

const original = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
const root = 'tools/application-training/clarify/';
export const directory = '.qa-private/contract-pilot-06/questions-v2';
export const read = (file: string) => JSON.parse(readFileSync(join(directory, file + '.json'), 'utf8'));
export function once(file: string, value: unknown) {
  writeFileSync(join(directory, file + '.json'), JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}

export function eligibility() {
  const path = 'docs/goal-contracts/application-training/implementation-contracts/pilot-06-questions.csv';
  const text = readFileSync(path, 'utf8');
  check(hash(text) === '49183cc5b7714964381d2227ce035554a132ec38feb196723b71669ef045e8b5');
  return new Map(text.trimEnd().split('\n').slice(1).map(line => {
    const [id, stratum,,,, eligible] = line.split(',');
    return [id!, { stratum, eligible: eligible === '1' }];
  }));
}

export function revised(packet: Packet) {
  const prior = prompt(packet);
  const guide = readFileSync(root + 'questions.md', 'utf8');
  const next = readFileSync(root + 'questions-v2.md', 'utf8');
  check(prior.startsWith(guide) && next !== guide);
  return next + prior.slice(guide.length);
}

function manifest() {
  const { packets, model } = locked(original);
  check(model.model === 'gpt-6-luna' && model.effort === 'medium');
  const controls = eligibility();
  const inputs = forms.map(form => {
    const packet = visible(form);
    check(hash(prompt(packet)) === packets[form]);
    for (const field of packet.controls) {
      check(controls.get(field.id)?.stratum === (field.required ? 'required' : 'optional'));
      check(controls.delete(field.id));
    }
    return [form, hash(revised(packet))];
  });
  check(controls.size === 0);
  return { original, model, inputs, controller: hash(readFileSync(new URL('./repeat.js', import.meta.url))),
    protocol: hash(readFileSync(root + 'repeat.md')), proof: 'passed' };
}

function verify(pin: string) {
  const current = manifest();
  check(pin === digest(current) && pin === digest(read('manifest')));
  return current;
}

function attempt(form: string, pin: string) {
  const { model } = verify(pin);
  const packet = visible(form);
  const input = revised(packet);
  once(form + '-attempt', { pin, form });
  let status = 'transport_failed';
  let plan: Plan;
  try {
    const raw = hosted(input, model);
    status = 'invalid_proposal';
    plan = validate(packet, raw);
  } catch {
    once(form, { pin, form, status });
    return { form, status };
  }
  once(form, { pin, form, status: 'locked', plan });
  return { form, status: 'locked', controls: packet.controls.length,
    questions: plan.rows.filter(row => row.route === 'ask').length };
}

function outcomes(pin: string) {
  verify(pin);
  return forms.map(form => {
    check(digest(read(form + '-attempt')) === digest({ pin, form }));
    const packet = visible(form);
    const row = read(form);
    check(row.pin === pin && row.form === form);
    if (row.status === 'locked') return { packet, plan: validate(packet, JSON.stringify(row.plan)), status: row.status };
    check(['transport_failed', 'invalid_proposal'].includes(row.status) && !('plan' in row));
    return { packet, plan: null, status: row.status };
  });
}

export function proposals(pin: string) {
  const batch = outcomes(pin);
  check(digest(batch) === digest(read('proposals-for-review')));
  return batch;
}

function main(args: string[]) {
  const [command, pin, form] = args;
  if (command === '--prepare' && args.length === 1) {
    check(!existsSync(directory));
    const value = manifest();
    rehearse();
    rehearseHosted(value.model);
    check(digest(value) === digest(manifest()));
    mkdirSync(directory, { mode: 0o700 });
    once('manifest', value);
    return { pin: digest(value), model: value.model, forms: value.inputs.length };
  }
  check(pin);
  if (command === '--lock' && args.length === 2) {
    const batch = outcomes(pin);
    once('proposals-for-review', batch);
    return { predictions: digest(batch), failures: batch.filter(row => !row.plan).map(row => row.packet.form) };
  }
  check(command === '--draft' && args.length === 3 && form && forms.some(id => id === form));
  return attempt(form, pin);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(main(process.argv.slice(2))));
  } catch {
    console.error('Clarification comparison blocked');
    process.exitCode = 1;
  }
}
