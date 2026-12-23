import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserSuites, completeBrowserEvidence } from '../ci/browser-evidence.mjs';
import { passingNodeCounts } from '../ci/node-evidence.mjs';
import { requiredEnvironment } from '../ci/required-environment.mjs';
import { executeSuites } from '../test-runner/execute.mjs';
import { loadMatrix, suiteFiles, validateMatrix } from '../test-runner/matrix.mjs';
import { trackedPaths } from '../test-runner/git.mjs';
import { cleanEnvironment, git, withSnapshot } from './git.mjs';
import { qualitySuites } from './quality.mjs';
import { selectLocalPlan } from './policy.mjs';
import { runLocalCommand } from './process.mjs';
import { discoverConsumerGraph } from './consumer-graph.mjs';
import { evaluateFocusedClosure } from './focused-closure.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const HERE = fileURLToPath(new URL('.', import.meta.url));

export async function policyFingerprint(directory = HERE) {
  const files = [];
  for (const folder of [directory, resolve(directory, '../test-runner'), resolve(directory, '../ci')]) {
    for (const name of (await readdir(folder)).filter((name) => name.endsWith('.mjs')).sort()) {
      files.push(name, await readFile(join(folder, name)));
    }
  }
  return hash(Buffer.concat(files.map((value) => Buffer.from(value))));
}

export function successfulLocalResults(results, suites, platform = process.platform) {
  return results.length === suites.length && suites.every((suite) => {
    const result = results.find((item) => item.id === suite.id);
    if (suite.platforms && !suite.platforms.includes(platform)) return result?.status === 'skipped';
    if (suite.kind === 'node-test' && !browserSuites.has(suite.id)
      && !passingNodeCounts(suite.id, result?.nodeTests, platform)) return false;
    return result?.status === 'passed' && completeBrowserEvidence(suite.id, result.browserTests);
  });
}

export function reusableReceipt(receipt, key, now = Date.now()) {
  return receipt?.schemaVersion === 1 && receipt.key === key && receipt.status === 'passed-local'
    && receipt.mode === 'deep' && Array.isArray(receipt.results) && Array.isArray(receipt.suites)
    && successfulLocalResults(receipt.results, receipt.suites)
    && Number.isSafeInteger(receipt.completedAt) && Number.isSafeInteger(receipt.expiresAt)
    && receipt.completedAt <= now && receipt.expiresAt > now
    && receipt.expiresAt - receipt.completedAt <= 24 * 60 * 60 * 1000;
}

// Nearby receipts explain a miss. Only the exact key can authorize reuse.
async function explainMissing(receipts, identity) {
  const missing = 'no matching deep run for this commit and base';
  let recent;
  try {
    for (const entry of await readdir(receipts, { withFileTypes: true })) {
      if (!entry.isFile() || !/^[a-f0-9]{64}\.json$/.test(entry.name)) continue;
      let row;
      try { row = JSON.parse(await readFile(join(receipts, entry.name), 'utf8')); }
      catch { continue; }
      if (row?.mode !== 'deep' || row.commit !== identity.commit || !Number.isSafeInteger(row.completedAt)) continue;
      if (!recent || recent.completedAt < row.completedAt) recent = row;
    }
  } catch { return missing; }
  if (!recent) return missing;
  if (recent.base !== identity.base || recent.tag !== identity.tag) return 'base or release mode changed';
  const differences = [];
  const old = recent.environment ?? {};
  const changed = key => old[key] !== identity.environment[key];
  if (changed('lock') || changed('installedLock')) differences.push('dependencies');
  if (changed('policy') || recent.matrix !== identity.matrix) differences.push('check policy');
  if (['node', 'arch', 'platform', 'inheritedEnvironmentHash'].some(changed)) differences.push('runtime or environment');
  return differences.length ? 'changed since last run: ' + differences.join(', ') : 'no matching receipt for this check plan';
}

export async function inspectReceipt({ identity, key, receiptPath, receipts }) {
  let prior;
  try { prior = JSON.parse(await readFile(receiptPath, 'utf8')); }
  catch (error) {
    return { reason: error.code === 'ENOENT' ? await explainMissing(receipts, identity) : 'unreadable receipt' };
  }
  if (prior?.mode !== 'deep' || prior.status !== 'passed-local') return { reason: 'no passing deep result' };
  if (Object.keys(identity).some(field => JSON.stringify(identity[field]) !== JSON.stringify(prior[field]))) {
    return { reason: 'recorded target or check plan differs' };
  }
  const now = Date.now();
  if (prior.expiresAt <= now) return { reason: 'deep receipt expired' };
  if (!Array.isArray(prior.results) || prior.results.some(row => !row)
      || !reusableReceipt(prior, key, now) || !successfulLocalResults(prior.results, identity.suites)) {
    return { reason: 'invalid receipt or incomplete results' };
  }
  return { prior };
}

async function environmentIdentity(root) {
  // All inherited child-visible variables are conservatively bound without disclosure.
  const inherited = Object.entries(cleanEnvironment()).sort(([a], [b]) => a.localeCompare(b));
  return { node: process.version, platform: process.platform,
    arch: process.arch, inheritedEnvironmentHash: hash(JSON.stringify(inherited)), policy: await policyFingerprint(),
    lock: hash(await readFile(join(root, 'package-lock.json'))),
    installedLock: hash(await readFile(join(root, 'node_modules/.package-lock.json'))) };
}

export function localSuiteTimeout(mode, suite, nativeSuites) {
  const native = nativeSuites.some(candidate => candidate.id === suite.id);
  return mode === 'deep' || native ? (suite.timeoutMs ?? 900_000) : 120_000;
}

export async function describeTarget(root, snapshot, tracked, target, mode, paths) {
  const matrix = await loadMatrix(snapshot);
  const errors = validateMatrix(matrix, tracked);
  if (errors.length) throw new Error(errors.join('\n'));
  const graph = await discoverConsumerGraph(snapshot, tracked);
  const closure = evaluateFocusedClosure(graph, paths);
  const plan = selectLocalPlan(matrix, tracked, paths, { tag: target.tag, closure, mode });
  const quality = qualitySuites(mode, target);
  for (const { id } of quality) {
    if (matrix.suites.some(suite => suite.id === id)) throw new Error('reserved local suite id: ' + id);
  }
  plan.light.unshift(...quality);
  for (const suite of plan.native) {
    for (const path of suite.include) {
      let metadata;
      try { metadata = await lstat(join(snapshot, path)); } catch { /* Missing fails below. */ }
      if (!tracked.includes(path) || !metadata?.isFile() || metadata.isSymbolicLink()
        || !suiteFiles(suite, tracked).includes(path)) {
        throw new Error(`Mandatory native root unavailable: ${path}`);
      }
    }
  }

  const portable = [...plan.light, ...plan.heavy].filter((suite) => {
    if (suite.kind === 'command' || suiteFiles(suite, tracked).length) return true;
    const original = suiteFiles({ ...suite, exclude: (suite.exclude ?? []).filter((path) => !closure.nativeTests.includes(path)) }, tracked);
    return !original.length || !original.every((path) => closure.nativeTests.includes(path));
  });
  for (const suite of [...portable, ...plan.native]) {
    if (suite.kind !== 'command' && suiteFiles(suite, tracked).length === 0) {
      throw new Error(`Selected suite ${suite.id} has no tests; update local coverage rules.`);
    }
  }
  const identity = { commit: target.commit, tree: git(root, ['rev-parse', `${target.commit}^{tree}`]).trim(),
    base: target.base, tag: Boolean(target.tag), environment: await environmentIdentity(root),
    matrix: hash(JSON.stringify(matrix)), graph: graph.fingerprint, closure: closure.fingerprint,
    suites: [...portable, ...plan.native] };
  const key = hash(JSON.stringify(identity));
  const receipts = resolve(root, git(root, ['rev-parse', '--git-path', 'local-checks']).trim());
  return { plan, portable, identity, key, receipts, receiptPath: join(receipts, `${key}.json`) };
}

export async function runTarget(root, target, { mode, paths }) {
  return withSnapshot(root, target.commit, async (snapshot) => {
    const tracked = await trackedPaths(snapshot, cleanEnvironment());
    const { plan, portable, identity, key, receipts, receiptPath } =
      await describeTarget(root, snapshot, tracked, target, mode, paths);
    await mkdir(receipts, { recursive: true });
    let reused;
    if (mode === 'push' && plan.heavy.length) {
      const { prior, reason } = await inspectReceipt({ identity, key, receiptPath, receipts });
      if (!reason) {
        console.log(`Reusing verified local checks for ${target.commit.slice(0, 12)}.`);
        if (!plan.native.length) return prior;
        reused = prior;
      } else throw new Error(`Broader validation required (${plan.heavy.map((s) => s.id).join(', ')}).\n`
        + `Receipt: ${reason}.\n`
        + `Run: npm run verify:deep -- --head ${target.commit} --base ${target.base}${target.tag ? ' --release' : ''}\n`
        + 'This hook did not start browser/package suites. No passing receipt is inferred.');
    }
    const selected = reused ? plan.native : [...portable.filter((suite) => mode === 'deep'
      || plan.light.some((light) => light.id === suite.id)), ...plan.native];
    const suites = selected.map((suite) => ({
      ...suite,
      ...(suite.id === 'source-size' ? { command: ['npm', 'run', 'check:size', '--', '--base', target.base] } : {}),
      timeoutMs: localSuiteTimeout(mode, suite, plan.native),
    }));
    const startedAt = Date.now();
    let log = '';
    const output = (line) => { log += line; process.stdout.write(line); };
    // Create the disposable PATH only after receipt lookup. Its random directory
    // must never become part of the reusable identity.
    const host = await requiredEnvironment(cleanEnvironment());
    let freshResults;
    try {
      freshResults = await executeSuites(snapshot, suites, tracked, {
        environment: host.environment, concurrency: mode === 'deep' || reused ? 1 : 2,
        stdout: output, stderr: output, run: runLocalCommand,
      });
    } finally {
      await host.cleanup();
    }
    const results = reused ? [...reused.results.filter((result) => !plan.native.some((suite) => suite.id === result.id)), ...freshResults] : freshResults;
    const passed = successfulLocalResults(freshResults, suites)
      && (!reused || successfulLocalResults(results, identity.suites));
    const completedAt = Date.now();
    const receipt = { schemaVersion: 1, key, ...identity, mode: reused ? 'deep' : mode, startedAt, completedAt,
      expiresAt: reused ? reused.expiresAt : completedAt + 24 * 60 * 60 * 1000, status: passed ? 'passed-local' : 'failed',
      results, ...(reused ? { reusedPortableReceiptCompletedAt: reused.completedAt } : {}), logHash: hash(log), deferredPlatforms: suites.filter((s) => s.platforms
        && !s.platforms.includes(process.platform)).map((s) => s.id) };
    await writeFile(join(receipts, `${key}.log`), log, { mode: 0o600 });
    await writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
    if (!passed) throw new Error(`Local ${mode} validation failed; receipt retained at ${receiptPath}`);
    console.log(`Local ${mode} checks passed; ${results.length} suites. Receipts: ${receipts}`);
    return receipt;
  }, { dependencies: true });
}
