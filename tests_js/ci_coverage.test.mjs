import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const workflow = name => parse(read('.github/workflows/' + name + '.yml')).jobs;
const { suites } = JSON.parse(read('config/test-matrix.json'));
const { scripts } = JSON.parse(read('package.json'));
const hosts = { 'ubuntu-latest': 'linux', 'macos-latest': 'darwin' };
const receipt = 'ci-receipts/';
const fast = 'npm run test:fast -- --concurrency 1 --receipt ';
const release = 'npm run test:release -- --receipt ci-receipts/release.json';
const browser = 'node tools/ci/run-native-browser.mjs ';
const single = 'node tools/ci/run-suite.mjs ';

function tier(platform, name) {
  return suites.filter(row => row.tiers.includes(name) && (!row.platforms || row.platforms.includes(platform)))
    .map(row => row.id).sort();
}

// Compare arrays so duplicated suite assignments cannot disappear into a set.
function matrix(job, keys) {
  assert.equal(job['runs-on'], '${{ matrix.os }}');
  assert.equal(job.strategy['fail-fast'], false);
  const axes = job.strategy.matrix;
  assert.deepEqual(Object.keys(axes).sort(), keys);
  assert.deepEqual([...axes.os].sort(), Object.keys(hosts).sort());
  return axes;
}

function required(job, runner) {
  assert.equal(job.if, undefined);
  assert.ok(!job['continue-on-error']);
  if (runner) {
    assert.equal(job['runs-on'], runner);
    assert.equal(job.strategy, undefined);
  }
}

function checkInvocations(jobs, expected) {
  const actual = Object.entries(jobs).flatMap(([name, job]) => job.steps
    .filter(step => /npm run test:|node tools\/(ci\/run-(suite|native-browser)|test-runner)\.mjs/.test(step.run))
    .map(step => {
      assert.ok(!step['continue-on-error']);
      return [name, step.if, step.run];
    }));
  const compare = (a, b) => a.join(' ').localeCompare(b.join(' '));
  assert.deepEqual(actual.sort(compare), expected.sort(compare));
}

function checkFull(jobs, nightly = false) {
  const name = nightly ? 'deterministic-full' : 'native-shards';
  const job = jobs[name];
  required(job);
  const { suite, include } = matrix(job, ['include', 'os', 'suite']);
  for (const row of include) {
    assert.deepEqual(Object.keys(row).sort(), ['os', 'suite']);
    assert.ok(Object.hasOwn(hosts, row.os) && !suite.includes(row.suite));
  }
  for (const [os, platform] of Object.entries(hosts)) {
    const assigned = [...suite, ...include.filter(row => row.os === os).map(row => row.suite)];
    if (!nightly && platform === 'linux') assigned.push('fast'); // policy job
    const ids = assigned.flatMap(id => id === 'fast' ? tier(platform, 'fast') : [id]);
    assert.deepEqual(ids.sort(), tier(platform, 'full'), name + ' on ' + platform);
  }
  const path = receipt + (nightly ? 'full.json' : 'native.json');
  const calls = [
    [name, "matrix.suite == 'fast'", fast + path],
    [name, "matrix.suite == 'node-native-companion'", browser + path],
    [name, "matrix.suite != 'fast' && matrix.suite != 'node-native-companion'", single + '"${{ matrix.suite }}" ' + path],
  ];
  if (!nightly) {
    required(jobs.policy, 'ubuntu-latest');
    required(jobs['windows-native'], 'windows-2025');
    const windows = suites.filter(row => row.platforms?.includes('win32') && row.tiers.includes('full'));
    assert.deepEqual(windows.map(row => row.id), ['windows-native-lock']);
    calls.unshift(['policy', undefined, fast + receipt + 'fast.json']);
    calls.push(['package-contract', undefined, release],
      ['windows-native', undefined, single + 'windows-native-lock ci-receipts/native.json']);
  }
  checkInvocations(jobs, calls);
}

function checkRelease(job) {
  required(job);
  matrix(job, ['os']);
  for (const platform of Object.values(hosts)) {
    assert.deepEqual(tier(platform, 'release'), ['docs-links', 'production-dependencies', 'release-package']);
  }
}

test('PR, push, nightly and installed package jobs cover the required suites exactly once', () => {
  const foundation = suites.find(row => row.id === 'node-foundation-fast');
  assert.ok(foundation.tiers.includes('fast') && foundation.include.includes('tests_js/ci_coverage.test.mjs'));
  assert.equal(scripts['test:fast'], 'node tools/test-runner.mjs fast');
  assert.equal(scripts['test:release'], 'node tools/test-runner.mjs release');
  const validate = workflow('validate');
  checkFull(validate);
  checkFull(workflow('nightly'), true);
  checkRelease(validate['package-contract']);
  const installed = workflow('release');
  checkRelease(installed['installed-package']);
  checkInvocations(installed, [['installed-package', undefined, release]]);
});

test('package jobs leave time for verification, upload and cleanup after the longest setup', () => {
  const harness = suites.find(row => row.id === 'release-package');
  assert.equal(harness.timeoutMs, 23 * 60_000);
  for (const [name, job] of [
    ['validate', workflow('validate')['package-contract']],
    ['release', workflow('release')['installed-package']],
  ]) {
    const index = job.steps.findIndex(step => step.run === release);
    assert.ok(index > 0);
    const setup = job.steps.slice(0, index);
    const checks = job.steps[index];
    const finish = job.steps.slice(index + 1);
    const minutes = step => step['timeout-minutes'];
    const total = steps => steps.reduce((sum, step) => sum + minutes(step), 0);
    for (const step of job.steps) {
      assert.ok(Number.isInteger(minutes(step)) && minutes(step) > 0, step.name ?? step.uses ?? step.run);
      assert.ok(!step['continue-on-error']);
    }
    assert.equal(minutes(job), 50);
    assert.equal(minutes(checks), 25);
    assert.ok(minutes(checks) * 60_000 >= harness.timeoutMs + 120_000);
    assert.ok(total(setup) <= 22);
    if (name === 'release') {
      assert.equal(finish.length, 3);
      assert.equal(finish[0].if, "always() && inputs.checkout_sha != ''");
      assert.equal(finish[0].with['sparse-checkout'], 'tools/ci');
    } else assert.equal(finish.length, 2);
    assert.match(finish.at(-2).run, /verify-receipt\.mjs release release/);
    assert.match(finish.at(-1).uses, /^actions\/upload-artifact@/);
    for (const step of finish.slice(-2)) assert.equal(step.if, 'always()');
    // Budget for the optional verifier checkout too, then leave at least
    // one more minute for runner overhead and post-action cleanup.
    const remaining = minutes(job) - total(setup) - minutes(checks);
    assert.ok(remaining >= 3 && remaining >= total(finish) + 1);
  }
});

test('matrix coverage rejects missing, extra, reassigned and silently disabled checks', () => {
  for (const mutate of [
    job => job.strategy.matrix.include.pop(),
    job => job.strategy.matrix.suite.push('node-native-unit'),
    job => { job.strategy.matrix.include[0].os = 'ubuntu-latest'; },
    job => { job.strategy.matrix.exclude = [{ suite: 'node-native-cli' }]; },
    job => { job.steps.find(step => step.run?.startsWith(browser)).if = 'false'; },
    job => job.steps.push(job.steps.find(step => step.run?.startsWith(single))),
  ]) {
    const jobs = workflow('validate');
    mutate(jobs['native-shards']);
    assert.throws(() => checkFull(jobs), assert.AssertionError);
  }
  const installed = workflow('release')['installed-package'];
  installed.strategy.matrix.os.pop();
  assert.throws(() => checkRelease(installed), assert.AssertionError);
});

test('Companion and handoff jobs independently require their own browser files and results', async () => {
  const { completeBrowserEvidence } = await import('../tools/ci/browser-evidence.mjs');
  const groups = {
    'node-native-companion': { required_companion: 2, required_track_auto_companion: 1 },
    'node-native-handoff': {
      workspace_normal_handoff: 5, workspace_native_job_tracks: 6, recorder_capture_browser: 4,
      recorder_capture_safety: 2, renderer_linkedin_screening: 1,
    },
  };
  const combined = [];
  for (const [id, files] of Object.entries(groups)) {
    const suite = suites.find(row => row.id === id);
    assert.deepEqual(suite.include, Object.keys(files).map(file => 'tests_js/' + file + '.test.mjs'));
    assert.deepEqual(suite.tiers, ['full']);
    const rows = Object.entries(files).flatMap(([file, count]) =>
      Array.from({ length: count }, (_, i) => ({ file, status: 'passed', line: i + 1, durationMs: 1 })));
    combined.push(...rows);
    assert.equal(completeBrowserEvidence(id, rows), true);
    assert.equal(completeBrowserEvidence('node-native-browser', rows), false);
    assert.equal(completeBrowserEvidence(id, rows.slice(1)), false);
    assert.equal(completeBrowserEvidence(id, [...rows, rows[0]]), false);
    for (const other of Object.keys(groups).filter(name => name !== id)) {
      assert.equal(completeBrowserEvidence(other, rows), false);
    }
  }
  assert.equal(completeBrowserEvidence('node-native-browser', combined), true);
  assert.ok(!suites.some(row => row.id === 'node-native-browser'));
  for (const nightly of [false, true]) {
    for (const id of Object.keys(groups)) {
      for (const copies of [0, 2]) {
        const jobs = workflow(nightly ? 'nightly' : 'validate');
        const matrix = jobs[nightly ? 'deterministic-full' : 'native-shards'].strategy.matrix;
        matrix.suite = matrix.suite.filter(name => name !== id).concat(Array(copies).fill(id));
        assert.throws(() => checkFull(jobs, nightly), assert.AssertionError);
      }
    }
  }
});
