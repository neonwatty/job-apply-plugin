// Read one Luna response through both validators. No candidate simulator, answer
// key or scoring. Only reviewed structure can leave the run as a draft.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { check, hash } from '../freeze/boundary.js';
import { diagnose } from './diagnosis.js';
import { hosted, rehearseHosted } from './hosted.js';
import { digest, locked } from './pilot.js';
import { proposePlan, validatePlan, type Validation } from './plan.js';
import { type Packet, prompt, validate } from './propose.js';
import { forms, visible } from './visible.js';

const original = '91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d';
export const directory = '.qa-private/contract-pilot-06/questions-v4';
const cells = ['A', 'B'].flatMap(pass => forms.map(form => ({ form, name: pass + '-' + form })));
const read = (name: string) => JSON.parse(readFileSync(join(directory, name + '.json'), 'utf8'));
function once(name: string, value: unknown) {
  writeFileSync(join(directory, name + '.json'), JSON.stringify(value), { mode: 0o400, flag: 'wx' });
}

function snapshot() {
  const { model, packets } = locked(original);
  for (const form of forms) check(hash(prompt(visible(form))) === packets[form]);
  const code = ['plan', 'wording', 'diagnosis', 'compare-validation']
    .map(m => hash(readFileSync(new URL(m + '.js', import.meta.url))));
  return { original, model, code, cells };
}

function strict(packet: Packet, raw: string) {
  try {
    validate(packet, raw);
    return { rule: 'valid', path: '' };
  } catch {
    const { rule, path } = diagnose(packet, raw);
    return { rule, path };
  }
}

function compare(pin: string, name: string, model: Parameters<typeof hosted>[1]) {
  const cell = cells.find(c => c.name === name);
  check(cell);
  const packet = visible(cell.form);
  once(name + '-start', { pin, name });
  const calls: { hash: string; strict: ReturnType<typeof strict> }[] = [];
  const outcomes = proposePlan(packet, input => {
    const raw = hosted(input, model);
    calls.push({ hash: hash(raw), strict: strict(packet, raw) });
    return raw;
  });
  once(name, { pin, name, calls, outcomes });
  return { name, strict: calls[0]!.strict.rule, first: outcomes.first.status,
    repair: outcomes.repair?.status, stopped: outcomes.stopped };
}

function checkReview(packet: Packet, result: Validation, previous: ReturnType<typeof strict>) {
  if (result.status === 'review') {
    const serialized = JSON.stringify(result.plan);
    check(isDeepStrictEqual(validatePlan(packet, serialized), result));
    check(isDeepStrictEqual(strict(packet, serialized), previous));
  }
}

function summarize(pin: string) {
  check(pin === digest(read('manifest')));
  const ledger = ['pass,form,controls,strict,first,repair,missing_mark,multiple_marks,misplaced_mark'];
  const review = [];
  for (const { name, form } of cells) {
    check(isDeepStrictEqual(read(name + '-start'), { pin, name }));
    const value = read(name);
    check(value.pin === pin && value.name === name && !value.outcomes.stopped);
    const packet = visible(form);
    const first: Validation = value.outcomes.first;
    const repair: Validation | undefined = value.outcomes.repair;
    check(value.calls.length === (repair ? 2 : 1) && !!repair === (first.status === 'invalid'));
    checkReview(packet, first, value.calls[0].strict);
    if (repair) checkReview(packet, repair, value.calls[1].strict);
    const final = repair ?? first;
    const warnings = final.status === 'review' ? final.warnings : [];
    if (warnings.length) review.push({ name, packet, final });
    const disposition = (r: Validation) => r.status === 'invalid' ? r.issue.rule : r.status;
    ledger.push([name[0], form, packet.controls.length, value.calls[0].strict.rule,
      disposition(first), repair ? disposition(repair) : '',
      ...['missing_mark', 'multiple_marks', 'misplaced_mark'].map(k => warnings.filter(w => w.rule === k).length),
    ].join(','));
  }
  return { csv: ledger.join('\n') + '\n', review };
}

// Recount an already sealed experiment without opening generation or consulting
// the simulator. New drafts still require an exact live code and input match.
export function verifyComparison(expected: string) {
  const lock = read('locked');
  check(digest(lock) === expected);
  check(digest(cells.map(c => read(c.name))) === lock.outcomes);
  const { csv, review } = summarize(lock.pin);
  check(hash(csv) === lock.ledger && digest(review) === lock.warnings);
  // The visible projection can contain absent optional properties. Check the
  // exact JSON bytes supplied to reviewers, which omit undefined values.
  check(readFileSync(join(directory, 'review.json'), 'utf8') === JSON.stringify(review));
  return csv;
}

function main([command, pin, name]: string[]) {
  const manifest = snapshot();
  if (command === '--prepare' && !pin) {
    check(!existsSync(directory));
    rehearseHosted(manifest.model);
    check(isDeepStrictEqual(snapshot(), manifest));
    mkdirSync(directory, { mode: 0o700 });
    once('manifest', manifest);
    return { pin: digest(manifest), model: manifest.model, count: cells.length };
  }
  check(pin && digest(manifest) === pin && digest(read('manifest')) === pin);
  if (command === '--lock' && !name) {
    const result = summarize(pin);
    once('review', result.review);
    const lock = { pin, ledger: hash(result.csv), warnings: digest(result.review),
      outcomes: digest(cells.map(c => read(c.name))) };
    once('locked', lock);
    return { lock: digest(lock), flagged: result.review.length };
  }
  check(command === '--draft' && name);
  return compare(pin, name, manifest.model);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)))); }
  catch {
    console.error('Clarification validation comparison blocked');
    process.exitCode = 1;
  }
}
