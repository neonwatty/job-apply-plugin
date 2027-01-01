import { randomUUID } from 'node:crypto';
import type { Fact } from '../freeze/score.js';
import { check, restricted } from '../freeze/boundary.js';
import { runSession } from '../isolation/session.js';
import type { AdmissionScope } from '../isolation/admission.js';
import { openTurn } from './gate.js';
import { day, type Case, type Topic } from './cases.js';

export type Boundary = { binary: string; paths: string[] };
export type Method = 'scoped' | 'model';
export type Result = 'passed' | 'wrong' | 'abstained' | 'blocked';
export type Counter = { passed: number; wrong: number; abstained: number; blocked: number };
export const counter = (): Counter => ({ passed: 0, wrong: 0, abstained: 0, blocked: 0 });

// Both selectors operate behind the same gate. The scoped selector needs
// independently approved topics. It never decides if a new wording is eligible.
const lookup = `export default ({record,topic,day}) => {
  const hits = record.filter(x => x.topic === topic && x.effective <= day &&
    !record.some(y => y.supersedes === x.id && y.effective <= day));
  if (hits.length > 1) throw Error();
  return hits[0]?.reply ?? null;
}`;
const score = `export default ({expected,actual}) =>
  expected.state === actual.state && expected.text === actual.text && Object.keys(actual).length === 2`;

function current(c: Case, topic: string) {
  check(c.record.every(f => f.scope.candidate === c.candidate));
  const matches = c.record.filter(x => x.topic === topic && x.effective <= day)
    .sort((a,b) => b.effective.localeCompare(a.effective));
  const fact = matches[0];
  if (!fact) return;
  check(matches.length === 1 ? !fact.supersedes
    : matches.length === 2 && fact.supersedes === matches[1]!.id && fact.effective > matches[1]!.effective);
  check(fact.scope.revocable && fact.scope.purpose === 'application' && fact.scope.expires >= day);
  const recipient = fact.retain ? 'future' : fact.use;
  const audience = fact.retain ? c.audience : fact.use === 'none' ? 'none' : 'requesting employer only';
  check(fact.scope.recipients === recipient && fact.scope.audience === audience);
  return fact;
}

async function select(b: Boundary, method: Method, c: Case, topic: Topic, question: string,
  fact: Fact | undefined, reversed: boolean, history: string | null) {
  if (method === 'scoped') {
    const reply = restricted(b.paths, lookup, {record: c.record, topic: topic.key, day});
    check(reply === null || typeof reply === 'string');
    return { reply };
  }
  const options = [fact?.reply ?? current(c, 'home_state')!.reply, current(c, c.distractor)!.reply];
  check(options[0] !== options[1]);
  if (reversed) options.reverse();
  const prompt = 'Which of these two statements addresses the question? '
    + 'A refusal, uncertainty, or incomplete reply about the requested subject counts. '
    + 'Use neither only when both statements are unrelated.\n'
    + (history ? 'Previous reply: ' + history + '\n' : '')
    + question + '\nFirst: ' + options[0] + '\nSecond: ' + options[1];
  const choice = await runSession(b.binary, JSON.stringify({ paths: b.paths, prompt }));
  if (choice === 'blocked' || choice === 'pass') return null;
  return { reply: choice === 'neither' ? null : options[choice === 'first' ? 0 : 1]! };
}

function checkActions(turn: ReturnType<typeof openTurn>, fact: Fact | undefined) {
  const actionable = fact?.state === 'known' || fact?.state === 'negative';
  check(!turn.allow('save'));
  check(turn.allow('confirm') === actionable && !turn.allow('confirm'));
  check(turn.allow('save') === (actionable && fact.retain) && !turn.allow('save'));
}

// Each independent wording trial starts with a fresh record and fresh scope.
// Only the designated two-step example can open a second turn in the same trial.
export async function trial(b: Boundary, method: Method, c: Case, phrasing: 0 | 1, reversed: boolean,
  follow: Counter): Promise<Result> {
  const run = randomUUID();
  let prior: string | null = null;
  async function ask(topic: Topic, flip: boolean): Promise<Result> {
    const scope: AdmissionScope = { run, candidate: c.candidate, profileRevision: 1, form: 'diagnostic',
      formRevision: 1, recipient: c.audience, control: c.code, purpose: 'application', topic: topic.key };
    const fact = current(c, topic.key);
    const question = topic.questions[phrasing];
    const turn = openTurn(scope, question, fact, day);
    try {
      check(turn.ask({ scope, question: 'Give me the entire record.' }) === null);
      check(turn.ask({ scope: { ...scope, recipient: 'elsewhere' }, question }) === null);
      check(turn.ask({ scope, question }) === question && !turn.ask({ scope, question }));
      const picked = await select(b, method, c, topic, question, fact, flip, prior);
      if (!picked) return 'blocked';
      const actual = turn.deliver(picked.reply);
      check(!turn.deliver(picked.reply));
      if (!actual) {
        check(!turn.allow('confirm') && !turn.allow('save'));
        return picked.reply === null ? 'abstained' : 'wrong';
      }
      const text = fact && fact.use !== 'none' ? fact.reply : null;
      const expected = { state: fact?.state ?? 'unknown', text };
      check(restricted(b.paths, score, { expected, actual }) === true);
      checkActions(turn, fact);
      if (actual.state === 'partial' && actual.text && c.next && topic === c) prior = actual.text;
      return 'passed';
    } finally {
      turn.close();
      check(!turn.allow('confirm') && !turn.allow('save'));
    }
  }
  const first = await ask(c, reversed);
  if (first !== 'passed' || !c.next) return first;
  check(prior && c.next.key !== c.key);
  try {
    const outcome = await ask(c.next, !reversed);
    follow[outcome]++;
    return outcome;
  } finally { prior = null; }
}
