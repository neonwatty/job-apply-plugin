// Preserve first-pass failures. A separate format-only exercise never
// overwrites a prediction or counts as first-pass coverage.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, hash } from '../freeze/boundary.js';
import { hosted } from './hosted.js';
import { digest, directory, locked, once, read } from './pilot.js';
import { prompt, validate } from './propose.js';
import { forms, visible } from './visible.js';

const format = [
  'Formatting check. Each non-ask row needs exactly one id and question set to null.',
  'For ask rows use exactly one question mark at the end and no line breaks.',
  'Use each occurrence id once across all rows. Return only the requested JSON object.',
].join(' ');

function original(pin: string) {
  const manifest = locked(pin);
  return forms.map(id => {
    const packet = visible(id);
    check(hash(prompt(packet)) === manifest.packets[id]);
    check(digest(read(id + '-attempt')) === digest({ pin, form: id }));
    const failed = existsSync(join(directory, id + '-failure.json'));
    check(failed !== existsSync(join(directory, id + '.json')));
    const row = read(id + (failed ? '-failure' : ''));
    check(row.pin === pin && row.form === id && row.status === (failed ? 'invalid_proposal' : 'locked'));
    return { packet, plan: failed ? null : validate(packet, JSON.stringify(row.plan)) };
  });
}

function baseline(pin: string) {
  const rows = original(pin);
  return { pin, first: digest(rows), supplement: hash(format),
    failures: rows.filter(x => !x.plan).map(x => x.packet.form) };
}

export function combined(pin: string) {
  const first = baseline(pin);
  check(digest(first) === digest(read('baseline')));
  return original(pin).map(({ packet, plan }) => {
    if (plan) return { packet, plan, recovered: false };
    const value = read(packet.form + '-recovery');
    check(value.first === first.first);
    return { packet, plan: validate(packet, JSON.stringify(value.plan)), recovered: true };
  });
}

function recover(pin: string) {
  const first = baseline(pin);
  check(first.failures.length === 1);
  once('baseline', first);
  const form = first.failures[0]!;
  const packet = visible(form);
  const model = locked(pin).model;
  const input = prompt(packet) + '\n' + format;
  once(form + '-recovery-attempt', { first: first.first, model, prompt: hash(input) });
  const text = hosted(input, model);
  const plan = validate(packet, text);
  once(form + '-recovery', { first: first.first, plan });
  const frozen = { ...first, predictions: digest(combined(pin)) };
  once('supplemented', frozen);
  return frozen;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    check(process.argv.length === 4 && process.argv[2] === '--supplement' && process.argv[3]);
    console.log(JSON.stringify(recover(process.argv[3])));
  } catch {
    console.error('Recovery blocked');
    process.exitCode = 1;
  }
}
