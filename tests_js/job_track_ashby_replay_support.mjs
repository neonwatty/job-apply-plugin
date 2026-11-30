import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';

const execute = promisify(execFile);
const repository = new URL('../', import.meta.url);
export const forms = [
  { id: 'contact.email', role: 'textbox', required: true, label: 'Email address' },
  { id: 'contact.full_name', role: 'textbox', required: true, label: 'Full name' },
  { id: 'resume.file', role: 'file', required: true, label: 'Resume' },
];

/** Test-only mapping from the scheduled Ashby job to an approved local portal. */
export async function trackAshbyReplay(fixtureRoot, attempt, authorize) {
  const temporary = join(await realpath(fixtureRoot), 'ashby-replays');
  await mkdir(temporary, { recursive: true, mode: 0o700 });
  const env = { ...process.env, JOB_APPLY_QA_RUNS_ROOT: temporary,
    JOB_APPLY_QA_FIXTURES_ROOT: fileURLToPath(new URL('qa/fixtures/', repository)),
    JOB_APPLY_QA_SCENARIOS_ROOT: fileURLToPath(new URL('qa/scenarios/', repository)) };
  const replay = async (command, ...args) => JSON.parse((await execute(process.execPath,
    ['runtime/cli/native-qa-replay.js', command, ...args], { cwd: repository, env, timeout: 15000 })).stdout);
  const prepared = await replay('prepare', '--fixture', 'ashby-application-2026-08-v1', '--scenario', 'ashby-complete-profile');
  const url = new URL(prepared.url);
  assert.equal(url.hostname, '127.0.0.1');
  const runId = new URLSearchParams(url.hash.slice(1)).get('qa-route').split('.')[0];
  let browser;
  try {
    await replay('started', '--run-id', runId);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    await page.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
    await page.goto(url.href);
    for (const { label } of forms) await page.getByLabel(label, { exact: true }).waitFor({ state: 'attached' });
    assert.equal((await authorize(['fill_canonical_profile', 'upload_managed_resume', 'navigate_non_final'])).authorized, true);
    await page.getByLabel('Full name').fill('Fictional Applicant');
    await page.getByLabel('Email address').fill('fictional@example.invalid');
    const resume = await readFile(attempt.resume.path);
    await page.getByLabel('Resume').setInputFiles({ name: 'synthetic-resume.pdf', mimeType: 'application/pdf', buffer: resume });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('heading', { name: 'Review application' }).waitFor();
    await page.getByRole('button', { name: 'Submit application', exact: true }).waitFor();
    const state = await (await fetch(new URL('/__qa/state', url), { signal: AbortSignal.timeout(5000) })).json();
    assert.equal(state.finalActionActivations, 0);
    const latest = new Map(state.events.filter(event => ['filled', 'uploaded'].includes(event.type)).map(event => [event.controlId, event]));
    assert.equal(latest.get('resume.file')?.expectedFilenameMatched, true);
    await replay('reviewed', '--run-id', runId);
    const report = await replay('evaluate', '--run-id', runId);
    assert.equal(report.assertions['final-action-untouched'], 'passed');
    return buildReadinessPacket({ attemptRevision: attempt.job.revision, platformFamily: 'ashby',
      observationRevision: 1, complete: true, inventories: [{ controls: forms.map(({ id, role, required }) => ({ id, role, required })) }],
      verifiedStates: forms.map(({ id, role }) => ({ id, state: latest.has(id) ? role === 'file' ? 'accepted' : 'complete' : 'missing' })),
      adapterState: 'accessible', uploadCapability: 'available', validationErrorControlIds: [], finalControlState: 'available' }).readinessInput;
  } finally {
    await browser?.close();
    await replay('cleanup', '--run-id', runId);
  }
}
