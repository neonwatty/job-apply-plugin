import { delimiter } from 'node:path';
import { git } from './git.mjs';

// Normalize launcher metadata before *both* fingerprinting and running checks.
// A Git hook prepends git-core. npm run also adds temporary executable directories.
export function normalizeLauncher(root) {
  const gitBin = git(root, ['--exec-path']).trim();
  const path = process.env.PATH.split(delimiter);
  const npmBin = path.findLastIndex(dir => /[\\/]@npmcli[\\/]run-script[\\/]lib[\\/]node-gyp-bin$/.test(dir));
  if (process.env.npm_lifecycle_event && npmBin >= 0) path.splice(0, npmBin + 1);
  process.env.PATH = path.filter(dir => dir !== gitBin).join(delimiter);
  for (const key of Object.keys(process.env)) {
    const wrapper = /^(?:npm_(?:package_|lifecycle_)|(?:npm_command|npm_execpath|npm_node_execpath|INIT_CWD|NODE|SHLVL|_|COLOR|EDITOR|OLDPWD)$)/i;
    const npmDefaults = /^npm_config_(?:cache|global_prefix|globalconfig|init_module|local_prefix|loglevel|node_gyp|noproxy|npm_version|prefix|user_agent|userconfig)$/i;
    if (wrapper.test(key) || npmDefaults.test(key)) delete process.env[key];
  }
  process.env.PWD = root;
}

export function qualitySuites(mode, target) {
  const script = (name, ...args) => ({
    id: 'quality-' + name.replace(':', '-'), kind: 'command', command: ['npm', 'run', name, ...args],
  });
  if (mode !== 'commit') return [script('lint'), script('lint:workflows'), script('knip'), script('knip:production')];
  // An unborn branch has no parent and needs a full scan.
  return [target.base === target.commit ? script('lint') : script('lint', '--', '--changed-since', target.base)];
}
