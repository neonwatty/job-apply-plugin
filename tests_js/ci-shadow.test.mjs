import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateGate } from '../tools/ci/gate.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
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
    ['node-native-browser', 'tests_js/required_companion.test.mjs'],
  ]) {
    const suite = suites.find(row => row.id === id);
    assert.ok(suite?.tiers.includes('full'), id);
    assert.ok(suite.include.includes(path), path);
    assert.ok(read(path));
  }
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /suite: \[node-native-unit, node-native-cli, node-native-browser, node-native-greenhouse, node-native-lever\]/);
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
