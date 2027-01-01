import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { settings } from '../agents/models.js';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { prompt, validate } from './propose.js';
import { forms, visible } from './visible.js';

export const directory = '.qa-private/contract-pilot-06/questions-v1';
export const digest = (body: unknown) => hash(JSON.stringify(body));
export const read = (file: string) => JSON.parse(readFileSync(join(directory, file + '.json'), 'utf8'));
export function once(file: string, value: unknown) {
  writeFileSync(join(directory, file + '.json'), JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}

function versions() {
  const modules = ['pilot', 'visible', 'propose', 'hosted', 'offline', '../freeze/boundary', '../freeze/score',
    '../agents/runner', '../agents/models', '../isolation/admission', '../simulator/gate', '../validation'];
  const files = ['protocol.md', 'questions.md', 'hosted.sb', '../freeze/private.sb'];
  return digest([process.version, process.arch,
    ...modules.map(m => hash(readFileSync(new URL(m + '.js', import.meta.url)))),
    ...files.map(f => hash(readFileSync('tools/application-training/clarify/' + f))),
  ]);
}

export function locked(pin: string) {
  const manifest = read('manifest');
  check(digest(manifest) === pin && manifest.version === versions() && manifest.proof === 'passed');
  return manifest;
}

export function predictions(pin: string) {
  const manifest = locked(pin);
  return forms.map(id => {
    const packet = visible(id);
    check(hash(prompt(packet)) === manifest.packets[id]);
    const result = read(id);
    check(result.pin === pin && result.status === 'locked' && result.form === id);
    return { packet, plan: validate(packet, JSON.stringify(result.plan)) };
  });
}

async function main(args: string[]) {
  const [command, pin, id] = args;
  if (command === '--prepare') {
    const config = settings(args.slice(1));
    check(!config.run);
    const model = config.agents.clarifier;
    const { rehearse } = await import('./offline.js');
    rehearse();
    rehearseHosted(model);
    const inputs = forms.map(visible);
    const controls = inputs.flatMap(p => p.controls);
    check(controls.length === 72 && controls.filter(c => c.required).length === 39);
    const packets = Object.fromEntries(inputs.map(packet => [packet.form, hash(prompt(packet))]));
    const manifest = { version: versions(), model, packets, proof: 'passed' };
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    once('manifest', manifest);
    return { pin: digest(manifest), model, forms: inputs.length, controls: controls.length };
  }
  check(pin);
  if (command === '--lock' && args.length === 2) {
    const proposals = predictions(pin);
    const frozen = { pin, predictions: digest(proposals) };
    once('frozen', frozen);
    return { ...frozen, controls: proposals.flatMap(p => p.packet.controls).length };
  }
  check(command === '--draft' && args.length === 3 && forms.some(f => f === id));
  const manifest = locked(pin);
  const packet = visible(id!);
  const input = prompt(packet);
  check(hash(input) === manifest.packets[packet.form]);
  const form = packet.form;
  once(form + '-attempt', { pin, form });
  let status = 'transport_failed';
  try {
    const raw = hosted(input, manifest.model);
    status = 'invalid_proposal';
    const plan = validate(packet, raw);
    status = 'locked';
    once(form, { pin, form, status, plan });
    return { form, status, controls: packet.controls.length, questions: plan.rows.filter(r => r.route === 'ask').length };
  } catch {
    once(form + '-failure', { pin, form, status });
    throw new Error('blocked');
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(result => console.log(JSON.stringify(result))).catch(() => {
    console.error('Clarification check blocked');
    process.exitCode = 1;
  });
}
