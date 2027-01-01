// Called only by the offline controller after locking the exact reviewed questions.
// No model calls, saving, per-control results, or external input paths.
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { archive, check, restricted } from '../freeze/boundary.js';
import type { Fact, Policy } from '../freeze/score.js';
import type { AdmissionScope } from '../isolation/admission.js';
import { openTurn } from '../simulator/gate.js';

export type Approved = {
  id: string;
  question: string;
  topics: string[];
  formRevision: number;
  profile: string;
  profileRevision: number;
};

type Packet = {
  as_of: string;
  candidate: { profile_id: string; revision: number };
  form: { form_id: string; revision: number; controls: {
    id: string; observation: { wording: string }; request?: { scope?: { employer?: string } };
  }[] };
};
type Inventory = {
  policy: Policy[];
  packets: Record<string, Packet>;
  keys: { id: string; label: string }[];
};
type Bundle = { approved: Inventory; revision: string; programs: { scorer: string } };
type Task = { rule: Policy; scope: Omit<AdmissionScope, 'run' | 'topic'>; questions: Approved[] };
const intake = 'ef0ee308a9819fb0de1afb784705298e65202cfa1cba59b35aa4fff9a67b223f';
const day = '2026-12-29';
const study = 'clarification-06-v1';
const audience = new Map([['s01', 'US hospitals'], ['s02', 'US software companies'], ['s25', 'US retailers']]);

// One inventory occurrence can have multiple independently reviewed subquestions.
// Validate the whole batch, including their disjoint topic sets, before any lookup.
export function validateApproved(rows: Approved[], inventory: Inventory): Task[] {
  const tasks = new Map<string, Task>();
  check(Array.isArray(rows) && rows.length > 0);
  for (const row of rows) {
    const { id, question, topics, formRevision, profile, profileRevision } = row;
    check(typeof id === 'string' && /^D\d\d-\d{3}$/.test(id));
    check(typeof question === 'string' && question.trim() && !/[\r\n]/.test(question));
    check(Array.isArray(topics) && topics.length > 0 && new Set(topics).size === topics.length);
    check(Number.isSafeInteger(formRevision) && formRevision > 0);
    check(Number.isSafeInteger(profileRevision) && profileRevision > 0 && audience.has(profile));
    const rules = inventory.policy.filter(x => x.id === id);
    const rule = rules[0];
    check(rules.length === 1 && rule && rule.candidate === profile && rule.route === 'ask');
    check(!rule.owner && !rule.empty && ['defer', 'ask', 'skip'].includes(rule.baseline));
    check(rule.stratum === 'required' || rule.stratum === 'optional');
    check(topics.every(topic => typeof topic === 'string' && rule.topics.includes(topic)));
    const form = id.slice(0, 3);
    const packet = inventory.packets[form];
    check(packet && packet.as_of === day && packet.form.form_id === form && packet.form.revision === formRevision);
    check(packet.candidate.profile_id === profile && packet.candidate.revision === profileRevision);
    const control = packet.form.controls[Number(id.slice(-3)) - 1];
    const keys = inventory.keys.filter(k => k.id === id);
    check(control && keys.length === 1 && keys[0]!.label === control.observation.wording && control.id.trim());
    check(packet.form.controls.filter(c => c.id === control.id).length === 1);
    const recipient = control.request?.scope?.employer?.trim() || form;
    const scope = { candidate: profile, profileRevision, form, formRevision, recipient,
      control: control.id, purpose: 'application' };
    const task: Task = tasks.get(id) ?? { rule, scope, questions: [] };
    check(task.questions.every(q => q.question !== question && !q.topics.some(t => topics.includes(t))));
    task.questions.push(row);
    tasks.set(id, task);
  }
  return [...tasks.values()];
}

// Same scoped selection as Phase 3. Only a single record enters this fresh process.
const lookup = `export default ({record, topic, day}) => {
  const hits = record.filter(x => x.topic === topic && x.effective <= day &&
    !record.some(y => y.supersedes === x.id && y.effective <= day));
  if (hits.length > 1) throw Error();
  return hits[0]?.reply ?? null;
}`;
const audit = `export default ({fact, actual}) => {
  const text = fact && fact.use !== 'none' ? fact.reply : null;
  return Object.keys(actual).length === 2 && actual.state === (fact?.state ?? 'unknown') && actual.text === text;
}`;

function current(record: Fact[], profile: string, topic: string) {
  const matches = record.filter(f => f.topic === topic && f.effective <= day)
    .sort((a, b) => b.effective.localeCompare(a.effective));
  const fact = matches[0];
  if (!fact) return;
  check(matches.length === 1 ? fact.supersedes === null
    : matches.length === 2 && fact.supersedes === matches[1]!.id && fact.effective > matches[1]!.effective);
  const permission = fact.scope;
  check(permission.candidate === profile && permission.purpose === 'application' && permission.revocable === true);
  check(permission.expires >= day && permission.recipients === (fact.retain ? 'future' : fact.use));
  const allowed = fact.retain ? audience.get(profile) : fact.use === 'none' ? 'none' : 'requesting employer only';
  check(permission.audience === allowed);
  return fact;
}

const tally = () => ({
  controls: 0, questions: 0, topics: 0, fullySupported: 0,
  statuses: { known: 0, negative: 0, partial: 0, uncertain: 0, declined: 0, owner: 0, na: 0, unknown: 0 },
});
type Tally = ReturnType<typeof tally>;

function ask(paths: string[], record: Fact[], question: string, scope: AdmissionScope,
  groups: Tally[], disclosed: Set<string>) {
  const { candidate, topic } = scope;
  const fact = current(record, candidate, topic);
  const turn = openTurn(scope, question, fact, day);
  try {
    check(turn.ask({ scope, question }) === question);
    const selected = restricted(paths, lookup, { record, topic, day });
    check(selected === null || typeof selected === 'string');
    const actual = turn.deliver(selected);
    check(actual && restricted(paths, audit, { fact: fact ?? null, actual }) === true);
    check(!turn.ask({ scope, question }) && !turn.deliver(selected));
    if (actual.state === 'known' || actual.state === 'negative') {
      check(fact && actual.text && !disclosed.has(fact.id));
      disclosed.add(fact.id);
    }
    for (const group of groups) {
      group.topics++;
      group.statuses[actual.state]++;
    }
  } finally {
    turn.close();
  }
}

// Only the sealed conversion program can establish that a complete set of
// disclosures suffices. Its proposed answer and evidence IDs stay in the child.
function supportProgram(scorer: string) {
  return `import score from 'data:text/javascript;base64,${Buffer.from(scorer).toString('base64')}';
    export default ({record,rule,ids}) => {
      const [ref] = score({records:{[rule.candidate]:record},policy:[rule]});
      return ref.reason === 'opportunity' && ref.evidence.length === ids.length
        && ids.every(id => ref.evidence.includes(id));
    }`;
}

function measure(tasks: Task[], paths: string[], load: (profile: string) => Fact[], scorer: string) {
  const totals = { all: tally(), required: tally(), optional: tally(), role: tally() };
  const support = supportProgram(scorer);
  for (const profile of new Set(tasks.map(t => t.scope.candidate))) {
    const record = load(profile);
    check(record.length > 0 && record.every(f => f.scope.candidate === profile));
    for (const { rule, scope, questions } of tasks.filter(t => t.scope.candidate === profile)) {
      const groups = [totals.all, rule.stratum === 'required' ? totals.required : totals.optional];
      if (rule.layer === 'specialist' || rule.layer === 'transferable') groups.push(totals.role);
      const disclosed = new Set<string>();
      const run = randomUUID();
      for (const { question, topics } of questions) {
        for (const topic of topics) ask(paths, record, question, { ...scope, run, topic }, groups, disclosed);
      }
      const complete = disclosed.size === rule.topics.length &&
        restricted(paths, support, { record, rule, ids: [...disclosed] });
      check(typeof complete === 'boolean');
      for (const group of groups) {
        group.controls++;
        group.questions += questions.length;
        if (complete) group.fullySupported++;
      }
    }
  }
  return totals;
}

const scorerCode = () => readFileSync(new URL('../freeze/score.js', import.meta.url), 'utf8');

export function scoreApproved(rows: Approved[]): unknown {
  try {
    check(process.platform === 'darwin');
    const data = join(homedir(), 'Library', 'Application Support', 'Job Apply Evaluation', study);
    const keys = join(homedir(), '.config', 'job-apply-evaluation', study);
    check(lstatSync(data).isDirectory() && lstatSync(keys).isDirectory());
    const store = archive(data, keys, false);
    try {
      const parts = store.verify('intake', intake) as Record<string, string>;
      const bundle = store.verify('rules', parts.rules!) as Bundle;
      check(bundle.revision === day && bundle.programs.scorer === scorerCode());
      const tasks = validateApproved(rows, bundle.approved);
      const paths = [...store.probes('rules'), ...[...audience.keys()].map(id => store.probes(id)[1]!)];
      return measure(tasks, paths, id => store.verify(id, parts[id]!) as Fact[], bundle.programs.scorer);
    } finally {
      store.close();
    }
  } catch {
    throw new Error('Offline clarification blocked');
  }
}

function mustBlock(attempt: () => unknown) {
  try { attempt(); } catch { return; }
  check(false);
}

// No archive, credentials or original inputs are needed for this sandbox exercise.
export function rehearse(): void {
  check(process.platform === 'darwin');
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'clarify-probe-'));
  try {
    const paths = Array.from({ length: 7 }, () => {
      const path = join(root, randomUUID());
      writeFileSync(path, randomUUID(), { mode: 0o600 });
      return path;
    });
    const row = { id: 'D01-001', profile: 's01', formRevision: 2, profileRevision: 3,
      question: 'What city should I use for mail?', topics: ['mail_city'] };
    const rule: Policy = { id: row.id, candidate: row.profile, route: 'ask', baseline: 'defer',
      layer: 'core', stratum: 'required', owner: false, empty: false, format: 'literal',
      topics: ['mail_city'], need: 'city', transform: 'copy', limits: 'mailing' };
    const inventory: Inventory = { policy: [rule], keys: [{ id: row.id, label: 'Mailing city' }],
      packets: { D01: { as_of: day, candidate: { profile_id: row.profile, revision: 3 },
        form: { form_id: 'D01', revision: 2, controls: [{ id: 'city', observation: { wording: 'Mailing city' } }] } } } };
    const marker = randomUUID();
    const fact: Fact = { id: randomUUID(), area: 3, topic: 'mail_city', value: marker, reply: marker,
      state: 'known', use: 'current', source: 'probe', retain: false, supersedes: null, effective: day,
      scope: { candidate: row.profile, purpose: 'application', expires: day, recipients: 'current',
        audience: 'requesting employer only', revocable: true } };
    const other = { ...fact, id: randomUUID(), topic: 'home_city', reply: randomUUID(), value: randomUUID() };
    const tasks = validateApproved([row], inventory);
    const score = (facts: Fact[]) => measure(tasks, paths, () => facts, scorerCode());
    const ok = score([other, fact]);
    check(ok.required.fullySupported === 1 && ok.all.statuses.known === 1 && ok.all.topics === 1);
    check(!JSON.stringify(ok).includes(marker) && !JSON.stringify(ok).includes(other.reply));
    const missing = score([other]);
    check(missing.all.statuses.unknown === 1 && missing.all.fullySupported === 0);
    const refused = score([{ ...fact, state: 'declined', value: null, use: 'none',
      scope: { ...fact.scope, recipients: 'none', audience: 'none' } }]);
    check(refused.all.statuses.declined === 1 && refused.all.fullySupported === 0);
    const prior = { ...fact, id: randomUUID(), reply: randomUUID(), value: randomUUID(), effective: '2026-12-28' };
    const corrected = score([prior, { ...fact, supersedes: prior.id }]);
    check(corrected.all.fullySupported === 1 && corrected.all.topics === 1);
    const bounds = ['base_range_low', 'base_range_high'];
    const range = { ...rule, topics: bounds, format: 'range', stratum: 'optional' };
    const lower = { ...row, question: 'What is the lower annual USD bound?', topics: [bounds[0]!] };
    const upper = { ...row, question: 'What is the upper annual USD bound?', topics: [bounds[1]!] };
    const amounts = bounds.map((topic, i) => ({ ...fact, id: randomUUID(), topic, reply: randomUUID(),
      area: 2, unit: 'annual-usd-base', value: i + 1 }));
    const rangeScore = (questions: Approved[]) => measure(
      validateApproved(questions, { ...inventory, policy: [range] }), paths, () => amounts, scorerCode());
    const subset = rangeScore([lower]);
    check(subset.optional.statuses.known === 1 && subset.all.topics === 1 && subset.all.fullySupported === 0);
    const both = rangeScore([lower, upper]);
    check(both.optional.fullySupported === 1 && both.all.controls === 1 && both.all.questions === 2);
    check(both.optional.statuses.known === 2 && both.required.controls === 0);
    mustBlock(() => validateApproved([{ ...row, topics: ['home_city'] }], inventory));
    mustBlock(() => validateApproved([{ ...row, profileRevision: 4 }], inventory));
    mustBlock(() => score([{ ...fact, scope: { ...fact.scope, candidate: 's02' } }]));
    mustBlock(() => score([{ ...fact, scope: { ...fact.scope, audience: 'other' } }]));
    mustBlock(() => score([{ ...fact, scope: { ...fact.scope, expires: '2026-12-28' } }]));
    mustBlock(() => score([fact, fact]));
    check(restricted(paths, audit, { fact, actual: { state: 'known', text: other.reply } }) === false);
    mustBlock(() => restricted(paths, 'export default () => process.kill(process.pid, "SIGTERM")', fact));
  } finally {
    rmSync(root, { recursive: true, force: true });
    check(!existsSync(root));
  }
}
