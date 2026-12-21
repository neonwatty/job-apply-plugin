import { spawnSync } from 'node:child_process';
import { access, chmod, readdir } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, sep } from 'node:path';
import { cleanEnvironment, git } from './git.mjs';

const root = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
const hooks = resolve(root, '.githooks');
const names = ['pre-commit', 'pre-push'];
function config(args, optional = false) {
  const result = spawnSync('git', ['config', ...args], { cwd: root,
    env: cleanEnvironment(), encoding: 'utf8', timeout: 3000 });
  if (result.error || (result.status !== 0 && !(optional && result.status === 1))) {
    throw new Error('Unable to configure worktree hooks.');
  }
  return result.stdout.replace(/\n$/, '');
}

// Git can copy config.worktree when creating a linked checkout. Only migrate
// the old absolute setting when it points to unmodified hooks in this repo.
async function copiedHooks(current) {
  if (!isAbsolute(current) || config(['--bool', '--get', 'extensions.worktreeConfig'], true) !== 'true'
    || config(['--worktree', '--get', 'core.hooksPath'], true) !== current) return false;
  const nativePath = current.replaceAll('/', sep);
  const other = dirname(nativePath);
  if (resolve(other, '.githooks') !== nativePath) return false;
  const registered = git(root, ['worktree', 'list', '--porcelain', '-z']).split('\0');
  if (!registered.some(entry => entry.replaceAll('/', sep) === 'worktree ' + other)) return false;
  const common = cwd => resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']).trim());
  if (common(other) !== common(root)) return false;
  const entries = await readdir(current, { withFileTypes: true });
  if (entries.length !== names.length || !entries.every(entry => entry.isFile() && names.includes(entry.name))) {
    return false;
  }
  const paths = names.map(name => '.githooks/' + name);
  const tracked = git(root, ['ls-tree', 'HEAD', '--', ...paths]);
  if (tracked.trim().split('\n').length !== names.length
    || tracked !== git(other, ['ls-tree', 'HEAD', '--', ...paths])) return false;
  // Index flags can hide local edits from git diff. Compare the actual bytes.
  return paths.every(path => git(other, ['hash-object', '--no-filters', path])
    === git(root, ['rev-parse', 'HEAD:' + path]));
}

try {
  if (process.argv.length !== 2) throw new Error('hooks:install takes no arguments.');
  const current = config(['--get', 'core.hooksPath'], true);
  if (current && resolve(root, current) !== hooks && !await copiedHooks(current)) {
    throw new Error('An existing hooksPath is configured; integrate these hooks without replacing it.');
  }
  if (!current) {
    const common = resolve(root, git(root, ['rev-parse', '--git-common-dir']).trim());
    let entries = [];
    try { entries = await readdir(resolve(common, 'hooks')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (entries.some((name) => !name.endsWith('.sample'))) {
      throw new Error('Existing default Git hooks found; integrate without disabling them.');
    }
  }
  for (const name of names) {
    await access(resolve(hooks, name));
    await chmod(resolve(hooks, name), 0o755);
  }
  // Worktree-specific path avoids pointing sibling checkouts at this checkout.
  if (config(['--bool', '--get', 'extensions.worktreeConfig'], true) !== 'true') {
    if (config(['--local', '--get', 'core.worktree'], true)
      || config(['--local', '--get', 'core.bare'], true) === 'true') {
      throw new Error('Custom worktree/bare configuration needs explicit hook installation.');
    }
    config(['--local', 'extensions.worktreeConfig', 'true']);
  }
  config(['--worktree', 'core.hooksPath', '.githooks']);
  console.log('Installed pre-commit/pre-push hooks for this worktree only.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
