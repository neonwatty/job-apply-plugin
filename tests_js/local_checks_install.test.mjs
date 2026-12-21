import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm, stat, realpath, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { cleanEnvironment, git } from '../tools/local-checks/git.mjs';

const installer = fileURLToPath(new URL('../tools/local-checks/install.mjs', import.meta.url));
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'local-install-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, ['init', '-b', 'main']);
  await mkdir(join(root, '.githooks'));
  for (const name of ['pre-commit', 'pre-push']) {
    await writeFile(join(root, '.githooks', name), '#!/bin/sh\nexit 0\n');
  }
  return root;
}
function run(root) {
  return spawnSync(process.execPath, [installer], { cwd: root, env: cleanEnvironment(), encoding: 'utf8' });
}
function config(root, ...args) {
  return spawnSync('git', ['config', ...args], { cwd: root, env: cleanEnvironment(), encoding: 'utf8' });
}

test('installation enables executable hooks in worktree scope and is repeatable', async (t) => {
  const root = await fixture(t);
  assert.equal(run(root).status, 0);
  assert.equal(run(root).status, 0);
  assert.equal(config(root, '--worktree', '--get', 'core.hooksPath').stdout.trim(), '.githooks');
  assert.equal(config(root, '--local', '--get', 'core.hooksPath').status, 1);
  if (process.platform !== 'win32') assert.ok((await stat(join(root, '.githooks/pre-commit'))).mode & 0o100);
});

async function linkedFixture(t) {
  const root = await realpath(await fixture(t));
  assert.equal(run(root).status, 0);
  git(root, ['add', '.githooks']);
  git(root, ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '-qm', 'hook fixture']);
  const legacy = join(root, '.githooks');
  assert.equal(config(root, '--worktree', 'core.hooksPath', legacy).status, 0);
  const linked = join(root, 'linked checkout');
  git(root, ['worktree', 'add', '--detach', linked]);
  // Exercise the copied configuration even on versions that don't inherit it.
  assert.equal(config(linked, '--worktree', 'core.hooksPath', legacy).status, 0);
  return { root, linked, legacy };
}

test('a linked worktree repairs a copied path and runs its own hook', async t => {
  const { root, linked, legacy } = await linkedFixture(t);
  assert.equal(config(linked, '--worktree', 'localChecks.baseRef', 'origin/staging').status, 0);
  const installed = run(linked);
  assert.equal(installed.status, 0, installed.stderr);
  assert.equal(run(linked).status, 0);
  assert.equal(config(linked, '--get', 'core.hooksPath').stdout.trim(), '.githooks');
  assert.equal(config(linked, '--get', 'localChecks.baseRef').stdout.trim(), 'origin/staging');
  assert.equal(config(root, '--get', 'core.hooksPath').stdout.trim(), legacy);
  const hook = join(linked, '.githooks', 'pre-commit');
  await writeFile(hook, '#!/bin/sh\necho linked-hook >&2\n');
  const result = spawnSync('git', ['hook', 'run', 'pre-commit'], {
    cwd: linked, env: cleanEnvironment(), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /linked-hook/);
  assert.equal(await readFile(join(legacy, 'pre-commit'), 'utf8'), '#!/bin/sh\nexit 0\n');
});

test('a custom sibling hook hidden by the index still blocks migration', async t => {
  const { root, linked, legacy } = await linkedFixture(t);
  git(root, ['update-index', '--skip-worktree', '.githooks/pre-push']);
  await writeFile(join(legacy, 'pre-push'), '#!/bin/sh\nexit 17\n');
  assert.equal(git(root, ['diff', 'HEAD', '--', '.githooks/pre-push']), '');
  assert.match(run(linked).stderr, /existing hooksPath/);
  assert.equal(config(linked, '--get', 'core.hooksPath').stdout.trim(), legacy);
});

test('the installer preserves custom sibling and unrelated absolute hook directories', async t => {
  const { linked, legacy } = await linkedFixture(t);
  await writeFile(join(legacy, 'pre-push'), '#!/bin/sh\nexit 17\n');
  for (const path of [legacy, join(await realpath(await fixture(t)), '.githooks')]) {
    assert.equal(config(linked, '--worktree', 'core.hooksPath', path).status, 0);
    assert.match(run(linked).stderr, /existing hooksPath/);
    assert.equal(config(linked, '--get', 'core.hooksPath').stdout.trim(), path);
  }
});

test('installation refuses to disable an existing default hook of any kind', async (t) => {
  const root = await fixture(t);
  await writeFile(join(root, '.git/hooks/post-merge'), '#!/bin/sh\nexit 0\n');
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Existing default Git hooks/);
  assert.equal(config(root, '--get', 'core.hooksPath').status, 1);
});

test('installation preserves a configured hook directory', async (t) => {
  const root = await fixture(t);
  assert.equal(config(root, '--local', 'core.hooksPath', 'custom-hooks').status, 0);
  assert.equal(run(root).status, 1);
  assert.equal(config(root, '--get', 'core.hooksPath').stdout.trim(), 'custom-hooks');
});


const rawEvidencePath = 'docs/migration/evidence/p03/logs/P03-IV-v2-local_checks_run.tap';
const attributePath = fileURLToPath(new URL('../.gitattributes', import.meta.url));
async function whitespaceFixture(t, path, bytes) {
  const root = await fixture(t);
  const attributes = await readFile(attributePath);
  assert.equal(attributes.toString('utf8'), `/${rawEvidencePath} whitespace=-blank-at-eol\n`);
  await writeFile(join(root, '.gitattributes'), attributes);
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), bytes);
  git(root, ['add', '.gitattributes', path]);
  return root;
}
function checkWhitespace(root) {
  return spawnSync('git', ['-c', 'core.whitespace=blank-at-eol,blank-at-eof,space-before-tab',
    'diff', '--cached', '--check'], { cwd: root, env: cleanEnvironment(), encoding: 'utf8' });
}

test('P03 evidence exact raw path preserves bytes and permits trailing spaces', async (t) => {
  const raw = Buffer.from('TAP version 13\n# [local-build] \nok 1 - fixed witness\n1..1\n');
  const root = await whitespaceFixture(t, rawEvidencePath, raw);
  const result = checkWhitespace(root);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const indexed = spawnSync('git', ['show', `:${rawEvidencePath}`], { cwd: root, env: cleanEnvironment() });
  assert.equal(indexed.status, 0);
  assert.deepEqual(indexed.stdout, raw);
  assert.equal(createHash('sha256').update(indexed.stdout).digest('hex'),
    createHash('sha256').update(raw).digest('hex'));
});

test('P03 evidence ordinary source and other log still reject trailing spaces', async (t) => {
  for (const path of ['src/example.ts', 'docs/migration/evidence/p03/logs/other.tap']) {
    const root = await whitespaceFixture(t, path, Buffer.from('fixed witness \n'));
    const result = checkWhitespace(root);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, /trailing whitespace/);
  }
});

test('P03 evidence other whitespace errors at raw path still reject', async (t) => {
  for (const [bytes, diagnostic] of [['fixed witness\n\n', /new blank line at EOF/],
    [' \tfixed witness\n', /space before tab in indent/]]) {
    const root = await whitespaceFixture(t, rawEvidencePath, Buffer.from(bytes));
    const result = checkWhitespace(root);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, diagnostic);
  }
});
