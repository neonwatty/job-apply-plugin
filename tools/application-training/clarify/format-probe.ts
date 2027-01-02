// Separate structural diagnostic. This never unlocks a private candidate or
// scores questions. Persist only plan digests, validation codes and counts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted, rehearseHosted } from './hosted.js';
import { digest, locked, read } from './pilot.js';
import { prompt } from './propose.js';
import { generate } from './repair.js';
import { forms, visible } from './visible.js';

const directory = '.qa-private/contract-pilot-06/format-only';
const prior = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
// Match the historical repair text exactly, including its placement after the packet.
const supplement = [
  'Formatting check. Each non-ask row needs exactly one id and question set to null.',
  'For ask rows use exactly one question mark at the end and no line breaks.',
  'Use each occurrence id once across all rows. Return only the requested JSON object.',
].join(' ');

function record(name: string, value: unknown) {
  writeFileSync(directory + '/' + name + '.json', JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}

function run(args: string[]) {
  const { model, packets } = locked(prior);
  check(hash(supplement) === read('baseline').supplement);
  const code = ['format-probe', 'repair', 'diagnosis'].map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  const inputs = forms.map(form => {
    const packet = visible(form);
    const base = prompt(packet);
    check(hash(base) === packets[form]);
    return { packet, text: base + '\n' + supplement };
  });
  const manifest = { prior, code, model, inputs: inputs.map(i => hash(i.text)) };
  const pin = digest(manifest);
  if (args.length === 1 && args[0] === '--prepare') {
    check(!existsSync(directory));
    rehearseHosted(model);
    mkdirSync(directory, { mode: 0o700 });
    record('manifest', manifest);
    return { pin, model };
  }
  check(args.length === 2 && pin === args[0] && hash(readFileSync(directory + '/manifest.json')) === pin);
  const item = inputs.find(i => i.packet.form === args[1]);
  check(item);
  const { packet, text } = item;
  const form = packet.form;
  record(form + '-start', { form, pin });
  const stages: string[] = [];
  generate(packet, text, request => hosted(request, model), (stage, result) => {
    const outcome = result.status === 'valid'
      ? { status: result.status, digest: digest(result.plan), preserved: result.preserved }
      : result;
    record(form + '-' + stage, { form, pin, stage, outcome });
    stages.push(result.status === 'invalid' ? result.issue.rule : result.status);
  });
  return { form, stages };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2))));
  } catch {
    console.error('Structural probe blocked');
    process.exitCode = 1;
  }
}
