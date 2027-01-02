import { PointSyntaxError } from '../../../src/contracts/raw-json/point-text-codec.js';
import { parseBody } from '../validation.js';
import type { Packet } from './propose.js';

const instructions = {
  syntax: 'Return one raw JSON object with unique keys, finite numbers and safe integers.',
  top_keys: 'Use exactly the keys form, formRevision, profile, profileRevision and rows.',
  form: 'Copy form exactly from the assigned packet.',
  form_revision: 'Copy formRevision exactly from the assigned packet.',
  profile: 'Copy profile exactly from the assigned packet.',
  profile_revision: 'Copy profileRevision exactly from the assigned packet.',
  rows: 'Set rows to an array of row objects.',
  row_keys: 'Use a row object with exactly the keys ids, route and question.',
  ids: 'Set ids to a nonempty array of occurrence ID strings.',
  unknown_id: 'Use only occurrence ID strings copied exactly from the packet.',
  duplicate_id: 'Include each occurrence ID only once across all rows.',
  missing_id: 'Include every occurrence ID from the packet exactly once across all rows.',
  nonask_grouping: 'Use exactly one ID per row for routes other than ask.',
  nonask_null: 'Set question to JSON null for routes other than ask.',
  route: 'Set route to ask, applicant, inspect or defer.',
  ask_string: 'Set question to a string for the ask route.',
  ask_length: 'Limit the question to 400 UTF-16 code units including the final question mark.',
  ask_line_break: 'Write the question on one line without carriage returns or newlines.',
  ask_question_mark: 'Use exactly one question mark as the last character.',
  ask_blank: 'Include nonblank question text before the final question mark.',
  unclassified: 'Stop without retrying.',
};

export type Diagnostic = { rule: keyof typeof instructions; path: string; instruction: string };

function issue(rule: Diagnostic['rule'], path = ''): Diagnostic {
  return { rule, path, instruction: instructions[rule] };
}

function hasKeys(value: unknown, keys: string): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join() === keys;
}

function askIssue(question: unknown, path: string) {
  if (typeof question !== 'string') return issue('ask_string', path);
  if (question.length > 400) return issue('ask_length', path);
  if (/[\r\n]/.test(question)) return issue('ask_line_break', path);
  if (!question.endsWith('?') || question.indexOf('?') !== question.length - 1) {
    return issue('ask_question_mark', path);
  }
  if (question.trim().length <= 1) return issue('ask_blank', path);
}

// Call only after validate throws. Follow its check order and never infer success
// or a repair from a failure we cannot explain.
export function diagnose(packet: Packet, raw: string): Diagnostic {
  let value: unknown;
  try {
    value = parseBody(raw);
  } catch (error) {
    if (error instanceof PointSyntaxError || (error instanceof Error
      && (error.message === 'duplicate key' || error.message === 'unsupported number'))) {
      return issue('syntax');
    }
    return issue('unclassified');
  }
  if (!hasKeys(value, 'form,formRevision,profile,profileRevision,rows')) return issue('top_keys');
  if (value.form !== packet.form) return issue('form', '/form');
  if (value.formRevision !== packet.formRevision) return issue('form_revision', '/formRevision');
  if (value.profile !== packet.profile) return issue('profile', '/profile');
  if (value.profileRevision !== packet.profileRevision) return issue('profile_revision', '/profileRevision');
  if (!Array.isArray(value.rows)) return issue('rows', '/rows');

  const expected = new Set(packet.controls.map(c => c.id));
  if (!expected.size || expected.size !== packet.controls.length) return issue('unclassified');
  const seen = new Set<string>();
  for (const [index, row] of value.rows.entries()) {
    const path = '/rows/' + index;
    if (!hasKeys(row, 'ids,question,route')) return issue('row_keys', path);
    if (!Array.isArray(row.ids) || !row.ids.length) return issue('ids', path + '/ids');
    for (const [position, id] of row.ids.entries()) {
      const pointer = path + '/ids/' + position;
      if (!expected.has(id)) return issue('unknown_id', pointer);
      if (seen.has(id)) return issue('duplicate_id', pointer);
      seen.add(id);
    }
    if (row.route === 'ask') {
      const failure = askIssue(row.question, path + '/question');
      if (failure) return failure;
    } else {
      if (row.ids.length !== 1) return issue('nonask_grouping', path + '/ids');
      if (row.question !== null) return issue('nonask_null', path + '/question');
      if (row.route !== 'inspect' && row.route !== 'defer' && row.route !== 'applicant') {
        return issue('route', path + '/route');
      }
    }
  }
  return issue(seen.size === expected.size ? 'unclassified' : 'missing_id', '/rows');
}
