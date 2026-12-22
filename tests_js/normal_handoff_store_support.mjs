import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { chmod, cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { initializeJobsFixture, NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { loadPosixFlockProvider } from '../runtime/store/posix-flock.js';
import { resolvePackagedNativeLock } from '../runtime/package/native-lock-artifact.js';
import { stopOwnedTrackFixture } from './track_fixture_cleanup.mjs';
import { fromJSON, get, object, set } from '../runtime/contracts/workspace/values.js';
import { copyCritical, installedCodex } from '../scripts/smoke/artifacts.mjs';
import { spawnOwnedCompanion } from './workspace_next_process_support.mjs';
import { isolatedCompanionRoot } from './workspace_next_browser_support.mjs';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { exec, startNormalBrowser } from './normal_handoff_browser_support.mjs';
import { fictionalFacts, fictionalResume, fixtureCertificate, startNormalPortal } from './normal_handoff_portal_support.mjs';
import { leverFacts, leverResume } from './normal_handoff_lever_variant.mjs';

const source = resolve(fileURLToPath(new URL('../', import.meta.url)));
const nativeEnv = { ...process.env };
delete nativeEnv.JOB_APPLY_QA_RUNS_ROOT;
delete nativeEnv.JOB_APPLY_QA_TRACK_STORE;
delete nativeEnv.JOB_APPLY_STORE_DIR;
delete nativeEnv.JOB_APPLY_NORMAL_HANDOFF_FIXTURE;

export async function installNormalPackage(directory, { modelTransport = false, assembledOnly = false, companionRoot } = {}) {
  const marketplace = join(directory, 'marketplace'), home = join(directory, 'codex');
  await mkdir(home, { mode: 0o700 });
  await copyCritical(source, marketplace);
  const env = { ...nativeEnv, CODEX_HOME: home };
  let plugin = marketplace;
  if (!assembledOnly) {
    const index = join(marketplace, '.agents/plugins/marketplace.json');
    const manifest = JSON.parse(await readFile(index, 'utf8'));
    manifest.plugins.find(entry => entry.name === 'job-apply').source = { source: 'local', path: './' };
    await writeFile(index, JSON.stringify(manifest));
    const run = (...args) => exec('codex', args, { cwd: directory, env, timeout: 20000 });
    await run('plugin', 'marketplace', 'add', marketplace, '--json');
    await run('plugin', 'add', 'job-apply@neonwatty-plugins', '--json');
    const listing = JSON.parse((await run('plugin', 'list', '--json')).stdout);
    plugin = await realpath(await installedCodex(home, listing, marketplace));
  }
  const build = 'apps/companion/.next/standalone';
  if (companionRoot !== undefined) {
    // A prepared build must be complete. Never start another build inside a journey.
    await cp(join(companionRoot, build), join(plugin, build), { recursive: true });
  } else if (await lstat(join(source, build)).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))) {
    await cp(join(source, build), join(plugin, build), { recursive: true });
  } else {
    const isolated = await isolatedCompanionRoot(source);
    try {
      await exec('npm', ['run', 'companion:build'], { cwd: isolated.root, env, timeout: 90000 });
      await cp(join(isolated.root, build), join(plugin, build), { recursive: true });
    } finally { await isolated.cleanup(); }
  }
  if (modelTransport) {
    // Copy only the explicitly authorized model transport credential into the ephemeral home.
    await cp(join(process.env.CODEX_HOME ?? join(homedir(), '.codex'), 'auth.json'), join(home, 'auth.json'), {
      mode: constants.COPYFILE_EXCL, errorOnExist: true, force: false,
    });
    await chmod(join(home, 'auth.json'), 0o600);
  }
  return { plugin, home };
}

export async function normalHarness(directory, plugin, jobs,
  { headed = false, loopbackHttp = false, existingTab = false, browserless = false, labFault = '', greenhouseVariant = {}, platformFamily = 'greenhouse' } = {}) {
  const lease = await resolvePackagedNativeLock(plugin);
  const provider = loadPosixFlockProvider(lease);
  const root = join(directory, 'store'), binding = join(directory, 'normal'), lab = join(directory, 'lab');
  await mkdir(binding, { mode: 0o700 });
  await mkdir(lab, { mode: 0o700 });
  await initializeJobsFixture(root);
  const tls = loopbackHttp ? null : await fixtureCertificate(binding);
  const portal = await startNormalPortal(binding, tls, jobs, { existingTab, greenhouseVariant, platformFamily });
  const lever = platformFamily === 'lever';
  const { dev, ino } = await lstat(root, { bigint: true });
  await writeFile(join(binding, 'normal-handoff.json'), JSON.stringify({ version: lever ? 3 : 2, storeIdentity: `${dev}:${ino}`,
    origin: portal.origin, controlKey: portal.controlKey, certificate: tls?.cert.toString('utf8') ?? null,
    browser: existingTab ? 'retained' : 'isolated', ...(lever ? { platformFamily } : {}) }), { mode: 0o600 });
  const executable = join(plugin, 'apps/companion/command.mjs');
  const env = { ...nativeEnv, JOB_APPLY_NORMAL_HANDOFF_FIXTURE: binding, JOB_APPLY_STORE_DIR: root };
  const cli = async (surface, ...args) => JSON.parse((await exec(process.execPath, [executable, surface, '--root', root, ...args],
    { cwd: directory, env, timeout: 25000 })).stdout);
  let serial = 0;
  const file = async value => {
    const path = join(directory, 'packet-' + ++serial + '.json');
    await writeFile(path, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    return path;
  };
  let browser;
  try { if (!browserless) browser = await startNormalBrowser(tls, portal, { root, pluginRoot: plugin, cli, headed }); }
  catch (error) { await portal.close(); throw error; }
  const repo = new NativeJobsRepository(root, provider);
  let owner, settings, ownerUrl, labOpened = false;
  async function launchOwner() {
    owner = await spawnOwnedCompanion(plugin, root, ['--writer', 'native-fixture', '--native-lock', lease], {
      leaseArtifact: lease, env: { PATH: '', JOB_APPLY_QA_PERSISTENT_LAB_ROOT: lab, JOB_APPLY_NORMAL_HANDOFF_FIXTURE: binding,
        JOB_APPLY_QA_TRACK_PORTAL_FAULT: labFault },
    });
    const lines = createInterface({ input: owner.child.stdout });
    try {
      const startup = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Fictional Companion did not start')), 20000);
        lines.once('line', line => {
          clearTimeout(timer);
          try { resolve(JSON.parse(line)); } catch (error) { reject(error); }
        });
        owner.child.once('exit', () => { clearTimeout(timer); reject(Error('Fictional Companion exited')); });
      });
      ownerUrl = startup.url;
      return ownerUrl;
    } finally { lines.close(); }
  }
  async function launch() {
    settings = await browser.settingsPage(await launchOwner());
    await openSettings();
  }
  async function openSettings() {
    await clickCompanionNav(settings, 'Settings');
    await settings.getByRole('checkbox', { name: 'Normal Handoff Engineering', exact: true }).waitFor();
  }
  async function reloadSettings() {
    await settings.reload();
    await openSettings();
  }
  async function labRequest(action, body) {
    const url = new URL(ownerUrl);
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    const headers = { Authorization: 'Bearer ' + token };
    if (body) Object.assign(headers, { Origin: url.origin, 'Content-Type': 'application/json' });
    if (action === 'start' || action === 'start-track-auto') labOpened = true;
    const response = await fetch(url.origin + '/api/submission-lab' + (action ? '/' + action : ''), {
      headers, method: body ? 'POST' : 'GET', ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    assert.equal(response.ok, true, JSON.stringify(result));
    return result;
  }
  const toggle = () => settings.getByRole('switch', { name: 'Auto-submit', exact: true });
  async function setOptIn(enabled) {
    const control = toggle();
    if (await control.isChecked() === enabled) return;
    await Promise.all([settings.waitForResponse(response => response.url().endsWith('/set-track-auto') && response.ok()), control.click()]);
    await control.and(settings.locator(enabled ? ':checked' : ':not(:checked)')).waitFor();
  }
  async function setTrackSelected(name, selected) {
    const control = settings.getByRole('checkbox', { name, exact: true });
    if (await control.isChecked() === selected) return;
    await Promise.all([settings.waitForResponse(response => response.url().endsWith('/set-track-auto') && response.ok()), control.click()]);
    await control.and(settings.locator(selected ? ':checked' : ':not(:checked)')).waitFor();
  }
  const selectTrack = () => setTrackSelected('Normal Handoff Engineering', true);
  async function enableManualApproval() {
    await settings.getByRole('switch', { name: 'Submit after approval', exact: true }).click();
    await settings.getByText('Submit after approval is on.', { exact: true }).waitFor();
  }
  async function restart() {
    await settings?.context().close();
    await owner?.stop();
    await launch();
  }
  async function verifyAttention() {
    await clickCompanionNav(settings, 'Needs Attention');
    await settings.getByRole('button', { name: /Fictional Engineering Fictional Systems Engineer Verify submission status/ }).waitFor();
  }
  async function seed(assign) {
    const resumePath = join(directory, lever ? 'synthetic-resume.pdf' : 'fictional-resume.txt');
    await writeFile(resumePath, lever ? leverResume : fictionalResume, { mode: 0o600 });
    const resume = await cli('store', 'resume-import', '--path', resumePath, '--input', await file({ id: 'normal-resume', label: 'Fictional résumé' }));
    const draft = await cli('store', 'resume-facts-draft', '--resume-id', resume.id,
      '--expected-resume-revision', String(resume.revision), '--input', await file(lever ? leverFacts : fictionalFacts));
    const facts = await cli('store', 'resume-facts-confirm', '--resume-id', resume.id,
      '--expected-fact-revision', String(draft.revision), '--expected-content-revision', draft.contentRevision);
    const track = await cli('store', 'track-create', '--input', await file({ name: 'Normal Handoff Engineering' }));
    for (const id of jobs) {
      await cli('store', 'job-create', '--input', await file({ id, url: portal.origin + '/jobs/' + id,
        role: 'Fictional Systems Engineer', company: 'Fictional Engineering', ats: platformFamily }));
    }
    // Fixture-only seeding of membership. Ordinary intake, selection, and attempt are public-router calls.
    await repo.claimTransaction(async tx => {
      const records = object(get(tx.jobs, 'jobs'), 'jobs');
      for (const id of assign) set(object(get(records, id), 'job'), 'track',
        fromJSON({ id: track.id, decision: 'clear', revision: 1, reason: null }));
      await tx.saveJobs(tx.jobs);
    });
    const run = await cli('store', 'application-run-start', '--resume-id', resume.id, '--expected-resume-revision', String(resume.revision),
      '--expected-fact-revision', String(facts.revision), '--owner-confirmed', '--input', await file({ jobIds: jobs }));
    return { run, resume, facts, track };
  }
  async function dispose() {
    await owner?.stop();
    await browser?.close();
    await portal.close();
    if (labOpened) await stopOwnedTrackFixture(lab);
    const pidPath = join(root, '.job-apply-attempt.pid');
    try {
      const pid = Number(await readFile(pidPath, 'utf8'));
      if (Number.isSafeInteger(pid) && pid > 1) process.kill(pid, 'SIGTERM');
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error; }
    await rm(directory, { recursive: true, force: true });
  }
  return { browser, cli, env, root, file, portal, seed, launch, launchOwner, restart, setOptIn, selectTrack, setTrackSelected,
    enableManualApproval, toggle, verifyAttention, dispose,
    executable, binding, lab, labRequest, reloadSettings, provider };
}
