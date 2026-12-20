import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { ESLint } from 'eslint';

const { values } = parseArgs({ options: {
  'max-warnings': { type: 'string', default: '0' },
  'changed-since': { type: 'string' },
} });
const limit = Number(values['max-warnings']);
if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('Invalid warning limit');

// Use Git's inventory so the same files are checked in CI and in hook snapshots.
// A literal path can contain glob characters (for example, Next route segments).
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--', '*.js', '*.mjs', '*.ts', '*.tsx', ':!runtime/**'],
  { encoding: 'utf8' }).split('\0').filter(Boolean);
if (!tracked.length) throw new Error('Empty lint inventory');
let paths = tracked;
const base = values['changed-since'];
if (base !== undefined) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(base)) throw new Error('Expected a full base commit');
  const changed = new Set(execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--'],
    { encoding: 'utf8' }).split('\0').filter(Boolean));
  const affectsAll = /(^|\/)(eslint\.config\.[^/]+|tsconfig[^/]*\.json|package(?:-lock)?\.json|\.gitignore)$|^tools\/lint\.mjs$/;
  if (![...changed].some(file => affectsAll.test(file))) paths = tracked.filter(file => changed.has(file));
  if (!paths.length) {
    console.log('No staged JavaScript or TypeScript files.');
    process.exit(0);
  }
}
const eslint = new ESLint({ globInputPaths: false });
const results = await eslint.lintFiles(paths);
if (results.length !== paths.length) throw new Error('Incomplete lint inventory');
const formatter = await eslint.loadFormatter('stylish');
const output = await formatter.format(results);
if (output) console.log(output);
console.log(`Checked ${results.length} tracked JavaScript and TypeScript files.`);
const warnings = results.reduce((sum, result) => sum + result.warningCount, 0);
if (results.some(result => result.errorCount) || warnings > limit) process.exitCode = 1;
