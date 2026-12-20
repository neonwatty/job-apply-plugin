import { fileURLToPath } from 'node:url';
import { git } from './git.mjs';

const localPath = '.agents/skills/autonomous-work';

export function checkIndexTree(root, tree) {
  const paths = git(root, ['ls-tree', '-rz', '--name-only', tree]).split('\0');
  if (paths.some(path => path.toLowerCase() === localPath || path.toLowerCase().startsWith(localPath + '/'))) {
    throw new Error('A local-only skill is staged. Unstage it before committing.');
  }
}

export function checkHistory(root, commit) {
  if (git(root, ['rev-parse', '--is-shallow-repository']).trim() !== 'false') {
    throw new Error('Full history is required. Fetch the missing history before validation.');
  }
  // A first push can contain ancestors of the configured comparison ref.
  // Follow both sides of merges and catch files removed again before the tip.
  const found = git(root, ['--no-replace-objects', 'log', '--full-history', '-1', '--format=%H',
    commit, '--', ':(top,icase,literal)' + localPath]).trim();
  if (found) throw new Error(`Local-only skill in commit history (${found}). Remove it from the outgoing history.`);
}

// CI checks the complete PR merge or push without installing hooks or dependencies.
if (process.argv[1] === fileURLToPath(import.meta.url)) checkHistory(process.cwd(), 'HEAD');
