import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { cleanEnvironment } from '../tools/local-checks/git.mjs';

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
    rmSync(path, { force: true });
    if (receipt !== undefined) writeFileSync(path, typeof receipt === 'string' ? receipt : JSON.stringify(receipt));
    const result = spawnSync(process.execPath, [verifier, file, suite], {
      cwd, encoding: 'utf8', env: { ...env, EXPECTED_SHA: expected, CHECK_OUTCOME: outcome,
        HISTORICAL_CHECKOUT: String(legacy) },
    });
    assert.equal(result.status, pass ? 0 : 1, result.stderr);
    const text = readFileSync(path, 'utf8');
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
  run({ ...proof(), status: 'shadow-selection', timings: [] }, { file: 'selection', pass: true });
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
