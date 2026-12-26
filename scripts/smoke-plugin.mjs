import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installSourceCheckouts } from './smoke/source_marketplaces.mjs';
import { smokeGitMarketplaces } from './smoke/git_marketplaces.mjs';
import { copyCritical, installedCodex, preparePrior, verifyArtifact } from './smoke/artifacts.mjs';
import { packagedTitleDiscoveryJourney } from '../tests_js/workspace_title_discovery_packaged_support.mjs';
import { browserReporterArgs } from '../tools/test-runner/browser-timing.mjs';

const execute = promisify(execFile);
const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const temporary = await realpath(await mkdtemp(join(tmpdir(), 'job-apply-native-package-')));
async function run(command, args, environment = {}, quiet = false, timeout = 240_000) {
  const result = await execute(command, args, { cwd: root, env: { ...process.env, ...environment },
    timeout, maxBuffer: 4 * 1024 * 1024 });
  if (result.stdout && !quiet) process.stdout.write(result.stdout);
  return result.stdout;
}
try {
  await run('claude', ['plugin', 'validate', root]);
  await run(process.execPath, ['tools/build-runtime.mjs', '--check']);
  const source = join(temporary, 'source'); await mkdir(source);
  const paths = (await run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {}, true)).split('\0').filter(Boolean);
  for (const path of new Set(paths)) {
    if (/^(?:\.git\/|\.qa-private\/|qa\/runs\/|\.job-apply-qa\/|node_modules\/|\.worktrees\/|test_resumes\/)/.test(path)) continue;
    await mkdir(join(source, path, '..'), { recursive: true });
    await cp(join(root, path), join(source, path), { recursive: true });
  }
  const sourceInstalls = await installSourceCheckouts(source, temporary, run);
  await smokeGitMarketplaces(source, temporary, run);
  await run(process.execPath, ['scripts/smoke/source_bootstrap.mjs', sourceInstalls.codexRoot, temporary]);
  const fixture = join(temporary, 'package'); await copyCritical(sourceInstalls.codexRoot, fixture); await verifyArtifact(fixture);
  // Cache replacement is independent of actual Python Store migration acceptance.
  const prior = join(temporary, 'prior'), upgradeHome = join(temporary, 'codex-upgrade');
  await copyCritical(fixture, prior); await preparePrior(prior); await mkdir(upgradeHome, { mode: 0o700 });
  await run('codex', ['plugin', 'marketplace', 'add', prior, '--json'], { CODEX_HOME: upgradeHome });
  await run('codex', ['plugin', 'add', 'job-apply@neonwatty-plugins', '--json'], { CODEX_HOME: upgradeHome });
  assert.equal(await readFile(join(upgradeHome, 'plugins/cache/neonwatty-plugins/job-apply/1.1.0/runtime/cli/native-jobs.js'), 'utf8'), '# isolated-old-version-sentinel\n');
  // Save private permissions in a disposable Store before replacing the cache.
  const authStore = join(temporary, 'authentication-store');
  const authInput = join(temporary, 'authentication.json');
  const authCli = async (installed, ...args) => JSON.parse(await run(process.execPath,
    [join(installed, 'apps/companion/command.mjs'), 'store', '--root', authStore, ...args],
    { HOME: temporary, PATH: '' }, true));
  await authCli(sourceInstalls.claudeRoot, '--legacy-profile', join(temporary, 'absent-profile.json'), 'init');
  const initial = await authCli(sourceInstalls.claudeRoot, 'profile-inspect');
  const grants = {requireManualSignIn:false, approvedGoogleAccounts:['fixture@example.invalid'],
    allowGoogleSignIn:true, shareGoogleProfile:true, createJobAccounts:true, allowGmailCodes:true};
  await writeFile(authInput, JSON.stringify({applicationPreferences:grants}), { mode:0o600 });
  const saved = await authCli(sourceInstalls.claudeRoot, 'profile-patch', '--input', authInput,
    '--expected-revision', String(initial.revision), '--source', 'user');
  for (const key of Object.keys(grants)) {
    assert.deepEqual(saved.profile.applicationPreferences[key], grants[key]);
    assert.equal(saved.factProvenance['/applicationPreferences/' + key].source, 'user');
  }
  await copyCritical(fixture, prior);
  await run('codex', ['plugin', 'add', 'job-apply@neonwatty-plugins', '--json'], { CODEX_HOME: upgradeHome });
  const upgraded = await installedCodex(upgradeHome, JSON.parse(await run('codex', ['plugin', 'list', '--json'], { CODEX_HOME: upgradeHome })), fixture);
  assert.deepEqual(await authCli(upgraded, 'profile-inspect'), saved);
  assert.deepEqual(await authCli(sourceInstalls.claudeRoot, 'profile-inspect'), saved);
  console.log('Saved authentication permissions and user provenance survived Codex cache replacement and Claude readback.');
  const installedEnvironment = { JOB_WORKSPACE_TEST_ROOT: sourceInstalls.codexRoot };
  // Bound each packaged browser file separately. Its scenario timeouts remain active
  // and should have time to report and clean up before the parent kills the process.
  const packagedBrowserTimeout = 480_000;
  for (const test of [
    'tests_js/required_companion.test.mjs',
    'tests_js/required_track_auto_companion.test.mjs',
    'tests_js/workspace_normal_handoff.test.mjs',
    'tests_js/workspace_greenhouse_simulator.test.mjs',
    'tests_js/workspace_lever_simulator.test.mjs',
  ]) {
    console.log(`Running installed browser test ${test}`);
    const reporters = browserReporterArgs(process.env.JOB_BROWSER_TIMING_DIR, test);
    await run(process.execPath, ['--test', '--test-concurrency=1', ...reporters, test],
      installedEnvironment, false, packagedBrowserTimeout);
  }
  const marketplace = join(fixture, '.claude-plugin/marketplace.json');
  const manifest = JSON.parse(await readFile(marketplace, 'utf8')); manifest.plugins[0].source = './';
  await writeFile(marketplace, JSON.stringify(manifest));
  const claudeHome = join(temporary, 'claude'), codexHome = join(temporary, 'codex');
  await mkdir(claudeHome, { mode: 0o700 }); await mkdir(codexHome, { mode: 0o700 });
  await run('claude', ['plugin', 'marketplace', 'add', fixture], { CLAUDE_CONFIG_DIR: claudeHome });
  await run('claude', ['plugin', 'install', 'job-apply@neonwatty-plugins'], { CLAUDE_CONFIG_DIR: claudeHome });
  const claudeList = await run('claude', ['plugin', 'list', '--json'], { CLAUDE_CONFIG_DIR: claudeHome });
  assert.match(claudeList, /job-apply@neonwatty-plugins/);
  await run('codex', ['plugin', 'marketplace', 'add', fixture, '--json'], { CODEX_HOME: codexHome });
  await run('codex', ['plugin', 'add', 'job-apply@neonwatty-plugins', '--json'], { CODEX_HOME: codexHome });
  const installed = await installedCodex(codexHome, JSON.parse(await run('codex', ['plugin', 'list', '--json'], { CODEX_HOME: codexHome })), fixture);
  await run(process.execPath, ['scripts/smoke/native_activation.mjs', installed, temporary, sourceInstalls.claudeRoot]);
  console.log(JSON.stringify(await packagedTitleDiscoveryJourney({ codexRoot: installed, claudeConfigRoot: claudeHome,
    codexHost: 'available_unrun', claudeHost: 'available_unrun' })));
  console.log('Source-marketplace runtime and assembled-fixture install, cache upgrade, browser and restart checks passed');
} finally { await rm(temporary, { recursive: true, force: true }); }
