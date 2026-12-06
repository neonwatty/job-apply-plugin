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
