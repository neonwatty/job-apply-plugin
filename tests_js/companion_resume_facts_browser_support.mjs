import assert from 'node:assert/strict';
import { get, int, object, parse, string } from '../runtime/contracts/workspace/values.js';

const index = '/api/resume-facts';

function nextRequest(page, method, path) {
  return page.waitForRequest(item => item.method() === method
    && new URL(item.url()).pathname === path, { timeout: 30_000 });
}

async function checkedResponse(request) {
  const method = request.method(), path = new URL(request.url()).pathname;
  const response = await request.response();
  assert.ok(response, `${method} ${path} failed before a response`);
  assert.equal(response.status(), 200, `${method} ${path} returned ${response.status()}`);
  assert.equal(await response.finished(), null);
  return response;
}

// Companion allows 30s per request. Arm each listener when its predecessor
// starts, before that response can trigger the next fetch.
async function refreshedFacts(page, path) {
  const list = await nextRequest(page, 'GET', index);
  const [, detail] = await Promise.all([
    checkedResponse(list),
    nextRequest(page, 'GET', path).then(checkedResponse),
  ]);
  return detail;
}

async function writtenFacts(page, path, confirm) {
  const write = await nextRequest(page, 'POST', confirm ? path + '/confirm' : path);
  return Promise.all([checkedResponse(write), refreshedFacts(page, path)]);
}

export async function refreshResumeFacts(page, resumeId, name) {
  // Reapplying metadata and accepting a draft reload both refetch the facts.
  await Promise.all([
    refreshedFacts(page, `${index}/${encodeURIComponent(resumeId)}`),
    page.getByRole('button', { name, exact: true }).click(),
  ]);
}

export async function saveResumeFacts(page, resumeId, revision, state) {
  const path = `${index}/${encodeURIComponent(resumeId)}`;
  const confirm = state === 'confirmed';
  const name = confirm ? 'Confirm facts for this resume' : 'Save edits as draft';
  // The notice follows the write and both reads. The same text appears on successive saves.
  const [responses] = await Promise.all([
    writtenFacts(page, path, confirm),
    page.getByRole('button', { name, exact: true }).click(),
  ]);
  for (const response of responses) {
    const record = object(parse(await response.text()), 'resume facts');
    assert.equal(string(get(record, 'resumeId')), resumeId);
    assert.equal(int(get(record, 'revision')), BigInt(revision));
    assert.equal(string(get(record, 'state')), state);
    assert.equal(get(record, 'current'), true);
  }
  const panel = page.locator('.resume-facts-panel');
  await panel.getByText(`Revision ${revision}`, { exact: true }).waitFor();
  const notice = confirm ? 'These facts are confirmed for this resume.'
    : 'Fact edits saved as a new draft. Review and confirm it before application use.';
  await panel.getByText(notice, { exact: true }).waitFor();
}
