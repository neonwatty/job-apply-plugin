import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { archive, check, hash, restricted } from '../freeze/boundary.js';
import type { Fact } from '../freeze/score.js';
import { diagnostic, frozenCases, practice, type Case, type Example } from './cases.js';
import { counter, trial, type Boundary, type Method } from './exchange.js';

const dir = '.qa-private/contract-pilot-06';
const home = homedir();
const data = (name: string) => join(home, 'Library', 'Application Support', 'Job Apply Evaluation', name);
const keys = (name: string) => join(home, '.config', 'job-apply-evaluation', name);
const blind = 'clarification-06-v1';
const separate = 'occupation-06-v1';
const recipe = '5bcde43688ba210f784cffc174a8f400f996a510b22a53db8e15d4a4759adbe0';
const base = 'ef0ee308a9819fb0de1afb784705298e65202cfa1cba59b35aa4fff9a67b223f';
const source = 'tools/application-training/isolation/';
const controls = ['gate','exchange','cases','study','../freeze/boundary','../isolation/admission','../isolation/session'];
const read = (name: string) => readFileSync(join(dir, name), 'utf8');
const policy = () => hash(JSON.stringify([
  ...controls.map(n => hash(readFileSync(new URL(n + '.js', import.meta.url)))),
  ...[source + 'Session.swift',source + 'session.sb','tools/application-training/freeze/private.sb']
    .map(n => hash(readFileSync(n))), process.version, process.arch,
  execFileSync('/usr/bin/sw_vers', ['-buildVersion'], { encoding: 'utf8' }),
]));
type Store = ReturnType<typeof archive>;
let stage = 'setup';

async function disposable(work: (b: Boundary) => Promise<unknown>) {
  const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'candidate-check-'));
  const bin = join(scratch, 'bin');
  try {
    mkdirSync(bin);
    const binary = join(bin, 'Session');
    execFileSync('/usr/bin/xcrun', ['swiftc', '-parse-as-library', source + 'Session.swift', '-o', binary],
      { env: { PATH: '/usr/bin:/bin' }, timeout: 60_000, stdio: 'pipe' });
    const paths = Array.from({length: 7}, () => {
      const sub = join(scratch, randomUUID());
      mkdirSync(sub);
      const target = join(sub, randomUUID());
      writeFileSync(target, randomUUID(), { mode: 0o600 });
      return target;
    });
    stage = 'practice';
    const b = { paths, binary };
    for (const method of ['scoped','model'] as const) {
      check(await trial(b, method, practice(), 0, false, counter()) === 'passed');
      check(await trial(b, method, practice(), 1, true, counter()) === 'passed');
    }
    return await work(b);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    check(!existsSync(scratch));
  }
}

function seal(b: Boundary) {
  stage = 'seal';
  const script = read('role-examples.ts');
  check(hash(script) === recipe);
  const module = ts.transpileModule(script, {compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
  }}).outputText;
  const rows = diagnostic(restricted(b.paths, module, null) as Example[]);
  check(rows.length === 30 && rows.filter(x => x.next).length === 1);
  check(!existsSync(data(separate)) && !existsSync(keys(separate)));
  const store = archive(data(separate), keys(separate), true);
  try {
    const cases = store.write('cases', rows);
    const version = { cases, policy: policy(), base, recipe };
    const pin = store.write('version', version);
    return { ...version, pin };
  } finally { store.close(); }
}

const tally = () => ({ answers: counter(), pairs: counter(), follow: counter(), crossed: counter(),
  currentOnly: 0, reusable: 0, states: {} as Record<string, ReturnType<typeof counter>> });
const groups = () => ({ clinical: tally(), retail: tally(), frozen: tally() });

let partial: { scoped: ReturnType<typeof groups>; model: ReturnType<typeof groups> } | undefined;
let interrupted = false;
let unscored = 0;
async function counted(...args: Parameters<typeof trial>) {
  check(!interrupted);
  unscored = 1;
  const result = await trial(...args);
  check(!interrupted);
  unscored = 0;
  return result;
}

async function measure(b: Boundary, method: Method, cases: Case[], groupsForArm: ReturnType<typeof groups>) {
  for (const [i, item] of cases.entries()) {
    check(item.group !== 'practice');
    const totals = groupsForArm[item.group];
    const relevant = item.record.filter(f => f.topic === item.key && !item.record.some(g => g.supersedes === f.id));
    check(relevant.length <= 1);
    const state = relevant[0]?.state ?? 'unknown';
    const byState = totals.states[state] ??= counter();
    const order = i % 2 === 1;
    const a = await counted(b, method, item, 0, order, totals.follow);
    totals.answers[a]++;
    byState[a]++;
    const z = await counted(b, method, item, 1, !order, totals.follow);
    totals.answers[z]++;
    byState[z]++;
    if (state === 'known' || state === 'negative') {
      const count = Number(a === 'passed') + Number(z === 'passed');
      if (relevant[0]!.retain) totals.reusable += count;
      else totals.currentOnly += count;
    }
    totals.pairs[a === 'passed' ? z : a]++;
    // Cross both orders on the first case in each cohort to separate order from wording.
    if (i === 0 || (item.group === 'retail' && i === 12)) {
      totals.crossed[await counted(b, method, item, 0, !order, counter())]++;
      totals.crossed[await counted(b, method, item, 1, order, counter())]++;
    }
  }
}

async function evaluate(b: Boundary, store: Store, originals: Store) {
  stage = 'verify';
  const receipt = JSON.parse(read('checks/simulator-version.json'));
  const v = store.verify('version', receipt.pin) as typeof receipt;
  check(v.policy === policy() && v.base === base && v.recipe === recipe);
  const parts = originals.verify('intake', base) as Record<string,string>;
  const paths = [...store.probes('cases'), originals.probes('rules')[0]!,
    ...['s01','s02','s25'].map(id => originals.probes(id)[1]!)];
  check(paths.length === 7 && new Set(paths).size === 7);
  const boundary = { binary: b.binary, paths };
  const results = { scoped: groups(), model: groups() };
  partial = results;
  process.once('SIGINT', () => { interrupted = true; });
  process.once('SIGTERM', () => { interrupted = true; });
  for (const method of ['scoped','model'] as const) {
    stage = method + '-roles';
    await measure(boundary, method, store.verify('cases', v.cases) as Case[], results[method]);
    stage = method + '-profiles';
    for (const id of ['s01','s02','s25']) {
      const items = originals.verify(id, parts[id]!) as Fact[];
      await measure(boundary, method, frozenCases(id, items), results[method]);
    }
  }
  check(v.policy === policy());
  return { pin: receipt.pin, results };
}

async function main() {
  const mode = process.argv[2];
  check(['--practice','--seal','--measure'].includes(mode ?? ''));
  return disposable(async b => {
    if (mode === '--practice') return { practice: 'passed' };
    if (mode === '--seal') return seal(b);
    const store = archive(data(separate), keys(separate), false);
    const originals = archive(data(blind), keys(blind), false);
    try { return await evaluate(b, store, originals); }
    finally { originals.close(); store.close(); }
  });
}

void main().then(result => console.log(JSON.stringify(result))).catch(() => {
  console.log(JSON.stringify({ status: 'blocked', stage, partial, unscored }));
  process.exitCode = 1;
});
