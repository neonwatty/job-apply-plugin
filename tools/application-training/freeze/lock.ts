// Run only under the trusted local controller. The sole public outputs are
// counts, a version commitment, or a fixed failure stage. Never print errors.
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { archive, check, hash, restricted } from './boundary.js';
import { prepare, type Rubric } from './policy.js';
import { probe } from './probe.js';
import { record } from './records.js';
import type score from './score.js';
import type { Fact, Policy } from './score.js';
import { summarize } from './summary.js';

const stageDir = '.qa-private/contract-pilot-06';
const input = '.qa-private/contract-pilot-05/freeze.json';
const program = (file: string) => readFileSync(new URL('./' + file + '.js', import.meta.url), 'utf8');
const text = (name: string) => readFileSync(join(stageDir, name), 'utf8');
const digest = (value: unknown) => hash(JSON.stringify(value));
const asOf = '2026-12-29';
const study = 'clarification-06-v1';
const home = homedir();
const root = join(home, 'Library', 'Application Support', 'Job Apply Evaluation', study);
const keydir = join(home, '.config', 'job-apply-evaluation', study);

type Store = ReturnType<typeof archive>;
type Prepared = ReturnType<typeof prepare>;
type Bundle = { approved: Prepared; programs: { author: string; scorer: string; checker: string }; revision: string };
type Parts = Record<string, string>;
type Reference = ReturnType<typeof score>;
let stage = 'setup';
let committedInputs: string | undefined;

function reviewed(rehearsal: boolean): Bundle {
  const rubric = text('rubric.json');
  check(hash(rubric) === '54699b02d6f51681ebb3332bf76da980a317c2b2843bd1d091acf71b15a67e60');
  check(hash(readFileSync(input)) === 'fbe2668157f56229183cd55072e31bfbdb9c9aa024480ae2aaae02a6e6799415');
  const approved = prepare(JSON.parse(rubric) as Rubric[]);
  const recipe = text('author.ts');
  check(hash(recipe) === '589a420efef227d8d0a2cba69144c27f586397cd90fad210f5b3d6416c92f55f');
  check(hash(readFileSync('tools/application-training/freeze/reconcile.ts'))
    === 'b727e32f07aeeadd7ed446a0fb3f8823eaddcf5563935044dc8b25fc1b6e55c4');
  const author = ts.transpileModule(recipe, { compilerOptions: {
    module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const programs = {
    author: rehearsal ? program('rehearsal') : author + '\nimport {randomInt} from "node:crypto";'
      + '\nexport default brief => author(brief, n => randomInt(n));',
    scorer: program('score'),
    checker: program('reconcile') + '\nexport default reconcile;',
  };
  return { approved, programs, revision: asOf };
}

function references(store: Store, bundle: Bundle, parts: Parts) {
  const { policy, visible } = bundle.approved;
  const records: Record<string, Fact[]> = {};
  for (const { id } of bundle.approved.briefs) {
    records[id] = store.verify(id, parts[id]!) as Fact[];
  }
  const files = [...store.probes('rules'), ...bundle.approved.briefs.map(b => store.probes(b.id)[1]!)];
  stage = 'scoring';
  const refs = restricted(files, bundle.programs.scorer, { records, policy }) as Reference;
  stage = 'independent-check';
  const audit = (rows: Reference, rules: Policy[]) => restricted(files, bundle.programs.checker,
    { records, visible, references: rows, policy: rules });
  check(audit(refs, policy) === true);
  // Negative controls also guard against a constant-success checker.
  check(audit(refs.slice(1), policy) === false);
  const amputated = policy.map(r => r.id === 'D05-009' ? { ...r, topics: [] } : r);
  check(audit(refs, amputated) === false);
  return refs;
}

function recover(store: Store, inputPin: string) {
  stage = 'verify-inputs';
  const parts = store.verify('intake', inputPin) as Parts;
  const bundle = store.verify('rules', parts.rules!) as Bundle;
  check(bundle.revision === asOf);
  check(bundle.programs.scorer === program('score'));
  check(bundle.programs.checker === program('reconcile') + '\nexport default reconcile;');
  check(digest(prepare(bundle.approved.rubric)) === digest(bundle.approved));
  for (const { id } of bundle.approved.briefs) store.verify(id, parts[id]!);
  return { parts, bundle };
}

function replay(store: Store, fingerprint: string) {
  stage = 'verify-seal';
  const manifest = store.verify('manifest', fingerprint) as { intake: string; references: string };
  const { parts, bundle } = recover(store, manifest.intake);
  const recomputed = references(store, bundle, parts);
  stage = 'compare';
  check(digest(recomputed) === digest(store.verify('references', manifest.references)));
  return summarize(bundle.approved.policy, recomputed);
}

function create(base: string, keys: string, rehearsal: boolean) {
  stage = 'input-review';
  const bundle = reviewed(rehearsal);
  check(!existsSync(base) && !existsSync(keys));
  const store = archive(base, keys, true);
  let fingerprint: string;
  try {
    stage = 'lock-policy';
    const parts: Parts = { rules: store.write('rules', bundle) };
    stage = 'author';
    for (const { id, data } of bundle.approved.briefs) {
      // A fresh child receives exactly one brief. The controller adds provenance
      // and opaque identifiers only after authoring has completed.
      const draft = restricted(store.probes('rules'), bundle.programs.author, data);
      parts[id] = store.write(id, record(id, draft));
    }
    // The join has no opportunity to influence the already sealed records.
    stage = 'lock-inputs';
    const intake = store.write('intake', parts);
    if (!rehearsal) committedInputs = intake;
    const frozen = recover(store, intake);
    const refs = references(store, frozen.bundle, frozen.parts);
    stage = 'lock-reference';
    fingerprint = store.write('manifest', { intake, references: store.write('references', refs) });
  } finally {
    store.close();
  }
  const fresh = archive(base, keys, false);
  try { return { fingerprint, intake: committedInputs, counts: replay(fresh, fingerprint) }; }
  finally { fresh.close(); }
}

async function main() {
  const [mode, pin] = process.argv.slice(2);
  if ((mode === '--verify' || mode === '--verify-inputs') && pin && /^[0-9a-f]{64}$/.test(pin)) {
    const store = archive(root, keydir, false);
    try {
      if (mode === '--verify-inputs') {
        recover(store, pin);
        return { intake: pin, status: 'verified' };
      }
      return { fingerprint: pin, counts: replay(store, pin) };
    }
    finally { store.close(); }
  }
  check((mode === '--rehearse' || mode === '--freeze') && !pin);
  stage = 'isolation';
  await probe();
  const tmp = mkdtempSync(join(realpathSync(tmpdir()), 'freeze-rehearsal-'));
  try { create(join(tmp, 'data'), join(tmp, 'key'), true); }
  finally { rmSync(tmp, { force: true, recursive: true }); }
  check(!existsSync(tmp));
  if (mode === '--rehearse') return { rehearsal: 'passed' };
  return create(root, keydir, false);
}

void main().then(receipt => console.log(JSON.stringify(receipt))).catch(() => {
  console.log(JSON.stringify({ status: 'blocked', stage, intake: committedInputs }));
  process.exitCode = 1;
});
