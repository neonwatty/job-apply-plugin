import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cleanEnvironment, indexSnapshot } from '../tools/local-checks/git.mjs';
import { reusableReceipt } from '../tools/local-checks/run.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const localPath = '.agents/skills/autonomous-work/placeholder.txt';
const good = "import { value } from './with space.mjs';\nconsole.log(value);\n";
const broken = good + 'debugger;\n';
const workflow = '.github/workflows/fixture.yaml';
const validWorkflow = `on: push
jobs:
  check:
    runs-on: ubuntu-latest
    concurrency:
      group: fixture
      queue: max
    steps:
      - run: echo ok
`;
const invalidWorkflow = validWorkflow.replace('echo ok', 'echo ${{ unknown_context.ref }}');

async function fixture(t, { install = true, standalone = false } = {}) {
  const temp = await mkdtemp(join(tmpdir(), 'native hook test '));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = join(temp, 'checkout'), remote = join(temp, 'remote.git'), sibling = join(temp, 'sibling');
  await mkdir(root);
  const env = {
    ...cleanEnvironment(),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(temp, 'empty-config'),
    // Reuse compiled tooling across child processes in this fixture only.
    // Keep it outside the checkout and remove it with the disposable remote.
    NODE_COMPILE_CACHE: join(temp, 'node-compile-cache'),
  };
  // Never inherit a runner's test context into a nested Git or npm process.
  delete env.NODE_TEST_CONTEXT;
  // Exercise the hook's own preload even when the parent suite already has one.
  if (standalone) delete env.NODE_OPTIONS;
  function run(program, args, failure, cwd = root) {
    const result = spawnSync(program, args, { cwd, env, encoding: 'utf8', timeout: 60000 });
    const output = result.stdout + result.stderr;
    assert.ifError(result.error);
    if (failure) {
      assert.notEqual(result.status, 0, output);
      assert.match(output, failure);
    } else assert.equal(result.status, 0, output);
    return output.trim();
  }
  const git = (...args) => run('git', args);
  const put = async (file, text) => {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), text);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('init', '-q', '--bare', '-b', 'main', remote);
  git('remote', 'add', 'origin', remote);
  for (const path of ['.githooks', '.gitignore', 'eslint.config.mjs', 'tools/lint.mjs', 'tools/local-checks', 'tools/test-runner',
    'tools/ci', 'docs/migration/evidence/p03/retry2/reference-consumers.json']) {
    await cp(join(source, path), join(root, path), { recursive: true });
  }
  await symlink(await realpath(join(source, 'node_modules')), join(root, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');
  const pkg = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
  const scripts = Object.fromEntries(['lint', 'lint:workflows', 'knip', 'knip:production', 'verify:deep', 'hooks:install', 'hooks:doctor']
    .map(key => [key, pkg.scripts[key]]));
  const devDependencies = Object.fromEntries(['eslint', '@eslint/js', 'eslint-plugin-react-hooks', 'globals',
    'typescript', 'typescript-eslint', 'knip', '@kjanat/actionlint'].map(key => [key, pkg.devDependencies[key]]));
  await put(workflow, validWorkflow);
  await put('package.json', JSON.stringify({ name: 'hook-fixture', private: true, type: 'module', scripts, devDependencies }));
  const { packages } = JSON.parse(await readFile(join(source, 'package-lock.json'), 'utf8'));
  const locked = Object.keys(devDependencies).map(name => 'node_modules/' + name);
  await put('package-lock.json', JSON.stringify({ packages: {
    '': { devDependencies }, ...Object.fromEntries(locked.map(path => [path, packages[path]])),
  } }));
  await put('tsconfig.json', '{"compilerOptions":{}}');
  await put('knip.json', JSON.stringify({ entry: ['main.mjs!', 'tests/*.test.mjs'], project: ['*.mjs!', 'tests/*.mjs'] }));
  const indexChange = "if (require('node:fs').existsSync('switch-index')) " +
    "require('node:child_process').execFileSync('git', ['-C', " + JSON.stringify(root) + ", 'add', 'late.txt']);";
  const suite = (id, tiers) => ({ id, tiers, kind: 'command', command: ['node', '-e',
    indexChange + "if (require('node:fs').existsSync('fail-" + id + "')) throw Error('fixture " + id + " failure')"] });
  await put('config/test-matrix.json', JSON.stringify({
    schemaVersion: 1, runtime: 'typescript', globalPaths: ['broad.txt'],
    ownership: [{ paths: ['**'], suites: ['fast'] }],
    suites: [suite('fast', ['fast', 'full']), suite('affected', ['full'])],
  }));
  await put('main.mjs', good);
  await put('with space.mjs', 'export const value = 1;\n');
  await put('tests/use.test.mjs', 'import "../main.mjs";\n');
  git('add', '.');
  git('commit', '-qm', 'fixture');
  if (!install) return { root, git, run, put };
  git('push', '-q', 'origin', 'main');
  git('worktree', 'add', '-q', '--detach', sibling);
  git('checkout', '-qb', 'topic');
  for (let i = 0; i < 2; i++) run('npm', ['run', 'hooks:install']);
  assert.equal(git('config', '--worktree', '--get', 'core.hooksPath'), '.githooks');
  assert.equal(git('-C', sibling, 'config', '--get-regexp', '^core[.]hooks[Pp]ath$|^core[.]bare$'), 'core.bare false');
  const refs = () => git('ls-remote', '--heads', 'origin');
  const rejectPush = (pattern, ...specs) => {
    const before = refs();
    run('git', ['push', 'origin', ...specs], pattern);
    assert.equal(refs(), before);
  };
  return { root, git, run, put, refs, rejectPush };
}

test('CI without hooks rejects removed local-only files on the second parent of a merge', async t => {
  const { root, git, run, put } = await fixture(t, { install: false });
  const history = ['tools/local-checks/private-path.mjs'];
  run(process.execPath, history);
  git('clone', '-q', '--no-local', '--depth', '1', '.', '../shallow');
  run(process.execPath, history, /Full history is required/, join(root, '../shallow'));
  git('checkout', '-qb', 'contribution');
  await put(localPath, 'inert test fixture\n');
  git('add', '-f', localPath);
  git('commit', '-qm', 'add placeholder');
  run(process.execPath, history, /Local-only skill in commit history/);
  git('rm', '-q', localPath);
  git('commit', '-qm', 'remove placeholder');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'synthetic PR merge', 'contribution');
  assert.equal(git('diff', '--name-only', 'HEAD^1', 'HEAD'), '');
  run(process.execPath, history, /Local-only skill in commit history/);
});

test('without hooks each CI quality command can fail independently', async t => {
  const { git, run, put } = await fixture(t, { install: false });
  const check = failures => {
    for (const script of ['lint', 'lint:workflows', 'knip', 'knip:production']) {
      run('npm', ['run', script], failures[script]);
    }
  };
  await put(workflow, invalidWorkflow);
  git('commit', '-qam', 'invalid expression');
  check({ 'lint:workflows': /unknown_context/ });
  await put(workflow, validWorkflow);
  await put('main.mjs', broken);
  git('commit', '-qam', 'debugger');
  check({ lint: /no-debugger/ });
  await put('main.mjs', good);
  await put('tests/orphan.mjs', 'export const unused = 1;\n');
  git('add', 'main.mjs', 'tests/orphan.mjs');
  git('commit', '-qm', 'orphan test helper');
  check({ knip: /tests\/orphan\.mjs/ });
  git('mv', 'tests/orphan.mjs', 'orphan.mjs');
  await put('tests/use.test.mjs', "import { unused } from '../orphan.mjs';\nconsole.log(unused);\n");
  git('commit', '-qam', 'only tests consume a production file');
  check({ 'knip:production': /orphan\.mjs/ });
});

test('native commit validates only staged bytes, including renames, deletion and policy changes', async t => {
  const { root, git, run, put } = await fixture(t);
  await put('main.mjs', broken);
  git('add', 'main.mjs');
  await put('main.mjs', good);
  run('git', ['commit', '-m', 'staged warning'], /no-debugger/);
  assert.equal(git('show', ':main.mjs'), broken.trim());
  git('add', 'main.mjs');
  git('mv', 'with space.mjs', 'new [space].mjs');
  await put('main.mjs', good.replace('with space', 'new [space]'));
  git('add', 'main.mjs');
  await put('main.mjs', broken);
  assert.match(git('commit', '-m', 'staged rename'), /Checked 2 tracked/);
  assert.equal(await readFile(join(root, 'main.mjs'), 'utf8'), broken);
  git('rm', 'new [space].mjs');
  assert.match(git('commit', '-m', 'deletion'), /No staged JavaScript/);
  await put('tsconfig.json', '{}\n');
  git('add', 'tsconfig.json');
  assert.match(git('commit', '-m', 'config'), /Checked [1-9]\d+ tracked/);
  await put('switch-index', 'change index during validation');
  await put('late.txt', 'late change');
  git('add', 'switch-index');
  run('git', ['commit', '-m', 'changed index'], /Index changed during validation/);
  git('rm', '-fq', 'switch-index', 'late.txt');
  await put('note', 'trailing space \n');
  git('add', 'note');
  run('git', ['commit', '-m', 'whitespace'], /trailing whitespace|git diff failed/);
});

test('native push checks the exact refs, full lint, both Knip modes, fast tests and local-only history', async t => {
  const { root, git, run, put, refs, rejectPush } = await fixture(t);
  await put('main.mjs', good + '// clean change\n');
  git('add', 'main.mjs');
  git('commit', '-qm', 'clean change');
  const clean = git('rev-parse', 'HEAD');
  const first = git('push', 'origin', 'topic');
  for (const name of ['quality-lint', 'quality-lint-workflows', 'quality-knip', 'quality-knip-production']) {
    assert.ok(first.includes('[' + name + ']'), first);
  }
  assert.ok(refs().includes(clean));
  await put(workflow, invalidWorkflow);
  git('add', workflow);
  const invalid = indexSnapshot(root).commit;
  git('restore', '--staged', '--worktree', workflow);
  rejectPush(/\[quality-lint-workflows\].*unknown_context/, invalid + ':refs/heads/workflow');
  await put('main.mjs', broken);
  git('add', 'main.mjs');
  const bad = indexSnapshot(root).commit;
  await put('main.mjs', good);
  git('add', 'main.mjs');
  rejectPush(/no-debugger/, 'HEAD:refs/heads/first', bad + ':refs/heads/second');
  await put('tests/orphan.mjs', 'export const unused = 1;\n');
  git('add', 'tests/orphan.mjs');
  rejectPush(/\[quality-knip\].*tests\/orphan\.mjs/, indexSnapshot(root).commit + ':refs/heads/standard-only');
  git('rm', '-fq', 'tests/orphan.mjs');
  await put('orphan.mjs', 'export const unused = 1;\n');
  git('add', 'orphan.mjs');
  rejectPush(/\[quality-knip\].*orphan\.mjs/, indexSnapshot(root).commit + ':refs/heads/orphan');
  await put('tests/use.test.mjs', "import { unused } from '../orphan.mjs';\nconsole.log(unused);\n");
  git('add', 'tests/use.test.mjs');
  rejectPush(/\[quality-knip-production\].*orphan.mjs/, indexSnapshot(root).commit + ':refs/heads/test-only');
  git('rm', '-fq', 'orphan.mjs');
  git('restore', '--source=HEAD', '--staged', '--worktree', 'tests/use.test.mjs');
  await put('fail-fast', 'fail');
  git('add', 'fail-fast');
  rejectPush(/fixture fast failure/, indexSnapshot(root).commit + ':refs/heads/fast');
  git('rm', '-fq', 'fail-fast');
  const matrixFile = 'config/test-matrix.json';
  const matrix = JSON.parse(await readFile(join(root, matrixFile), 'utf8'));
  matrix.suites.push({ id: 'quality-lint', kind: 'command', command: ['node', '-e', 'process.exit(1)'], tiers: ['fast'] });
  await put(matrixFile, JSON.stringify(matrix));
  git('add', matrixFile);
  rejectPush(/reserved local suite id: quality-lint/, indexSnapshot(root).commit + ':refs/heads/duplicate');
  git('restore', '--source=HEAD', '--staged', '--worktree', matrixFile);
  await put(localPath, 'inert placeholder\n');
  git('add', '-f', localPath);
  run('git', ['commit', '-m', 'blocked'], /local-only skill is staged/);
  const privateCommit = indexSnapshot(root).commit;
  rejectPush(/Local-only skill in commit history/, privateCommit + ':refs/heads/blocked');
  const removed = git('commit-tree', 'HEAD^{tree}', '-p', privateCommit, '-m', 'removed');
  rejectPush(/Local-only skill in commit history/, removed + ':refs/heads/removed');
  git('push', '-q', 'origin', 'topic:refs/heads/first', 'topic:refs/heads/second');
  assert.equal(refs().split('\n').filter(ref => ref.startsWith(clean)).length, 3);
  git('push', '-q', 'origin', '--delete', 'topic');
  assert.ok(!refs().includes('refs/heads/topic'));
});

test('hook doctor checks the worktree without repairing broken configuration or dependencies', async t => {
  const { root, git, run, put } = await fixture(t);
  const doctor = ['run', 'hooks:doctor'];
  const before = git('worktree', 'list', '--porcelain');
  assert.match(run('npm', doctor), /No deep receipt required/);
  assert.equal(git('worktree', 'list', '--porcelain'), before);
  assert.equal(git('status', '--porcelain'), '');
  git('config', '--worktree', 'localChecks.baseRef', 'private-missing-ref');
  assert.match(run('npm', [...doctor, '--', '--base', git('rev-parse', 'HEAD')]), /No deep receipt required/);
  git('config', '--worktree', 'core.hooksPath', 'private-hook-directory');
  const output = run('npm', doctor, /FAIL worktree hooks path/);
  assert.match(output, /FAIL comparison base/);
  assert.doesNotMatch(output, /private-missing-ref|private-hook-directory/);
  assert.equal(git('config', '--get', 'core.hooksPath'), 'private-hook-directory');
  git('config', '--worktree', 'localChecks.baseRef', 'origin/main');
  git('config', '--worktree', 'core.hooksPath', '.githooks');
  if (process.platform !== 'win32') await chmod(join(root, '.githooks/pre-push'), 0o644);
  await put('.githooks/pre-commit', '#!/bin/sh\nexit 0\n');
  await put('package-lock.json', 'broken');
  const broken = run('npm', doctor, /FAIL pre-commit/);
  if (process.platform !== 'win32') assert.match(broken, /FAIL pre-push/);
  assert.match(broken, /FAIL locked dependencies/);
  assert.equal(await readFile(join(root, 'package-lock.json'), 'utf8'), 'broken');
});

test('native push accepts a matching deep receipt and rejects stale or incomplete results', async t => {
  const { root, git, run, put, rejectPush } = await fixture(t);
  const matrixPath = 'config/test-matrix.json';
  const matrix = JSON.parse(await readFile(join(root, matrixPath), 'utf8'));
  const lever = 'tests/workspace_lever_simulator.test.mjs';
  matrix.suites.push({ id: 'node-native-lever', tiers: ['full'], kind: 'node-test', include: [lever] });
  await put(matrixPath, JSON.stringify(matrix));
  await put(lever, "import test from 'node:test';\ntest('first', () => {});\ntest('second', () => {});\n");
  await put('broad.txt', 'changed\n');
  git('add', 'broad.txt', matrixPath, lever);
  git('commit', '-qm', 'needs deep checks');
  const original = await readFile(join(root, matrixPath), 'utf8');
  for (const flag of ['skip-worktree', 'assume-unchanged']) {
    git('update-index', '--' + flag, matrixPath);
    await put(matrixPath, JSON.stringify({ ...JSON.parse(original), globalPaths: [] }));
    assert.equal(git('diff', 'HEAD', '--', matrixPath), '');
    assert.match(run('npm', ['run', 'hooks:doctor']), /Receipt preview unavailable/);
    await put(matrixPath, original);
    git('update-index', '--no-' + flag, matrixPath);
  }
  rejectPush(/Broader validation required/, 'topic');
  const deep = ['run', 'verify:deep', '--', '--head', git('rev-parse', 'HEAD'), '--base', git('rev-parse', 'origin/main')];
  run('npm', deep);
  const dir = join(root, '.git/local-checks');
  const receipts = await Promise.all((await readdir(dir)).filter(f => f.endsWith('.json')).map(async name => {
    const path = join(dir, name);
    return { path, data: JSON.parse(await readFile(path, 'utf8')) };
  }));
  const { path, data } = receipts.find(item => item.data.mode === 'deep');
  const doctor = () => run('npm', ['run', 'hooks:doctor']);
  assert.match(doctor(), /Matching deep receipt/);
  assert.match(run('npm', ['run', 'hooks:doctor', '--', '--release']), /base or release mode changed/);
  await writeFile(path, JSON.stringify({ ...data, expiresAt: data.completedAt + 48 * 60 * 60 * 1000 }));
  rejectPush(/invalid receipt/, 'topic');
  assert.ok(data.results.some(item => item.id === 'affected' && item.status === 'passed'));
  await writeFile(path, JSON.stringify({ ...data, expiresAt: 0 }));
  assert.match(doctor(), /deep receipt expired/);
  rejectPush(/deep receipt expired/, 'topic');
  const omit = rows => rows.filter(row => row.id !== 'quality-knip-production');
  await writeFile(path, JSON.stringify({ ...data, suites: omit(data.suites), results: omit(data.results) }));
  rejectPush(/Broader validation required/, 'topic');
  await writeFile(path, JSON.stringify({ ...data, commit: data.base }));
  rejectPush(/Broader validation required/, 'topic');
  await writeFile(path, 'not-json');
  rejectPush(/unreadable receipt/, 'topic');
  const broken = structuredClone(data);
  const result = broken.results.find(row => row.id === 'node-native-lever');
  assert.equal(result.browserTests.length, 2);
  result.browserTests.pop();
  await writeFile(path, JSON.stringify(broken));
  rejectPush(new RegExp('verify:deep -- --head ' + data.commit + ' --base ' + data.base), 'topic');
  assert.match(doctor(), /invalid receipt/);
  await writeFile(path, JSON.stringify(data));
  assert.match(git('push', 'origin', 'topic'), /Reusing verified local checks/);
});

test('cached browser results require the same passing cases as fresh runs', () => {
  const row = { file: 'workspace_lever_simulator', line: 1, durationMs: 1, status: 'passed' };
  const second = { ...row, line: 2 };
  const valid = [row, second];
  function accepts(id, browserTests) {
    return reusableReceipt({
      schemaVersion: 1, key: 'key', mode: 'deep', status: 'passed-local',
      completedAt: 10, expiresAt: 20, suites: [{ id }],
      results: [{ id, status: 'passed', browserTests }],
    }, 'key', 15);
  }
  assert.ok(accepts('node-native-lever', valid));
  for (const tests of [undefined, [], [row], [row, row], [row, null], [row, { ...second, line: 0 }],
    [row, { ...second, status: 'skipped' }], [row, { ...second, status: 'failed' }]]) {
    assert.equal(accepts('node-native-lever', tests), false);
  }
  for (const id of ['release-package', 'node-native-browser', 'node-native-handoff', 'node-native-companion']) {
    assert.equal(accepts(id, undefined), false);
  }
  assert.ok(accepts('typescript-check', undefined));
});

test('commit, push and deep checks block interpreter dependencies and remove their guards', async t => {
  const { root, git, run, put, rejectPush } = await fixture(t, { standalone: true });
  const matrixFile = 'config/test-matrix.json';
  const matrix = JSON.parse(await readFile(join(root, matrixFile), 'utf8'));
  // Even if the hook regresses, this absolute path only runs an inert fixture.
  const stub = join(root, '.git', 'python3');
  const observed = join(root, '.git', 'observed-guard');
  await writeFile(stub, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const probe = `
    const first = process.env.PATH.split(require('node:path').delimiter)[0];
    require('node:fs').writeFileSync(${JSON.stringify(observed)}, first);
    require('node:child_process').execFileSync(${JSON.stringify(stub)});
  `;
  matrix.suites[0].command = [process.execPath, '-e', probe];
  await put(matrixFile, JSON.stringify(matrix));
  git('add', matrixFile);
  const target = indexSnapshot(root).commit;
  const before = git('rev-parse', 'HEAD');
  const blocked = /PYTHON_NOT_ALLOWED/;
  for (const check of [
    () => run('git', ['commit', '-m', 'interpreter dependency'], blocked),
    () => rejectPush(blocked, target + ':refs/heads/interpreter'),
    () => run('npm', ['run', 'verify:deep', '--', '--head', target, '--base', before], blocked),
  ]) {
    check();
    const directory = await readFile(observed, 'utf8');
    assert.match(directory, /job-apply-no-python-/);
    await assert.rejects(readdir(directory), { code: 'ENOENT' });
    await rm(observed);
    assert.equal(git('rev-parse', 'HEAD'), before);
  }
});
