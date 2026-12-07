import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function portalJournal(lab, run) {
  try {
    return JSON.parse(await readFile(join(lab, run.runId, 'track-portal-journal.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { attachment: null, requests: 0, accepted: null };
  }
}

export async function verifyPortalRun(lab, run) {
  const { shutdownToken } = JSON.parse(await readFile(join(lab, run.runId, 'run.json'), 'utf8'));
  const response = await fetch(run.url + '/__qa/track-auto/verify', {
    method: 'POST', headers: { 'X-QA-Run-Token': shutdownToken }, redirect: 'error',
  });
  assert.equal(response.status, 200);
  return response.json();
}

export async function standaloneFictionalReview(page, command, lab, jobId, { approve = true } = {}) {
  const run = await command('prepare', '--fixture', 'greenhouse-single-page-2026-08-v1',
    '--scenario', 'greenhouse-complete-profile', '--mode', 'submit_after_approval', '--job', jobId);
  try {
    await command('started', '--run-id', run.runId);
    await page.goto(run.url);
    await page.getByLabel('First name', { exact: true }).fill('Avery');
    await page.getByLabel('Last name', { exact: true }).fill('Replay');
    await page.getByLabel('Email address').fill('avery.replay@example.com');
    await page.getByLabel('Phone country').selectOption('United States +1');
    await page.getByLabel('Phone number').fill('602-555-0142');
    await page.getByLabel('City').selectOption('Phoenix, Arizona, United States');
    await page.getByLabel('Resume', { exact: true }).setInputFiles(join(lab, run.runId, 'synthetic-resume.pdf'));
    await page.getByLabel('LinkedIn profile').fill('https://example.com/synthetic-linkedin');
    await page.getByLabel('Will you require employment visa sponsorship?').selectOption('No');
    await page.getByLabel('Have you previously worked for this company or an affiliate?').selectOption('No');
    await page.getByLabel('How did you hear about this opportunity?').selectOption('Other');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('heading', { name: 'Review application', exact: true }).waitFor();
    await command('reviewed', '--run-id', run.runId);
    const { reviewRevision } = await command('submission-preview', '--run-id', run.runId);
    if (approve) await command('submission-approve', '--run-id', run.runId, '--review', reviewRevision, '--owner-confirmed');
    return { ...run, reviewRevision };
  } catch (error) {
    await command('cleanup', '--run-id', run.runId);
    throw error;
  }
}
