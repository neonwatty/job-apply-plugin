import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { evaluateGate } from '../tools/ci/gate.mjs';
import { requiredSuiteReceipt } from '../tools/ci/run-suite.mjs';
import { buildReceipt, timingSummary, writeReceipt } from '../tools/test-runner/receipt.mjs';
import { executeSuites } from '../tools/test-runner/execute.mjs';
import { qualitySuites } from '../tools/local-checks/quality.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const validation = parse(read('.github/workflows/validate.yml'));

test('validation and nightly install Chromium only for suites that launch it', () => {
  const nightly = parse(read('.github/workflows/nightly.yml'));
  // workspace_helpers_browser_ts launches a real browser in the unit suite.
  const browser = ['node-native-unit', 'node-native-companion', 'node-native-handoff', 'node-native-greenhouse', 'node-native-lever'];
  const without = ['fast', 'node-native-cli', 'macos-native-typescript-adapter', 'macos-native-source'];
  for (const job of [validation.jobs['native-shards'], nightly.jobs['deterministic-full']]) {
    const { suite, include } = job.strategy.matrix;
    const expected = [...browser, ...without];
    assert.deepEqual([...suite, ...include.map(row => row.suite)].sort(), expected.sort());
    assert.equal(job.env.NEEDS_CHROMIUM,
      "${{ contains(fromJSON('" + JSON.stringify(browser) + "'), matrix.suite) }}");
    const installs = job.steps.filter(step => step.run?.match(/playwright install|ensure-chromium/));
    assert.deepEqual(installs.map(step => step.if), [
      "env.NEEDS_CHROMIUM == 'true'",
      "runner.os == 'Linux' && env.NEEDS_CHROMIUM == 'true'",
    ]);
  }
  const release = parse(read('.github/workflows/release.yml'));
  for (const job of [validation.jobs['package-contract'], release.jobs['installed-package']]) {
    const setup = job.steps.filter(step => step.run?.match(/playwright install|ensure-chromium/));
    assert.equal(setup.length, 2);
    assert.equal(setup[0].run, 'npx playwright install chromium');
    assert.equal(setup[0].if, undefined);
    assert.equal(setup[1].if, "runner.os == 'Linux'");
    assert.match(setup[1].run, /node tools\/ci\/ensure-chromium\.mjs/);
    assert.deepEqual(setup.map(step => step['timeout-minutes']), [2, 9]);
  }
});

test('native browser jobs budget for slow Linux setup, bounded tests and finalization', () => {
  const nightly = parse(read('.github/workflows/nightly.yml'));
  const native = validation.jobs['native-shards'];
  for (const job of [native, nightly.jobs['deterministic-full']]) {
    const minutes = step => step['timeout-minutes'];
    const total = steps => steps.reduce((sum, step) => sum + minutes(step), 0);
    assert.equal(minutes(job), 38);
    for (const step of job.steps) {
      assert.ok(Number.isInteger(minutes(step)) && minutes(step) > 0);
      assert.ok(!step['continue-on-error']);
    }
    const setup = job.steps.slice(0, 5);
    const [chromium, dependencies] = setup.slice(-2);
    const runs = job.steps.slice(5, -2);
    const finish = job.steps.slice(-2);
    assert.deepEqual(runs.map(step => step.id), ['fast', 'browser', 'native']);
    const suite = runs[1];
    assert.equal(dependencies.run, 'node tools/ci/ensure-chromium.mjs');
    assert.match(dependencies.if, /runner\.os == 'Linux'/);
    assert.equal(chromium.run, 'npx playwright install chromium');
    assert.equal(suite.if, "matrix.suite == 'node-native-companion'");
    // Run 50815747982 spent 463s installing system dependencies and 710s in the browser step.
    assert.ok(minutes(dependencies) * 60 > 463 && minutes(chromium) >= 2);
    assert.ok(total(setup) <= 18);
    assert.match(finish[0].run, /verify-receipt\.mjs/);
    assert.match(finish[1].uses, /^actions\/upload-artifact@/);
    for (const step of finish) assert.equal(step.if, 'always()');
    for (const run of runs) {
      assert.equal(minutes(run), 17);
      const reserve = minutes(job) - total(setup) - minutes(run);
      assert.ok(reserve >= total(finish) + 1);
    }
  }
});

test('Chromium setup installs once only for missing dependencies and requires a successful probe', t => {
  const cwd = fs.mkdtempSync(join(tmpdir(), 'ci-chromium-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.writeFileSync(join(cwd, 'ensure-chromium.mjs'), read('tools/ci/ensure-chromium.mjs'));
  const mock = join(cwd, 'node_modules/playwright');
  fs.mkdirSync(mock, { recursive: true });
  fs.writeFileSync(join(mock, 'package.json'), JSON.stringify({ type: 'module', main: 'index.js' }));
  fs.writeFileSync(join(mock, 'index.js'), `
    const outcomes = JSON.parse(process.env.OUTCOMES);
    export const chromium = {
      async launch() {
        console.log('launch');
        const result = outcomes.shift();
        if (!['ok', 'blank'].includes(result)) throw new Error(result);
        return {
          newPage: async () => ({ evaluate: async () => result === 'ok' }),
          close: async () => console.log('close'),
        };
      },
    };
  `);
  fs.writeFileSync(join(cwd, 'npx'), '#!/bin/sh\necho "$@"\nexit "$INSTALL_STATUS"\n', { mode: 0o755 });
  const install = '--no-install playwright install-deps chromium';
  const missing = 'Host system is missing dependencies to run browsers.';
  function check(outcomes, expected, status, installStatus = 0) {
    const result = spawnSync(process.execPath, ['ensure-chromium.mjs'], {
      cwd, encoding: 'utf8',
      env: { PATH: cwd, OUTCOMES: JSON.stringify(outcomes), INSTALL_STATUS: String(installStatus) },
    });
    assert.equal(result.status, status, result.stderr);
    assert.deepEqual(result.stdout.split('\n').filter(line => line && !line.startsWith('Chromium ')), expected);
  }
  check(['ok'], ['launch', 'close'], 0);
  check([missing, 'ok'], ['launch', install, 'launch', 'close'], 0);
  check(['blank', 'ok'], ['launch', 'close', install, 'launch', 'close'], 0);
  check(['error while loading shared libraries: libX.so', missing], ['launch', install, 'launch'], 1);
  check([missing, 'ok'], ['launch', install], 1, 7);
  check(['browser launch timeout', 'ok'], ['launch'], 1);
});

test('browser jobs always upload only the expected JSON receipt', () => {
  const release = parse(read('.github/workflows/release.yml'));
  const nightly = parse(read('.github/workflows/nightly.yml'));
  for (const [job, file] of [
    [validation.jobs['native-shards'], 'native'], [validation.jobs['package-contract'], 'release'],
    [release.jobs['installed-package'], 'release'], [nightly.jobs['deterministic-full'], 'full'],
  ]) {
    const uploads = job.steps.filter(step => step.uses?.startsWith('actions/upload-artifact@'));
    assert.equal(uploads.length, 1);
    const [upload] = uploads;
    assert.equal(upload.if, 'always()');
    assert.ok(!upload['continue-on-error']);
    assert.equal(upload.with.path, '${{ runner.temp }}/verified-receipts/' + file + '.json');
    assert.equal(upload.with['if-no-files-found'], 'error');
  }
});

test('failing native and packaged browser tests retain safe timings and fail the suite', async t => {
  const root = fs.mkdtempSync(join(tmpdir(), 'private-browser-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = 'required_companion.test.mjs';
  fs.writeFileSync(join(root, 'companion_job_tracks_browser_support.mjs'), `
    import assert from 'node:assert/strict';
    export const check = () => assert.ok(null, 'GET /api/state failed before a response');
  `);
  fs.writeFileSync(join(root, file), `
    import test from 'node:test';
    import { check } from './companion_job_tracks_browser_support.mjs';
    test('private name', () => console.log('private output'));
    test('private error', () => { throw new Error('private body'); });
    test('private state', check);
    test('private timeout', { timeout: 10 }, () => new Promise(resolve => setTimeout(resolve, 120)));
  `);
  const reporter = new URL('../tools/test-runner/browser-timing.mjs', import.meta.url).href;
  const installed = `
    import { spawnSync } from 'node:child_process';
    import { browserReporterArgs } from ${JSON.stringify(reporter)};
    const file = '${file}';
    const args = browserReporterArgs(process.env.JOB_BROWSER_TIMING_DIR, file);
    process.exitCode = spawnSync(process.execPath, ['--test', ...args, file]).status ?? 1;
  `;
  const suites = [
    { id: 'node-native-companion', kind: 'node-test', include: [file] },
    { id: 'release-package', kind: 'command', command: [process.execPath, '--input-type=module', '-e', installed] },
  ];
  const environment = { ...process.env };
  delete environment.NODE_TEST_CONTEXT;
  const results = await executeSuites(root, suites, [file], {
    environment, concurrency: 1, stdout: () => {},
  });
  for (const result of results) {
    assert.equal(result.exitCode, 1);
    assert.equal(result.status, 'failed');
    assert.deepEqual(result.browserTests.map(row => row.failure ?? row.status),
      ['passed', 'test-error', 'job-tracks-state-no-response', 'timeout']);
    for (const row of result.browserTests) {
      assert.equal(row.file, 'required_companion');
      assert.ok(row.line > 0 && Number.isSafeInteger(row.durationMs));
      row.message = 'private exception';
    }
    result.browserTests.push({ file: 'private', line: 7, durationMs: 1, status: 'passed' });
  }
  const receipt = buildReceipt({ suiteIds: suites.map(suite => suite.id) }, results);
  assert.equal(receipt.status, 'failed');
  await writeReceipt(root, 'report.json', receipt);
  const saved = fs.readFileSync(join(root, 'report.json'), 'utf8');
  const summary = timingSummary(receipt);
  assert.ok(summary.includes('failed (job-tracks-state-no-response)'));
  assert.equal(timingSummary({ timings: [] }), '');
  assert.doesNotMatch(saved + summary, /private|api\/state|stack|Error:|\.mjs/);
  assert.deepEqual(JSON.parse(saved).timings.map(row => row.browserTests.length), [4, 4]);
});

test('suite-level browser failures remain visible even without a completed test', () => {
  for (const [fields, expected] of [
    [{ setupFailed: true }, 'browser-setup'], [{ signal: 'timeout' }, 'timeout'],
    [{ signal: 'output-limit' }, 'output-limit'], [{ signal: 'private' }, 'process'],
  ]) {
    const id = 'node-native-companion';
    const receipt = requiredSuiteReceipt(id, [{ id, status: 'failed', durationMs: 50, ...fields }]);
    assert.deepEqual(receipt.timings, [{ id, durationMs: 50, status: 'failed', failure: expected }]);
  }
});

test('both package jobs install and verify exact CLI versions before release tests', () => {
  const release = parse(read('.github/workflows/release.yml'));
  const installers = [validation.jobs['package-contract'], release.jobs['installed-package']].map(job => {
    assert.deepEqual(job.strategy.matrix.os, ['ubuntu-latest', 'macos-latest']);
    const index = job.steps.findIndex(step => step.run?.startsWith('npm run test:release '));
    return job.steps[index - 1];
  });
  assert.deepEqual(installers[0], installers[1]);
  const step = installers[0];
  assert.equal(step.shell, 'bash');
  assert.equal(step.if, undefined);
  assert.ok(!step['continue-on-error']);
  for (const key of ['CODEX_PIN', 'CLAUDE_PIN']) assert.match(step.env[key], /^\d+\.\d+\.\d+$/);
  // Keep the install self-contained even for a checkout_sha older than these pins.
  assert.deepEqual(step.run.trim().split('\n'), [
    'npm install --global "@openai/codex@$CODEX_PIN" "@anthropic-ai/claude-code@$CLAUDE_PIN"',
    'codex_version=$(codex --version)',
    'claude_version=$(claude --version)',
    'echo "$codex_version"',
    'echo "$claude_version"',
    'test "$codex_version" = "codex-cli $CODEX_PIN"',
    'test "$claude_version" = "$CLAUDE_PIN (Claude Code)"',
  ]);
});

test('a required hosted suite needs exactly one matching pass', () => {
  const pass = { id: 'required', status: 'passed', durationMs: 1 };
  const skipped = { ...pass, status: 'skipped' };
  for (const results of [
    [], [pass, pass], [{ ...pass, id: 'other' }], [skipped],
    [{ ...pass, status: 'failed' }], [{ ...pass, status: 'unknown' }],
  ]) {
    const receipt = requiredSuiteReceipt(pass.id, results);
    assert.equal(receipt.status, 'failed');
    assert.deepEqual(receipt.timings, results);
  }
  assert.equal(requiredSuiteReceipt(pass.id, [pass]).status, 'passed');
  // Local multi-platform tiers intentionally include inapplicable suites.
  assert.equal(buildReceipt({ suiteIds: [pass.id] }, [skipped]).status, 'passed');
});

test('a misassigned CI job fails the CLI and retains its skipped timing', t => {
  const id = process.platform === 'win32' ? 'macos-native-source' : 'windows-native-lock';
  const dir = fs.mkdtempSync(join(tmpdir(), 'ci-misassigned-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'receipt.json');
  const result = spawnSync(process.execPath, ['tools/ci/run-suite.mjs', id, path], { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stderr.includes(id + ': skipped'), result.stderr);
  const receipt = JSON.parse(fs.readFileSync(path, 'utf8'));
  assert.equal(receipt.status, 'failed');
  assert.deepEqual(receipt.selectedSuites, [id]);
  assert.deepEqual(receipt.timings, [{ id, status: 'skipped', durationMs: 0 }]);
});

test('nightly runs each applicable full suite exactly once per platform', () => {
  const { suites } = JSON.parse(read('config/test-matrix.json'));
  const job = parse(read('.github/workflows/nightly.yml')).jobs['deterministic-full'];
  assert.equal(job.if, undefined);
  assert.equal(job['runs-on'], '${{ matrix.os }}');
  assert.ok(!job['continue-on-error']);
  assert.equal(job.strategy['fail-fast'], false);
  const { matrix } = job.strategy;
  const platforms = { 'ubuntu-latest': 'linux', 'macos-latest': 'darwin' };
  assert.deepEqual(matrix.os, Object.keys(platforms));
  assert.equal(matrix.exclude, undefined);
  for (const { os, suite } of matrix.include) {
    assert.ok(platforms[os] && !matrix.suite.includes(suite));
  }
  for (const [os, platform] of Object.entries(platforms)) {
    const applicable = suites.filter(row => !row.platforms || row.platforms.includes(platform));
    const ids = tier => applicable.filter(row => row.tiers.includes(tier)).map(row => row.id);
    const jobs = [...matrix.suite, ...matrix.include.filter(row => row.os === os).map(row => row.suite)];
    const assigned = jobs.flatMap(id => id === 'fast' ? ids('fast') : [id]);
    assert.deepEqual(assigned.sort(), ids('full').sort(), platform);
  }
  const runs = job.steps.filter(step => step.run?.includes('ci-receipts/full.json'));
  assert.deepEqual(runs, [
    { id: 'fast', if: "matrix.suite == 'fast'", 'timeout-minutes': 17,
      run: 'npm run test:fast -- --concurrency 1 --receipt ci-receipts/full.json' },
    { id: 'browser', if: "matrix.suite == 'node-native-companion'", 'timeout-minutes': 17,
      run: 'node tools/ci/run-native-browser.mjs ci-receipts/full.json' },
    {
      'timeout-minutes': 17,
      id: 'native', if: "matrix.suite != 'fast' && matrix.suite != 'node-native-companion'",
      run: 'node tools/ci/run-suite.mjs "${{ matrix.suite }}" ci-receipts/full.json',
    },
  ]);
  const upload = job.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.equal(upload.if, 'always()');
  assert.equal(upload.with.name, 'nightly-${{ matrix.os }}-${{ matrix.suite }}');
  assert.equal(upload.with.path, '${{ runner.temp }}/verified-receipts/full.json');
  assert.equal(upload.with['if-no-files-found'], 'error');
});

test('PR and push policy check history and run the same quality commands as pre-push', () => {
  for (const event of ['push', 'pull_request']) {
    assert.deepEqual(validation.on[event], { branches: ['main', 'staging'] });
  }
  const policy = validation.jobs.policy;
  assert.equal(policy.if, undefined);
  assert.ok(!policy['continue-on-error']);
  const checkout = policy.steps[0];
  assert.match(checkout.uses, /^actions\/checkout@/);
  assert.deepEqual(checkout.with, { 'fetch-depth': 0 });
  assert.equal(checkout.if, undefined);
  const commands = ['npm run lint', 'npm run lint:workflows', 'npm run knip', 'npm run knip:production'];
  assert.deepEqual(qualitySuites('push').map(suite => suite.command.join(' ')), commands);
  assert.deepEqual(qualitySuites('deep').map(suite => suite.command.join(' ')), commands);
  const runs = policy.steps.filter(step => step.run);
  const required = ['node tools/local-checks/private-path.mjs', 'npm ci', ...commands];
  assert.deepEqual(runs.slice(0, required.length), required.map(run => ({ run })));
  assert.ok(runs.some(step => step.run === 'npm run test:fast -- --concurrency 1 --receipt ci-receipts/fast.json'
    && step.if === undefined && !step['continue-on-error']));
});

test('the hosted gate requires all validation jobs, including policy, through the CLI', () => {
  const gate = validation.jobs['pr-gate'];
  assert.equal(gate.name, 'PR gate');
  assert.equal(gate.if, 'always()');
  assert.ok(!gate['continue-on-error']);
  const jobs = ['classify', 'policy', 'native-shards', 'package-contract', 'windows-native'];
  assert.deepEqual(gate.needs, jobs);
  const step = gate.steps.find(step => step.run === 'node tools/ci/gate.mjs');
  assert.ok(step && step.if === undefined && !step['continue-on-error']);
  assert.deepEqual(JSON.parse(step.env.CI_SELECTED_JOBS), jobs);
  assert.equal(step.env.CI_RESULTS_JSON, '${{ toJSON(needs) }}');
  for (const status of ['success', 'missing', 'skipped', 'cancelled', 'failure']) {
    const needs = Object.fromEntries(jobs.map(job => [job, { result: 'success' }]));
    if (status === 'missing') delete needs.policy;
    else needs.policy.result = status;
    const result = spawnSync(process.execPath, ['tools/ci/gate.mjs'], {
      encoding: 'utf8', env: { ...process.env, ...step.env, CI_RESULTS_JSON: JSON.stringify(needs) },
    });
    assert.equal(result.status, status === 'success' ? 0 : 1, result.stderr);
    if (status !== 'success') assert.ok(result.stderr.includes('selected job policy: ' + status));
  }
});

test('required workflows use the native matrix without Python jobs or bootstrap', () => {
  for (const path of ['.github/workflows/validate.yml', '.github/workflows/release.yml']) {
    const source = read(path);
    assert.doesNotMatch(source, /setup-python|python3?\s|python-shards|windows-store-workspace/);
    assert.match(source, /node-version: ['"]22['"]/);
  }
  const matrix = JSON.parse(read('config/test-matrix.json'));
  assert.equal(matrix.runtime, 'typescript');
  assert.equal(matrix.suites.some(suite => suite.kind === 'python-unittest'), false);
  assert.ok(matrix.referenceTests.some(entry => entry.path.includes('atomic_write_json_ts')));
  assert.match(read('.github/workflows/python-migration-once.yml'), /workflow_dispatch:/);
  assert.doesNotMatch(read('.github/workflows/python-migration-once.yml'), /pull_request:|push:|schedule:/);
});
test('aggregate gate rejects failures, cancellation, skips and missing required jobs', () => {
  for (const result of ['failure','cancelled','skipped','']) {
    assert.equal(evaluateGate({ policy: { result } }, ['policy']).ok, false);
  }
  assert.equal(evaluateGate({}, ['policy']).ok, false);
  assert.equal(evaluateGate({ policy: { result: 'success' } }, ['policy']).ok, true);
});

test('only a published stable release can promote after installed-package validation', () => {
  const workflow = read('.github/workflows/promote-release.yml');
  assert.deepEqual(parse(workflow).jobs.promote.concurrency, { group: 'job-apply-stable-promotion', queue: 'max' });
  assert.match(workflow, /^on:\n {2}release:\n {4}types: \[published\]\n\npermissions:/m);
  assert.match(workflow, /candidate:\n {4}if: github\.event\.release\.prerelease == false && github\.event\.release\.draft == false/);
  assert.match(workflow, /validate:\n {4}needs: candidate\n {4}uses: \.\/\.github\/workflows\/release\.yml/);
  assert.match(workflow, /promote:\n {4}needs: \[candidate, validate\]\n {4}runs-on:/);
  assert.equal([...workflow.matchAll(/^\s+contents: write$/gm)].length, 1);
});

test('public Codex and Claude Code catalogs resolve the stable Git ref', () => {
  const codex = JSON.parse(read('.agents/plugins/marketplace.json'));
  const claude = JSON.parse(read('.claude-plugin/marketplace.json'));
  assert.equal(codex.name, 'neonwatty-plugins');
  assert.equal(claude.name, codex.name);
  assert.deepEqual(codex.plugins.find(plugin => plugin.name === 'job-apply').source, {
    source: 'url', url: 'https://github.com/neonwatty/job-apply-plugin.git', ref: 'stable',
  });
  assert.deepEqual(claude.plugins.find(plugin => plugin.name === 'job-apply').source, {
    source: 'github', repo: 'neonwatty/job-apply-plugin', ref: 'stable',
  });
});

test('required validation runs native resume onboarding through the CLI and Companion', () => {
  const { suites } = JSON.parse(read('config/test-matrix.json'));
  for (const [id, path] of [
    ['node-native-cli', 'tests_js/native_installed_entrypoints.test.mjs'],
    ['node-native-unit', 'tests_js/workspace_native_extractions.test.mjs'],
    ['node-native-companion', 'tests_js/required_companion.test.mjs'],
  ]) {
    const suite = suites.find(row => row.id === id);
    assert.ok(suite?.tiers.includes('full'), id);
    assert.ok(suite.include.includes(path), path);
    assert.ok(read(path));
  }
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /suite: \[node-native-unit, node-native-cli, node-native-companion, node-native-handoff, node-native-greenhouse, node-native-lever\]/);
  assert.doesNotMatch(workflow, /qa:resume-extraction-onboarding/);
});

test('hosted and packaged validation both run the ordinary ATS simulators', () => {
  const { suites } = JSON.parse(read('config/test-matrix.json'));
  const packaged = read('scripts/smoke-plugin.mjs');
  for (const provider of ['greenhouse', 'lever']) {
    const suite = suites.find(row => row.id === 'node-native-' + provider);
    assert.ok(suite?.tiers.includes('full'));
    assert.deepEqual(suite.platforms, ['darwin', 'linux']);
    const path = `tests_js/workspace_${provider}_simulator.test.mjs`;
    assert.deepEqual(suite.include, [path]);
    assert.ok(packaged.includes(`'${path}'`));
  }
});

test('required browser tests reject skips, TODOs and missing results even without a receipt path', async t => {
  const root = fs.mkdtempSync(join(tmpdir(), 'browser-proof-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = 'workspace_lever_simulator.test.mjs';
  const suite = { id: 'node-native-lever', kind: 'node-test', include: [file] };
  const environment = { ...process.env };
  delete environment.NODE_TEST_CONTEXT;
  for (const [ending, expected] of [
    ["test('second', () => {});", 'passed'],
    ["test.skip('second', () => {});", 'failed'],
    ["test.todo('second');", 'failed'],
    ['', 'failed'],
  ]) {
    fs.writeFileSync(join(root, file), "import test from 'node:test';\ntest('first', () => {});\n" + ending);
    const [result] = await executeSuites(root, [suite], [file], { environment, stdout: () => {} });
    assert.equal(result.status, expected, ending);
    if (expected === 'failed') assert.equal(result.timingError, true);
  }
});
