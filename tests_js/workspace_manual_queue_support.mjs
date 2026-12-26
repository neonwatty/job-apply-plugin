import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { cli, setup, plain, read } from './workspace_native_claims_support.mjs';
import { spawnOwnedCompanion } from './workspace_next_process_support.mjs';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';
import { fromJSON } from '../runtime/contracts/workspace/values.js';
import { AttemptAuthority } from '../runtime/cli/attempt-authority.js';
import { ApplicationAuthorityService } from '../runtime/workspace-core/application-authority.js';
import { ClaimsService } from '../runtime/workspace-core/claims.js';

async function launch(buildRoot, root, fixture, page) {
  const lock = fixture.receipt.artifact;
  const launcher = await spawnOwnedCompanion(buildRoot, root,
    ['--writer', 'native-fixture', '--native-lock', lock], { leaseArtifact: lock });
  const lines = createInterface({ input: launcher.child.stdout });
  try {
    const [line] = await once(lines, 'line', { signal: AbortSignal.timeout(30000) });
    await page.goto(JSON.parse(line).url);
    await clickCompanionNav(page, 'Needs Attention');
    return launcher;
  } catch (error) {
    await launcher.stop();
    throw error;
  } finally {
    lines.close();
  }
}

const interrupts = { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
  providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false };

async function observeReview(page, attemptRevision) {
  const controls = await page.locator('form input, form textarea, form select').evaluateAll(fields =>
    fields.map(field => ({ id: field.id, role: field.type === 'file' ? 'file' : 'textbox', required: field.required })));
  const submit = page.getByRole('button', { name: 'Submit' });
  const uploaded = await page.locator('#resume').evaluate(input => input.files[0]?.text());
  const errors = await page.locator('form :invalid').evaluateAll(fields => fields.map(field => field.id));
  const result = buildReadinessPacket({
    attemptRevision, platformFamily: 'greenhouse', observationRevision: 1, complete: true, inventories: [{ controls }],
    verifiedStates: [
      { id: 'note', state: await page.locator('#note').inputValue() === 'Synthetic draft' ? 'complete' : 'missing' },
      { id: 'resume', state: uploaded === 'PRIVATE-RESUME' ? 'accepted' : 'missing' },
    ],
    adapterState: 'accessible', uploadCapability: 'available', validationErrorControlIds: errors,
    finalControlState: await submit.isVisible() && await submit.isEnabled() ? 'available' : 'unavailable',
  });
  assert.equal(result.readiness.status, 'ready');
  return result.readinessInput;
}

async function prepare(next, repository, page) {
  const claims = new ClaimsService(repository);
  const broker = new AttemptAuthority(claims, {}, new ApplicationAuthorityService(repository));
  try {
    const { attempt } = plain(await broker.acquire(fromJSON({ command: 'start', id: next.jobId,
      owner: 'campaign fixture', expectedRevision: next.revision })));
    assert.equal(attempt.job.url, page.url());
    const evaluate = async (operations, flags = {}) => {
      const evaluation = { destinationUrl: page.url(), operations, answerRefs: [], sensitiveAnswerRefs: [],
        interrupts: { ...interrupts, ...flags } };
      const { response } = await broker.dispatch(fromJSON({ command: 'authority-evaluate', evaluation }));
      return plain(response).decision;
    };
    const challenge = page.getByText('Complete CAPTCHA');
    assert.equal(await challenge.isVisible(), false);
    assert.equal((await evaluate(['fill_canonical_profile', 'upload_managed_resume'])).authorized, true);
    await page.locator('textarea').fill('Synthetic draft');
    await page.locator('input').setInputFiles(attempt.resume.path);
    const blocked = await challenge.isVisible();
    if (blocked) {
      const decision = await evaluate(['solve_captcha'], { captcha: true });
      assert.equal(decision.authorized, false);
      assert.equal(decision.reasonCode, 'captcha');
      for (const key of ['emailVerification', 'mfa', 'providerLegalConsent', 'missingOrUncertainData']) {
        assert.equal((await evaluate(['navigate_non_final'], { [key]: true })).authorized, false);
      }
      await broker.dispatch(fromJSON({ command: 'progress', session: { status: 'active', handoffChecklist: ['required_question'] } }));
    } else {
      assert.equal((await evaluate(['submit'], { finalAction: true })).authorized, false);
      assert.equal(await page.getByText('Review').isVisible(), true);
    }
    const session = blocked ? { status: 'active', blockers: [{ type: 'browser_handoff', code: 'captcha-required' }] }
      : { status: 'review', readinessInput: await observeReview(page, attempt.job.revision) };
    const status = blocked ? 'needs_info' : 'awaiting_review';
    const result = await broker.dispatch(fromJSON({ command: 'handoff', session, status }));
    assert.equal(result.complete, true);
    assert.equal(plain(result.response).status, status);
    assert.equal(plain(await claims.status()).claim, null);
  } finally {
    await broker.close();
  }
}

export async function verifyManualQueue(buildRoot) {
  const fixture = await nativeFixture();
  let browser, launcher;
  try {
    const { root, repository } = await setup(fixture, 'manual-queue');
    const call = (command, args = [], data) => cli(fixture, root, command, args, data);
    await call('profile-patch', ['--expected-revision', '1', '--source', 'user'], { applicationPreferences: {
      allowCaptcha: true, requireManualSignIn: false, approvedGoogleAccounts: ['fixture@example.invalid'],
      allowGoogleSignIn: true, shareGoogleProfile: true, createJobAccounts: true, allowGmailCodes: true,
    } });
    const claims = new ClaimsService(repository);
    for (const id of ['job', 'other']) await claims.select(id, 1n, true);
    await call('application-authority-set', ['--expected-revision', '0'], { mode: 'campaign_to_review',
      runId: 'run-fixture', jobIds: ['other', 'job'], durationMinutes: 60, sensitiveAnswerRefs: [] });
    const signIn = await call('application-sign-in-status', ['--id', 'job', '--expected-revision', '2']);
    assert.equal(signIn.allowExistingGoogleSignIn || signIn.allowSignup || signIn.allowGmailCodes, false);

    browser = await chromium.launch({ headless: true });
    const companion = await browser.newPage();
    companion.setDefaultTimeout(12000);
    const guided = await setup(fixture, 'guided-before-claim');
    await cli(fixture, guided.root, 'application-sign-in-park',
      ['--id', 'job', '--expected-revision', '1', '--reason', 'captcha']);
    const ownerView = await browser.newPage();
    ownerView.setDefaultTimeout(12000);
    launcher = await launch(buildRoot, guided.root, fixture, ownerView);
    await ownerView.getByText('Complete the CAPTCHA on the job site.', { exact: true }).waitFor();
    await ownerView.getByText(/Keep any draft and attachments in the original tab/).waitFor();
    await cli(fixture, guided.root, 'application-sign-in-park',
      ['--id', 'job', '--expected-revision', '2', '--reason', 'identity']);
    await ownerView.getByRole('button', { name: 'Refresh attention' }).click();
    await ownerView.getByText(/If the account is wrong or unclear/).waitFor();
    assert.match(await ownerView.locator('#focus-decision').innerText(), /sign in to the intended account there/);
    assert.doesNotMatch(await ownerView.locator('#focus-decision').innerText(), /CAPTCHA|@/);
    await launcher.stop();
    await ownerView.close();
    const portal = await browser.newContext();
    const requests = [];
    await portal.route('**/*', route => {
      const path = new URL(route.request().url()).pathname;
      requests.push(path);
      if (!['/job', '/other'].includes(path)) return route.abort();
      const action = path === '/job' ? '<button>Complete CAPTCHA</button>' : '<p>Review</p><button>Submit</button>';
      return route.fulfill({ contentType: 'text/html', body:
        '<form action="/unexpected"><textarea id="note" required></textarea>' +
        '<input id="resume" required type="file" onchange="this.nextElementSibling.hidden=false">' +
        '<div hidden>' + action + '</div></form>' });
    });
    const progress = () => call('application-authority-progress');
    const drafts = [];
    launcher = await launch(buildRoot, root, fixture, companion);
    for (const id of ['job', 'other']) {
      const state = await progress();
      assert.equal(state.status, 'active');
      assert.equal(state.nextJob.jobId, id);
      const page = await portal.newPage();
      await page.goto('https://example.invalid/' + id);
      await prepare(state.nextJob, repository, page);
      drafts.push(page);
      if (id === 'job') {
        const prior = launcher.child.pid;
        await launcher.stop();
        launcher = await launch(buildRoot, root, fixture, companion);
        assert.notEqual(launcher.child.pid, prior);
        await companion.getByText('Complete CAPTCHA · Answer required question', { exact: true }).waitFor();
        await companion.getByText(/Ask the agent to recheck the browser profile, account, posting and draft/).waitFor();
        assert.equal((await progress()).counts.needsAttention, 1);
      }
    }
    const end = await progress();
    assert.deepEqual(end.counts, { ready: 0, inProgress: 0, needsAttention: 1, awaitingReview: 1, unavailable: 0 });
    assert.equal(end.nextJob, null);
    assert.equal((await progress()).nextJob, null);
    assert.equal((await read(root, 'sessions/job.json')).browserHandoff.reasonCode, 'captcha-required');
    assert.equal((await read(root, 'sessions/other.json')).readiness.status, 'ready');
    await companion.getByRole('button', { name: 'Refresh attention' }).click();
    await companion.getByRole('button', { name: /Awaiting your review/ }).waitFor();
    for (const page of drafts) {
      assert.equal(await page.locator('textarea').inputValue(), 'Synthetic draft');
      assert.equal(await page.locator('input').evaluate(input => input.files[0].text()), 'PRIVATE-RESUME');
    }
    assert.deepEqual(requests, ['/job', '/other']);
    return { ...end.counts, retainedDrafts: drafts.length, authenticationActions: 0, submissions: 0 };
  } finally {
    await browser?.close();
    await launcher?.stop();
    await fixture.cleanup();
  }
}
