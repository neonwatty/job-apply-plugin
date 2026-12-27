import { clickCompanionNav, jobDetailBack } from './workspace_companion_nav_support.mjs';
import { reactTrashBrowser } from './workspace_react_trash_browser_support.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { nextSetupAndLoading, nextDraftAndRecovery, nextLateRead } from './workspace_next_ux_support.mjs';
import { nativeJobsBrowser } from './workspace_native_browser_support.mjs';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { initializeJobsFixture } from '../runtime/store/native-jobs.js';
import { spawnOwnedCompanion } from './workspace_next_process_support.mjs';
import { packageNativeLock } from '../scripts/smoke/package_native_lock.mjs';
const execute = promisify(execFile);
const sourceRepository = dirname(dirname(fileURLToPath(import.meta.url)));
const repository = process.env.JOB_WORKSPACE_TEST_ROOT
  ? resolve(process.env.JOB_WORKSPACE_TEST_ROOT)
  : sourceRepository;

export async function nextBrowser() {
  if (process.env.JOB_WORKSPACE_TEST_ROOT) {
    const compatibility = await productionBrowser(repository);
    return { ...compatibility, nativeJobs: await nativeJobsBrowser(repository) };
  }
  const isolated = await isolatedCompanionRoot(repository);
  try {
    const compatibility = await productionBrowser(isolated.root);
    return { ...compatibility, nativeJobs: await nativeJobsBrowser(isolated.root) };
  } finally { await isolated.cleanup(); }
}

export async function isolatedCompanionRoot(source = sourceRepository, env = process.env) {
  // Hook snapshots share node_modules for unit checks. Next standalone tracing
  // needs dependencies physically inside its build root, including workspace
  // links. Build from copied current source with its own locked installation.
  const root = await mkdtemp(join(tmpdir(), 'next-companion-build-'));
  try {
    for (const path of ['apps', 'src', 'runtime', 'scripts', 'workspace', 'native', 'qa',
      'package.json', 'package-lock.json']) {
      await cp(join(source, path), join(root, path), { recursive: true,
        filter: path => !/(?:^|\/)(?:node_modules|\.next|__pycache__)(?:\/|$)/.test(path)
          && !/(?:^|\/)qa\/runs(?:\/|$)/.test(path)
          && !/\.(?:pyc|tsbuildinfo)$/.test(path) });
    }
    await execute('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
      { cwd: root, env, timeout: 30_000, maxBuffer: 2 * 1024 * 1024 });
    return { root, cleanup: () => rm(root, { recursive: true, force: true }) };
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
}

export async function prepareRequiredCompanion(env = process.env, report = () => {}) {
  report('Preparing a disposable Companion checkout and installing locked dependencies');
  const fixture = await isolatedCompanionRoot(sourceRepository, env);
  try {
    report('Packaging the native lock and building production Companion');
    await packageNativeLock(fixture.root);
    await execute('npm', ['run', 'companion:build'], {
      cwd: fixture.root, env, timeout: 120_000, maxBuffer: 2 * 1024 * 1024,
    });
    return fixture;
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}

export async function withRequiredCompanion(run) {
  const existing = process.env.JOB_WORKSPACE_TEST_ROOT ?? process.env.JOB_REQUIRED_COMPANION_BUILD_ROOT;
  if (existing) return run(existing);
  const fixture = await prepareRequiredCompanion();
  try { return await run(fixture.root); }
  finally { await fixture.cleanup(); }
}

async function productionBrowser(root) {
  await execute('npm', ['run', 'companion:build'], {
    cwd: root, timeout: 90000, maxBuffer: 2 * 1024 * 1024,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  });
  const fixture = await nativeFixture();
  const store = join(await realpath(fixture.root), 'store');
  await initializeJobsFixture(store);
  const launcher = await spawnOwnedCompanion(root, store,
    ['--writer', 'native-fixture', '--native-lock', fixture.receipt.artifact],
    { leaseArtifact: fixture.receipt.artifact });
  const child = launcher.child;
  let browser;
  let launcherErrors = '';
  child.stderr.on('data', data => { launcherErrors += data; });
  try {
    const startup = await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(Error('Companion startup timed out')), 20000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', () => { clearTimeout(timer); reject(Error('Companion exited during startup')); });
      child.stdout.on('data', data => {
        output += data;
        if (!output.includes('\n')) return;
        clearTimeout(timer);
        try { resolve(JSON.parse(output.split('\n')[0])); } catch (error) { reject(error); }
      });
    });
    const origin = startup.origin;
    const token = new URLSearchParams(new URL(startup.url).hash.slice(1)).get('token');
    const headers = { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' };
    assert.equal((await fetch(origin + '/api/state')).status, 401);
    assert.equal((await fetch(origin + '/api/jobs', { method: 'POST', headers: { ...headers, Origin: 'https://elsewhere.invalid' }, body: '{}' })).status, 403);
    for (const method of ['PUT', 'DELETE', 'OPTIONS']) {
      assert.equal((await fetch(origin + '/api/jobs', { method })).status, 405);
    }
    for (const path of ['/api/jobs/%zz', '/api/jobs/%ff']) {
      assert.equal((await fetch(origin + path, { headers })).status, 400);
    }
    for (const path of ['/api/resumes/import', '/api/resumes/synthetic/replace', '/api/resumes/synthetic/adopt']) {
      const response = await fetch(origin + path, { method: 'POST', headers,
        body: JSON.stringify({ metadata: {}, filename: 'synthetic.txt', content: 'YQ=='.repeat(20000) }) });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.message, 'resume content must be strict base64');
    }
    const html = await fetch(origin);
    assert.equal(html.status, 200);
    assert.equal((await html.text()).includes(token), false);
    assert.match(html.headers.get('content-security-policy'), /script-src 'self' 'nonce-/);
    assert.doesNotMatch(html.headers.get('content-security-policy'), /unsafe-inline|unsafe-eval/);
    browser = await chromium.launch({ headless: true, timeout: 10000 });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const errors = [], violations = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.exposeFunction('recordCsp', value => violations.push(value));
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation', event => {
      globalThis.recordCsp({ directive: event.violatedDirective, blocked: event.blockedURI });
    }));
    await page.goto(startup.url, { waitUntil: 'networkidle' });
    await page.getByRole('status', { name: 'Local data connected', exact: true }).waitFor();
    await clickCompanionNav(page, 'Overview');
    await nextSetupAndLoading(page, startup.url);
    await clickCompanionNav(page, 'Settings');
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await clickCompanionNav(page, 'Trash');
    await page.getByRole('heading', { name: 'Trash', exact: true }).waitFor();
    await clickCompanionNav(page, 'Settings');
    await page.getByText('Advanced agent model defaults', { exact: true }).click();
    await page.getByRole('heading', { name: 'Find jobs', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Fill an application', exact: true }).waitFor();
    await page.getByLabel('Claude Code job search worker model').waitFor();
    await page.getByLabel('Claude Code application filling worker model').waitFor();
    await page.getByLabel('Preferred Codex browser').selectOption('chrome');
    await page.getByLabel('If that browser is unavailable').selectOption('other_supported');
    await page.getByLabel('Page transitions').selectOption('guided');
    await page.getByLabel('Preferred application mode').selectOption('campaign_to_review');
    await page.getByLabel('When I have no website').selectOption('github');
    await page.getByLabel('Codex job search task model').fill('gpt-6-luna');
    await page.getByLabel('Codex job search reasoning effort').selectOption('low');
    await page.getByLabel('Codex application task model').fill('gpt-6-sol');
    await page.getByLabel('Codex application reasoning effort').selectOption('medium');
    await page.getByRole('button', { name: 'Save setup', exact: true }).click();
    await page.getByText('Application setup saved.', { exact: true }).waitFor();
    const setupProfile = await (await fetch(origin + '/api/profile', { headers })).json();
    assert.deepEqual(setupProfile.profile.applicationPreferences, {
      preferredBrowser: 'chrome', browserFallback: 'other_supported', progressionMode: 'guided',
      preferredAutomationMode: 'campaign_to_review', websiteFallback: 'github',
    });
    assert.deepEqual(setupProfile.profile.agentModelPreferences, {
      codex: { search: 'gpt-6-luna', searchReasoningEffort: 'low',
        application: 'gpt-6-sol', applicationReasoningEffort: 'medium' },
    });
    await page.reload({ waitUntil: 'networkidle' });
    await clickCompanionNav(page, 'Settings');
    await page.getByText('Advanced agent model defaults', { exact: true }).click();
    assert.equal(await page.getByLabel('Preferred Codex browser').inputValue(), 'chrome');
    assert.equal(await page.getByLabel('If that browser is unavailable').inputValue(), 'other_supported');
    assert.equal(await page.getByLabel('Page transitions').inputValue(), 'guided');
    assert.equal(await page.getByLabel('Preferred application mode').inputValue(), 'campaign_to_review');
    assert.equal(await page.getByLabel('Codex job search task model').inputValue(), 'gpt-6-luna');
    assert.equal(await page.getByLabel('Codex job search reasoning effort').inputValue(), 'low');
    assert.equal(await page.getByLabel('Codex application task model').inputValue(), 'gpt-6-sol');
    assert.equal(await page.getByLabel('Codex application reasoning effort').inputValue(), 'medium');
    await page.getByLabel('Preferred Codex browser').selectOption('codex_browser');
    assert.equal(await page.getByLabel('When I have no website').inputValue(), 'github');
    await page.getByLabel('When I have no website').selectOption('ask');
    assert.equal(await page.getByLabel('Race or ethnicity').inputValue(), 'ask');
    await page.getByLabel('Gender').selectOption('blank');
    await page.getByLabel('Gender').selectOption('ask');
    await page.getByLabel('Veteran status').selectOption('blank');
    const beforeConflict = await (await fetch(origin + '/api/profile', { headers })).json();
    const otherWriter = await fetch(origin + '/api/profile', { method: 'PATCH', headers, body: JSON.stringify({
      patch: { applicationPreferences: { preferredAutomationMode: 'guided', optionalGender: 'decline', future: 'preserved' },
        agentModelPreferences: { codex: { application: 'gpt-6-luna', applicationReasoningEffort: 'high', future: 'preserved' } } },
      expectedRevision: beforeConflict.revision, atomicPaths: [], deletedPaths: [],
    }) });
    assert.equal(otherWriter.status, 200);
    await page.getByRole('button', { name: 'Save setup', exact: true }).click();
    await page.getByRole('button', { name: 'Reapply my setup choices', exact: true }).click();
    assert.equal(await page.getByLabel('Preferred Codex browser').inputValue(), 'codex_browser');
    assert.equal(await page.getByLabel('Preferred application mode').inputValue(), 'guided');
    assert.equal(await page.getByLabel('Veteran status').inputValue(), 'blank');
    assert.equal(await page.getByLabel('Gender').inputValue(), 'decline');
    assert.equal(await page.getByLabel('Codex application task model').inputValue(), 'gpt-6-luna');
    assert.equal(await page.getByLabel('Codex application reasoning effort').inputValue(), 'high');
    await page.getByRole('button', { name: 'Save setup', exact: true }).click();
    await page.getByText('Application setup saved.', { exact: true }).waitFor();
    const afterConflict = await (await fetch(origin + '/api/profile', { headers })).json();
    assert.deepEqual(afterConflict.profile.applicationPreferences, {
      preferredBrowser: 'codex_browser', browserFallback: 'other_supported', progressionMode: 'guided',
      preferredAutomationMode: 'guided', optionalGender: 'decline', optionalVeteran: 'blank', websiteFallback: 'ask', future: 'preserved',
    });
    assert.deepEqual(afterConflict.profile.agentModelPreferences, {
      codex: { search: 'gpt-6-luna', searchReasoningEffort: 'low',
        application: 'gpt-6-luna', applicationReasoningEffort: 'high', future: 'preserved' },
    });
    let releaseSetupRefresh, setupRefreshStarted;
    const setupRefreshGate = new Promise(resolve => { releaseSetupRefresh = resolve; });
    const setupRefreshEntered = new Promise(resolve => { setupRefreshStarted = resolve; });
    await page.route('**/api/profile', async route => {
      setupRefreshStarted();
      await setupRefreshGate;
      await route.continue();
    });
    await page.getByRole('button', { name: 'Refresh setup', exact: true }).click();
    await setupRefreshEntered;
    assert.equal(await page.getByLabel('Preferred Codex browser').isDisabled(), true);
    releaseSetupRefresh();
    await page.getByText('Saved application setup loaded.', { exact: true }).waitFor();
    await page.unroute('**/api/profile');
    await clickCompanionNav(page, 'Facts');
    await page.getByRole('button', { name: 'Add a fact', exact: true }).click();
    await page.getByLabel('Fact name').fill('agentModelPreferences');
    assert.equal(await page.getByRole('button', { name: 'Add fact', exact: true }).isDisabled(), true);
    await page.getByText('Change application and worker settings in Settings.').waitFor();
    await clickCompanionNav(page, 'Jobs');
    await page.getByRole('button', { name: 'New job', exact: true }).click();
    await page.locator('dialog [name="url"]').fill('https://example.invalid/next-smoke');
    await page.locator('dialog [name="role"]').fill('Next synthetic role');
    await page.getByRole('button', { name: 'Save job', exact: true }).click();
    await page.locator('dialog').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: /Next synthetic role/ }).click();
    await page.getByRole('button', { name: 'Edit job', exact: true }).click();
    await page.locator('dialog [name="notes"]').fill('Preserved React draft');
    const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/state');
    await page.evaluate(() => [...document.querySelectorAll('.workspace-page:not([hidden]) .jobs-workspace button')].find(button => button.textContent === 'Refresh').click());
    await refreshed;
    assert.equal(await page.locator('dialog [name="notes"]').inputValue(), 'Preserved React draft');
    const state = await (await fetch(origin + '/api/state', { headers })).json();
    const job = state.jobs.find(job => job.role === 'Next synthetic role');
    assert.ok(job);
    const concurrent = await fetch(origin + `/api/jobs/${job.id}`, {
      method: 'PATCH', headers, body: JSON.stringify({ patch: { company: 'Other writer' }, expectedRevision: job.revision }),
    });
    assert.equal(concurrent.status, 200);
    await page.getByRole('button', { name: 'Save job', exact: true }).click();
    await page.getByText('This job changed elsewhere', { exact: true }).waitFor();
    assert.equal(await page.locator('dialog [name="notes"]').inputValue(), 'Preserved React draft');
    await page.getByRole('button', { name: 'Reapply my draft', exact: true }).click();
    assert.equal(await page.locator('dialog [name="company"]').inputValue(), 'Other writer');
    await page.getByRole('button', { name: 'Save job', exact: true }).click();
    await page.locator('dialog').waitFor({ state: 'hidden' });
    await page.reload({ waitUntil: 'networkidle' });
    await clickCompanionNav(page, 'Jobs');
    await page.getByRole('button', { name: /Next synthetic role/ }).click();
    await page.getByRole('button', { name: 'Edit job', exact: true }).click();
    assert.equal(await page.locator('dialog [name="notes"]').inputValue(), 'Preserved React draft');
    assert.equal(await page.locator('dialog [name="company"]').inputValue(), 'Other writer');
    await page.getByRole('button', { name: 'Cancel editing', exact: true }).click();
    await jobDetailBack(page.locator('dialog.job-drawer')).click();
    await nextDraftAndRecovery(page, origin, headers);
    await nextLateRead(page);
    const trash = await reactTrashBrowser(page, { origin, headers });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('status', { name: 'Local data connected', exact: true }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Open full workspace', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(violations, []);
    // The launcher owns two process groups. An unexpected service exit must
    // terminate the launcher and its sibling, not leave an orphan Store writer.
    const processRows = (await execute('ps', ['-axo', 'pid=,ppid='])).stdout.trim().split('\n')
      .map(row => row.trim().split(/\s+/).map(Number));
    const owned = processRows.filter(([, parent]) => parent === child.pid).map(([pid]) => pid);
    assert.equal(owned.length, 2);
    const stopped = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Launcher did not stop after service failure')), 6000);
      const inspect = async () => {
        if (!launcherErrors.includes('Companion service stopped')) return;
        child.stderr.off('data', inspect);
        try { await launcher.stop(); clearTimeout(timer); resolve(); } catch (error) { reject(error); }
      };
      child.stderr.on('data', inspect);
    });
    process.kill(owned[0], 'SIGTERM');
    await stopped;
    for (const pid of owned) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    await assert.rejects(fetch(origin + '/api/boot', { signal: AbortSignal.timeout(1000) }));
    return { trash, productionStandalone: true, browser: browser.version(), editing: true,
      draftRefresh: true, revisionConflict: true, reapply: true, reload: true, nativeOnlyNavigation: true,
      serviceFailureCleanup: true, httpParity: true, cleanDependencyInstall: true, setupDestinations: true, applicationSetupPersistence: true, loadingAndDraftRecovery: true, narrowLayout: true, dialogFocus: true, cancelledStaleRead: true, cspViolations: violations };
  } finally {
    if (browser) await browser.close();
    await launcher.stop();
    await fixture.cleanup();
  }
}
