import { spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { changedPaths, cleanEnvironment, git, resolveCommit } from './git.mjs';
import { checkHistory } from './private-path.mjs';
import { normalizeLauncher } from './quality.mjs';
import { normalizePath } from '../test-runner/patterns.mjs';

const root = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
normalizeLauncher(root);
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));

// The hook runner itself disables hooks for nested Git operations. Inspect the
// effective configuration without that override, just like the installer.
function config(key, optional = false) {
  const result = spawnSync('git', ['config', '--show-scope', '--get', key], {
    cwd: root, env: cleanEnvironment(), encoding: 'utf8', timeout: 5000,
  });
  if (optional && result.status === 1) return;
  if (result.status !== 0) throw Error();
  return result.stdout.replace(/\n$/, '').split(/\t(.*)/s);
}

function hook(name) {
  const file = '.githooks/' + name;
  const path = join(root, file);
  if (!lstatSync(join(root, '.githooks')).isDirectory() || !lstatSync(path).isFile()) return false;
  accessSync(path, constants.X_OK);
  const expected = git(root, ['rev-parse', 'HEAD:' + file]).trim();
  return git(root, ['hash-object', '--no-filters', file]).trim() === expected
    && git(root, ['ls-tree', 'HEAD', '--', file]).startsWith('100755 ');
}

function dependencies() {
  const locked = read('package-lock.json').packages;
  const installed = read('node_modules/.package-lock.json').packages;
  const pkg = read('package.json');
  for (const workspace of ['', ...(pkg.workspaces ?? [])]) {
    const manifest = workspace ? read(join(workspace, 'package.json')) : pkg;
    for (const field of ['dependencies', 'devDependencies']) {
      if (!isDeepStrictEqual(manifest[field] ?? {}, locked[workspace][field] ?? {})) return false;
    }
  }
  for (const [path, expected] of Object.entries(locked)) {
    if (!path) continue;
    const actual = installed[path];
    if (!actual && expected.optional) continue;
    if (!actual || ['version', 'integrity', 'resolved', 'link'].some(key => actual[key] !== expected[key])) return false;
    if (!expected.link && read(join(path, 'package.json')).version !== expected.version) return false;
    if (expected.link && (!lstatSync(join(root, path)).isSymbolicLink()
        || realpathSync(join(root, path)) !== realpathSync(join(root, expected.resolved)))) return false;
  }
  for (const file of ['eslint', 'knip', 'tsc']) {
    accessSync(join(root, 'node_modules', '.bin', file + (process.platform === 'win32' ? '.cmd' : '')), constants.X_OK);
  }
  // Exercise the platform-specific executable, which npm installs as an optional dependency.
  const actionlint = spawnSync(process.execPath, ['node_modules/@kjanat/actionlint/bin/actionlint.mjs', '-version'], {
    cwd: root, env: cleanEnvironment(), encoding: 'utf8', timeout: 15_000,
  });
  if (actionlint.status !== 0 || !actionlint.stdout.split(/\s+/).includes(pkg.devDependencies['@kjanat/actionlint'])) return false;
  // --version exits before Knip loads the platform parser and resolver.
  const probe = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('knip')"], {
    cwd: root, env: cleanEnvironment(), stdio: 'ignore', timeout: 15_000,
  });
  return probe.status === 0;
}

async function check(label, action, advice) {
  try {
    if (await action()) {
      console.log('OK ' + label);
      return true;
    }
  } catch { /* Do not print Git output, configuration or dependency contents. */ }
  process.exitCode = 1;
  console.error('FAIL ' + label + '. ' + advice);
  return false;
}

async function main(args) {
  let base, tag = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--release') tag = true;
    else if (args[i] === '--base' && args[i + 1] && !args[i + 1].startsWith('-')) base = args[++i];
    else {
      console.error('Usage: npm run hooks:doctor -- [--base ref] [--release]');
      process.exitCode = 2;
      return;
    }
  }
  await check('Node version', () => {
    const [major, minor] = process.versions.node.split('.').map(Number);
    return (major === 22 && minor >= 18) || major >= 24;
  }, 'Use Node.js 22.18 or a newer supported Node 22 release.');
  await check('worktree hooks path', () => {
    const [scope, value] = config('core.hooksPath');
    return scope === 'worktree' && value === '.githooks';
  }, 'Inspect existing hooks before running npm run hooks:install in this worktree.');
  for (const name of ['pre-commit', 'pre-push']) {
    await check(name, () => hook(name), 'Compare the executable hook with HEAD and check its permissions.');
  }
  let commit;
  await check('full history and local-only path', () => {
    commit = resolveCommit(root, 'HEAD');
    checkHistory(root, commit);
    return true;
  }, 'Fetch full history and check for local-only files before pushing.');
  let comparison;
  await check('comparison base', () => {
    if (base) {
      comparison = resolveCommit(root, base);
      return Boolean(comparison);
    }
    const ref = config('localChecks.baseRef', true)?.[1] ?? 'origin/main';
    if (!ref || ref.startsWith('-')) return false;
    console.log('Configured target ' + (['origin/main', 'origin/staging'].includes(ref) ? ref : '(custom ref)'));
    comparison = git(root, ['merge-base', resolveCommit(root, ref), commit]).trim();
    return Boolean(comparison);
  }, 'Fetch the target and verify localChecks.baseRef and any explicit --base.');
  await check('locked dependencies and check executables', dependencies,
    'Check package manifests and run npm ci with optional dependencies for Knip.');
  if (process.exitCode) return;

  const target = { commit, base: comparison, tag };
  console.log('HEAD ' + commit + ' compared with ' + comparison);
  // Only ordinary cached files (H) are safe to compare with git diff. Index
  // flags such as skip-worktree and assume-unchanged can conceal edited bytes.
  const flagged = git(root, ['ls-files', '-v', '-z']).split('\0').some(row => row && !row.startsWith('H '));
  if (flagged || git(root, ['--no-optional-locks', 'diff', '--no-ext-diff', '--name-only', '-z', 'HEAD'])) {
    console.log('Receipt preview unavailable with tracked changes or index flags. Pre-push checks the committed snapshot.');
    return;
  }
  await check('receipt preview', async () => {
    // Load the TypeScript-based planner only after checking installation.
    const { describeTarget, inspectReceipt } = await import('./run.mjs');
    const tracked = git(root, ['ls-tree', '-rz', '--name-only', 'HEAD']).split('\0').filter(Boolean).map(normalizePath).sort();
    const prepared = await describeTarget(root, root, tracked, target, 'push', changedPaths(root, comparison, commit));
    if (!prepared.plan.heavy.length) console.log('No deep receipt required for this comparison.');
    else {
      const { reason } = await inspectReceipt(prepared);
      if (!reason) console.log('Matching deep receipt for this comparison.');
      else {
        console.log('Deep run needed. ' + reason + '.');
        console.log(`npm run verify:deep -- --head ${commit} --base ${comparison}${tag ? ' --release' : ''}`);
      }
    }
    return true;
  }, 'Check the target inventory and local receipt directory.');
}

await main(process.argv.slice(2));
