import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { cleanEnvironment } from '../tools/local-checks/git.mjs';
import { reusableReceipt } from '../tools/local-checks/run.mjs';
import { executeSuites } from '../tools/test-runner/execute.mjs';
import { requiredSuiteReceipt } from '../tools/ci/run-suite.mjs';
import { passingNodeCounts, platformExclusions } from '../tools/ci/node-evidence.mjs';
import reportCounts from '../tools/test-runner/node-counts.mjs';

const verifier = fileURLToPath(new URL('../tools/ci/verify-receipt.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'ci-proof-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...cleanEnvironment(), RUNNER_TEMP: cwd, HISTORICAL_CHECKOUT: 'false' };
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false',
    'commit', '--allow-empty', '-qm', 'fixture');
  const headSha = git('rev-parse', 'HEAD');
  mkdirSync(join(cwd, 'config'));
  mkdirSync(join(cwd, 'ci-receipts'));
  const suites = [{ id: 'one', tiers: ['fast'] }, { id: 'two', tiers: ['release'] }];
  writeFileSync(join(cwd, 'config/test-matrix.json'), JSON.stringify({ suites }));
  function proof(id = 'one') {
    return { schemaVersion: 1, status: 'passed', headSha, selectedSuites: [id],
      timings: [{ id, status: 'passed', durationMs: 5 }] };
  }
  function run(receipt, { file = 'native', suite = 'one', outcome = 'success', expected = headSha,
    legacy = false, pass = false } = {}) {
    const path = join(cwd, 'ci-receipts', file + '.json');
    const output = join(cwd, 'verified-receipts', file + '.json');
    rmSync(output, { force: true });
    rmSync(path, { force: true });
    if (receipt !== undefined) writeFileSync(path, typeof receipt === 'string' ? receipt : JSON.stringify(receipt));
    const result = spawnSync(process.execPath, [verifier, file, suite], {
      cwd, encoding: 'utf8', env: { ...env, BASE_REF: headSha, EXPECTED_SHA: expected, CHECK_OUTCOME: outcome,
        HISTORICAL_CHECKOUT: String(legacy) },
    });
    assert.equal(result.status, pass ? 0 : 1, result.stderr);
    const text = readFileSync(output, 'utf8');
    assert.doesNotMatch(text + result.stderr + result.stdout, /PRIVATE FIXTURE/);
    const saved = JSON.parse(text);
    assert.equal(saved.headSha, headSha);
    assert.equal(saved.status, pass ? receipt.status : 'failed');
    return saved;
  }
  return { cwd, proof, run };
}

test('receipt must match the checked out SHA, required suites and successful step', t => {
  const { proof, run } = fixture(t);
  const other = 'a'.repeat(40);
  assert.deepEqual(run(proof(), { pass: true }), proof());
  assert.equal(run(proof(), { expected: other }).failure, 'checkout-mismatch');
  assert.equal(run({ ...proof(), headSha: other }).failure, 'receipt-sha-mismatch');
  assert.equal(run(proof(), { outcome: 'failure' }).failure, 'check-incomplete');
  for (const bad of [proof('two'), { ...proof(), timings: [] }, { ...proof(), timings: [...proof().timings, ...proof().timings] },
    { ...proof(), timings: [{ ...proof().timings[0], status: 'skipped' }] }, 'PRIVATE FIXTURE']) {
    assert.equal(run(bad).failure, 'invalid-receipt');
  }
});

test('CI keeps value-free setup and execution failures and preserves failed test timings', t => {
  const { proof, run } = fixture(t);
  assert.equal(run(undefined).failure, 'missing-receipt');
  assert.equal(run(undefined, { outcome: 'skipped' }).failure, 'setup-incomplete');
  assert.equal(run(undefined, { outcome: 'failure' }).failure, 'execution-incomplete');
  const failed = proof();
  failed.status = failed.timings[0].status = 'failed';
  assert.deepEqual(run(failed, { outcome: 'failure' }), failed);
});

test('selection, policy and older explicit release checkouts enforce distinct evidence', t => {
  const { cwd, proof, run } = fixture(t);
  const selection = { ...proof(), status: 'shadow-selection', timings: [], baseSha: proof().headSha,
    changedPaths: [], fallbackReason: null };
  const clean = run({ ...selection, extra: 'PRIVATE FIXTURE' }, { file: 'selection', pass: true });
  assert.deepEqual(clean, selection);
  for (const patch of [{ changedPaths: ['PRIVATE FIXTURE'] }, { fallbackReason: 'PRIVATE FIXTURE' },
    { selectedSuites: ['PRIVATE FIXTURE'] }, { baseSha: 'PRIVATE FIXTURE' }]) {
    assert.equal(run({ ...selection, ...patch }, { file: 'selection' }).failure, 'invalid-receipt');
  }
  const policy = { file: 'fast', suite: 'fast' };
  assert.equal(run(proof(), policy).failure, 'missing-migration-log');
  writeFileSync(join(cwd, 'migration-inventory.log'), 'checked');
  run(proof(), { ...policy, pass: true });
  const release = { file: 'release', suite: 'release' };
  const historical = { ...proof('two'), headSha: null };
  assert.equal(run(historical, release).failure, 'receipt-sha-mismatch');
  run(historical, { ...release, legacy: true, pass: true });
  mkdirSync(join(cwd, 'tools/ci'), { recursive: true });
  writeFileSync(join(cwd, 'tools/ci/verify-receipt.mjs'), '');
  assert.equal(run(historical, { ...release, legacy: true }).failure, 'receipt-sha-mismatch');
});

test('every evidence job verifies the receipt and requires the artifact even after failure', () => {
  for (const [name, count] of [['validate', 5], ['nightly', 1], ['release', 1]]) {
    const source = readFileSync(new URL('../.github/workflows/' + name + '.yml', import.meta.url), 'utf8');
    const jobs = Object.values(parse(source).jobs).filter(job => job.steps.some(step => step.run?.includes('ci-receipts/')));
    assert.equal(jobs.length, count);
    for (const job of jobs) {
      const upload = job.steps.findIndex(step => step.uses?.startsWith('actions/upload-artifact@'));
      const check = job.steps[upload - 1];
      assert.ok(check.run.includes('tools/ci/verify-receipt.mjs'));
      assert.equal(check.env.EXPECTED_SHA, name === 'release' ? '${{ inputs.checkout_sha || github.sha }}' : '${{ github.sha }}');
      for (const step of job.steps.filter(step => step.run?.includes('ci-receipts/'))) {
        assert.ok(step.id && check.env.CHECK_OUTCOME.includes('steps.' + step.id + '.outcome'));
      }
      for (const step of [check, job.steps[upload]]) {
        assert.equal(step.if, 'always()');
        assert.ok(!step['continue-on-error']);
      }
      assert.equal(job.steps[upload].with['if-no-files-found'], 'error');
      const file = check.run.match(/verify-receipt\.mjs (\w+)/)[1];
      if (file === 'selection') assert.equal(check.env.BASE_REF, job.steps.find(step => step.id === 'checks').env.BASE_REF);
      const paths = job.steps[upload].with.path.trim().split('\n');
      assert.deepEqual(paths, ['${{ runner.temp }}/verified-receipts/' + file + '.json',
        ...(file === 'fast' ? ['${{ runner.temp }}/migration-inventory.log'] : [])]);
    }
  }
});

test('successful native and package receipts require complete passing browser results', t => {
  const { cwd, proof, run } = fixture(t);
  const native = 'node-native-lever';
  const installed = 'release-package';
  writeFileSync(join(cwd, 'config/test-matrix.json'), JSON.stringify({
    suites: [{ id: native, tiers: ['full'] }, { id: installed, tiers: ['release'] }],
  }));
  const rows = (file, count) => Array.from({ length: count }, (_, i) =>
    ({ file, line: i + 1, durationMs: 0, status: 'passed' }));
  const lever = rows('workspace_lever_simulator', 2);
  const packaged = [...lever, ...rows('workspace_greenhouse_simulator', 2), ...rows('required_companion', 2),
    ...rows('required_track_auto_companion', 1), ...rows('workspace_normal_handoff', 5)];
  for (const [id, tests, options] of [
    [native, lever, { suite: native }], [installed, packaged, { suite: 'release', file: 'release' }],
  ]) {
    const receipt = proof(id);
    receipt.timings[0].browserTests = tests;
    run(receipt, { ...options, pass: true });
    for (const invalid of [undefined, [], tests.slice(1), [...tests.slice(1), tests[1]],
      ...[{ status: 'skipped' }, { status: 'failed' }, { file: 'other' }, { durationMs: -1 }, { line: 0 }]
        .map(patch => [{ ...tests[0], ...patch }, ...tests.slice(1)])]) {
      receipt.timings[0].browserTests = invalid;
      assert.equal(run(receipt, options).failure, 'invalid-receipt');
    }
  }
});

test('CI publishes only safe fields for passing and interrupted browser runs', t => {
  const { cwd, proof, run } = fixture(t);
  const suite = 'node-native-lever';
  writeFileSync(join(cwd, 'config/test-matrix.json'), JSON.stringify({ suites: [{ id: suite, tiers: ['full'] }] }));
  const extra = 'PRIVATE FIXTURE';
  const row = { file: 'workspace_lever_simulator', line: 1, status: 'passed', durationMs: 12 };
  const raw = { ...proof(suite), extra, changedPaths: [extra], fallbackReason: extra, baseSha: extra };
  const timing = raw.timings[0];
  timing.extra = extra;
  timing.browserTests = [{ ...row, extra }, { ...row, line: 2 }];
  const clean = run(raw, { suite, pass: true });
  assert.deepEqual(clean.timings[0].browserTests[0], row);
  assert.deepEqual(clean.changedPaths, []);
  assert.match(readFileSync(join(cwd, 'ci-receipts/native.json'), 'utf8'), /PRIVATE FIXTURE/);
  raw.status = timing.status = 'failed';
  timing.failure = 'timeout';
  timing.browserTests = [{ ...row, extra, status: 'failed', failure: 'assertion' }];
  const options = { suite, outcome: 'failure' };
  const failed = run(raw, options);
  assert.equal(failed.timings[0].failure, 'timeout');
  assert.deepEqual(failed.timings[0].browserTests, [{ ...row, status: 'failed', failure: 'assertion' }]);
  for (const patch of [{ file: extra }, { failure: extra }, { durationMs: -1 }, { status: extra }, { line: extra }]) {
    timing.browserTests = [{ ...row, ...patch }];
    assert.equal(run(raw, options).failure, 'invalid-receipt');
  }
  timing.browserTests = [];
  timing.failure = extra;
  assert.equal(run(raw, options).failure, 'invalid-receipt');
  assert.equal(run('{"extra":"PRIVATE FIXTURE"', options).failure, 'invalid-receipt');
});

test('required Node tests reject empty results, unexpected skips and TODOs in fresh and cached checks', async t => {
  const { cwd, proof, run } = fixture(t);
  const id = 'node-native-unit';
  const file = 'example.test.mjs';
  const suite = { id, kind: 'node-test', include: [file], tiers: ['full'] };
  writeFileSync(join(cwd, 'config/test-matrix.json'), JSON.stringify({ suites: [suite] }));
  const environment = cleanEnvironment();
  delete environment.NODE_TEST_CONTEXT;
  for (const [code, pass] of [
    ['', false], ["test.skip('PRIVATE FIXTURE');", false], ["test.todo('PRIVATE FIXTURE');", false],
    ["test('first', () => {}); test('second', t => t.skip('PRIVATE FIXTURE'));", false],
    ["test('first', () => {}); test.todo('PRIVATE FIXTURE');", false],
    ["test('PRIVATE FIXTURE', () => {});", true],
  ]) {
    writeFileSync(join(cwd, file), "import test from 'node:test';\n" + code);
    const [result] = await executeSuites(cwd, [suite], [file], { environment, stdout: () => {}, stderr: () => {} });
    assert.equal(result.status, pass ? 'passed' : 'failed', code);
    const receipt = requiredSuiteReceipt(id, [result], proof().headSha);
    assert.doesNotMatch(JSON.stringify(receipt), /PRIVATE FIXTURE/);
    run(receipt, { suite: id, outcome: pass ? 'success' : 'failure', pass });
    const cached = { schemaVersion: 1, key: 'exact', mode: 'deep', status: 'passed-local',
      completedAt: 10, expiresAt: 20, suites: [suite], results: [{ ...result, status: 'passed' }] };
    assert.equal(reusableReceipt(cached, 'exact', 15), pass);
    const changed = proof(id);
    changed.timings[0].nodeTests = { ...result.nodeTests, extra: 'PRIVATE FIXTURE' };
    run(changed, { suite: id, pass });
  }
  assert.equal(run(proof(id), { suite: id }).failure, 'invalid-receipt');
});

test('Node reporter recognizes only the exact top-level exclusion once', async () => {
  const { file, name, code } = platformExclusions()[0];
  const skip = { file, name, nesting: 0, skip: true };
  const events = [skip, skip, { ...skip, name: 'PRIVATE FIXTURE' }, { ...skip, file: 'other.test.mjs' },
    { ...skip, nesting: 1 }, { ...skip, skip: undefined, todo: true }];
  const reporter = reportCounts(events.map(data => ({ type: 'test:pass', data })));
  assert.deepEqual(JSON.parse((await reporter.next()).value),
    { passed: 0, failed: 0, unexpectedSkips: 4, todo: 1, exclusions: [code] });
});

test('Node exclusions are specific to platform, suite and case', () => {
  const linux = platformExclusions('linux', 'x64').map(row => row.code);
  const mac = platformExclusions('darwin', 'arm64').map(row => row.code);
  assert.equal(linux.length, 5);
  assert.deepEqual(mac, ['linux-bytes']);
  const counts = { passed: 1, failed: 0, unexpectedSkips: 0, todo: 0, exclusions: linux };
  assert.ok(passingNodeCounts('node-native-unit', counts, 'linux', 'x64'));
  assert.ok(!passingNodeCounts('node-native-unit', counts, 'darwin', 'arm64'));
  assert.ok(!passingNodeCounts('node-native-cli', counts, 'linux', 'x64'));
  for (const patch of [{ exclusions: [linux[0], linux[0]] }, { exclusions: ['arbitrary'] },
    { passed: 0 }, { failed: 1 }, { todo: 1 }, { unexpectedSkips: 1 }]) {
    assert.ok(!passingNodeCounts('node-native-unit', { ...counts, ...patch }, 'linux', 'x64'));
  }
});

test('only explicit releases from before browser timings can lack package evidence', t => {
  const { cwd, proof, run } = fixture(t);
  const id = 'release-package';
  writeFileSync(join(cwd, 'config/test-matrix.json'), JSON.stringify({ suites: [{ id, tiers: ['release'] }] }));
  const old = { ...proof(id), headSha: null };
  const options = { file: 'release', suite: 'release', legacy: true };
  run(old, { ...options, pass: true });
  mkdirSync(join(cwd, 'tools/test-runner'), { recursive: true });
  writeFileSync(join(cwd, 'tools/test-runner/browser-timing.mjs'), '');
  assert.equal(run(old, options).failure, 'invalid-receipt');
});
