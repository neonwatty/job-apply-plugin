import { readFileSync } from 'node:fs';
import { check } from '../freeze/boundary.js';
import { parseBody } from '../validation.js';
import type { visible } from './visible.js';

export type Packet = ReturnType<typeof visible>;
export type Row = {
  ids: string[];
  route: 'ask' | 'applicant' | 'inspect' | 'defer';
  question: string | null;
};
export type Plan = Pick<Packet, 'form' | 'formRevision' | 'profile' | 'profileRevision'> & { rows: Row[] };

export function prompt(packet: Packet) {
  const guide = readFileSync('tools/application-training/clarify/questions.md', 'utf8');
  return guide + '\nAssigned packet\n' + JSON.stringify(packet);
}

export function validate(packet: Packet, raw: string): Plan {
  const value = parseBody(raw) as Plan;
  check(Object.keys(value).sort().join() === 'form,formRevision,profile,profileRevision,rows');
  check(value.form === packet.form && value.formRevision === packet.formRevision
    && value.profile === packet.profile && value.profileRevision === packet.profileRevision);
  check(Array.isArray(value.rows));
  const remaining = new Set(packet.controls.map(c => c.id));
  check(remaining.size === packet.controls.length && remaining.size > 0);
  for (const row of value.rows) {
    check(Object.keys(row).sort().join() === 'ids,question,route');
    check(Array.isArray(row.ids) && row.ids.length > 0);
    for (const id of row.ids) check(remaining.delete(id));
    if (row.route === 'ask') {
      check(typeof row.question === 'string' && row.question.length <= 400
        && /^[^?\r\n]+\?$/.test(row.question) && row.question.trim().length > 1);
    } else {
      check(row.ids.length === 1 && row.question === null && ['inspect','defer','applicant'].includes(row.route));
    }
  }
  check(remaining.size === 0);
  return value;
}
