import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { parkedReminder, recoverySteps } from '../runtime/contracts/workspace/sign-in-actions.js';
import { fromJSON, text } from '../runtime/contracts/workspace/values.js';
import { ApplicationAuthorityService } from '../runtime/workspace-core/application-authority.js';
import { ApplicationRunsService } from '../runtime/workspace-core/application-runs.js';
import { applicationSignInStatus } from '../runtime/workspace-core/application-sign-in.js';
import { signInDecision } from '../runtime/workspace-core/sign-in-decision.js';
import { JobTracksService } from '../runtime/workspace-core/job-tracks.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { cli, plain, read, setup, snapshot, write } from './workspace_native_claims_support.mjs';

const site = 'https://example.invalid';
const account = 'owner@example.invalid';
const secondary = 'second@example.invalid';
const grant = {
  approvedGoogleAccounts: [account, secondary], allowGoogleSignIn: true, shareGoogleProfile: true,
  requireManualSignIn: false,
};
const observed = {
  host: 'codex', browser: 'chrome', browserProfile: 'matched', draftVerified: true, risk: 'none',
  site, returnVerified: true, postingVerified: true, postingUrl: site + '/job',
};
const google = {
  ...observed, provider: 'https://accounts.google.com', scope: 'basic', signup: false,
  agentTabs: 1, opensTab: false, attempts: 0, account, intendedAccount: account,
  accounts: ['unrelated@example.invalid', account],
};
const existing = { ...observed, stage: 'readiness', session: 'signed_in', account, intendedAccount: account };
const publicForm = { ...observed, stage: 'readiness', session: 'accountless' };
const returned = { ...google, stage: 'return', gateGone: true };

async function store(t, preferences = {}, individual = true) {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { repository, root, claims } = await setup(fixture, 'readiness');
  if (individual) await new ApplicationRunsService(repository).update('run-fixture', 1n, fromJSON({ jobIds: ['job'] }));
  const profile = new ProfileService(repository);
  const patch = async changes => {
    const { revision } = plain(await profile.inspect());
    return plain(await profile.patch(fromJSON({ applicationPreferences: changes }), BigInt(revision), 'user')).revision;
  };
  const profileRevision = await patch({ preferredBrowser: 'chrome', browserFallback: 'ask', ...preferences });
  const check = async (event, revision = 1n) => plain(await applicationSignInStatus(repository, 'job', revision,
    fromJSON({ profileRevision, ...event })));
  const status = async () => plain(await applicationSignInStatus(repository, 'job', 1n));
  return { root, claims, repository, check, patch, status, fixture, profileRevision };
}

function parked(decision, reason) {
  assert.equal(decision.action, 'park');
  assert.equal(decision.reason, reason);
  assert.ok(decision.next);
  assert.doesNotMatch(JSON.stringify(decision), /@|example\.invalid|private/i);
}

test('accountless forms require the intended browser profile without requiring a site account', async t => {
  const { check, root } = await store(t);
  const before = await snapshot(root);
  for (const browserProfile of ['unknown', 'wrong', undefined, 'private-name', false]) {
    const result = await check({ ...publicForm, browserProfile });
    parked(result, 'profile');
    assert.equal(result.browserProfile, browserProfile === 'wrong' ? 'wrong' : 'unknown');
    assert.equal(result.next, recoverySteps.profile);
  }
  assert.deepEqual(await check(publicForm), { action: 'ready', browser: 'chrome', browserProfile: 'matched' });
  assert.deepEqual(await snapshot(root), before);
});

test('legacy profile reminders show conditional sign-in guidance only at the parked revision', () => {
  const legacy = 'Application paused (revision 2). Open the intended browser profile, sign in there yourself and check again.';
  assert.equal(parkedReminder(legacy, 2n), 'Open the intended browser profile. Sign in only if the site requires it, then check again.');
  assert.equal(parkedReminder(legacy, 3n), undefined);
  assert.equal(parkedReminder(legacy + '\nPrivate notes', 2n), undefined);
});

test('readiness uses current browser observations, explicit choice and fallback without disclosing identity', async t => {
  const { root, fixture, check, patch, status, profileRevision } = await store(t);
  const before = await snapshot(root);
  const policy = await status();
  assert.equal(policy.allowExistingGoogleSignIn, false);
  assert.equal(policy.browserProfile, undefined);
  const initial = await cli(fixture, root, 'application-sign-in-check',
    ['--id', 'job', '--expected-revision', '1'], { ...existing, profileRevision });
  assert.deepEqual(initial, { action: 'ready', browser: 'chrome', browserProfile: 'matched' });
  const alternate = { ...existing, browser: 'codex_browser' };
  parked(await check(alternate), 'browser');
  parked(await check({ ...alternate, preferredUnavailable: true }), 'browser');
  const explicit = { ...alternate, requestedBrowser: 'codex_browser' };
  assert.equal((await check(explicit)).action, 'ready');
  assert.equal((await check({ ...explicit, preferredUnavailable: true })).action, 'ready');
  assert.equal((await check({ ...existing, host: 'claude' })).action, 'ready');
  parked(await check({ ...alternate, host: 'claude', requestedBrowser: 'codex_browser' }), 'browser');
  for (const fields of [
    { host: undefined }, { host: 'other' }, { browser: 'unavailable' }, { browser: undefined },
    { browser: 'private-browser' }, { requestedBrowser: 'private-browser' },
    { preferredUnavailable: 'yes' }, { preferredUnavailable: true }, { requestedBrowser: 'codex_browser' },
  ]) parked(await check({ ...existing, ...fields }), 'browser');
  for (const browserProfile of [undefined, 'wrong', 'unknown', 'private-name', false]) {
    const result = await check({ ...existing, browserProfile });
    parked(result, 'profile');
    assert.equal(result.browserProfile, browserProfile === 'wrong' ? 'wrong' : 'unknown');
  }
  parked(await check({ ...publicForm, account }), 'identity');
  parked(await check({ ...publicForm, session: 'login_required' }), 'login');
  parked(await check({ ...publicForm, session: 'unknown' }), 'identity');
  parked(await check({ ...publicForm, draftVerified: false }), 'draft');
  parked(await check({ ...publicForm, signedInVerified: true }), 'identity');
  parked(await check({ ...existing, gateGone: false }), 'identity');
  parked(await check({ ...existing, accounts: [account, secondary] }), 'identity');
  const wrongSite = await check({ ...existing, site: 'https://private.invalid' });
  parked(wrongSite, 'destination');
  assert.equal(wrongSite.browserProfile, 'matched');
  assert.equal(wrongSite.browser, 'chrome');
  assert.deepEqual(await snapshot(root), before);
  const updated = await patch({ browserFallback: 'other_supported' });
  parked(await check(existing), 'permission');
  const fallback = { ...alternate, profileRevision: updated, preferredUnavailable: true };
  assert.equal((await check(fallback)).action, 'ready');
  parked(await check({ ...fallback, preferredUnavailable: false }), 'browser');
  parked(await check({ ...fallback, draftVerified: false }), 'draft');
  const changed = await patch({ preferredBrowser: 'codex_browser' });
  assert.equal((await check({ ...existing, profileRevision: changed, host: 'claude' })).action, 'ready');
  assert.equal((await check({ ...existing, profileRevision: changed, preferredUnavailable: true })).action, 'ready');
});

test('wrong existing and silently selected identities stop before writes and retain the same fictional draft', async t => {
  const { check, root, repository } = await store(t, grant);
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', route => route.request().url() === observed.postingUrl
    ? route.fulfill({ contentType: 'text/html', body: `
      <h1>Synthetic Engineer</h1><output></output><textarea>Prior draft</textarea>
      <input type="file"><input aria-label="Applicant"><span>0</span>
      <script>
        for (const name of ['input','change']) document.querySelector('[aria-label]').addEventListener(name,
          () => document.querySelector('span').textContent++);
      </script>` })
    : route.abort());
  await page.goto(observed.postingUrl);
  const attachment = page.locator('input[type="file"]');
  await attachment.setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('preserved') });
  const inspect = async (stage, visible, revision) => {
    await page.locator('output').evaluate((element, value) => { element.textContent = value; }, visible);
    const observedAddress = await page.locator('output').textContent();
    return check({
      ...stage, account: observedAddress, postingUrl: page.url(),
      postingVerified: await page.getByText('Synthetic Engineer').isVisible(),
      draftVerified: await page.locator('textarea').inputValue() === 'Prior draft'
        && await attachment.evaluate(element => element.files[0].text()) === 'preserved',
    }, revision);
  };
  const before = await snapshot(root);
  for (const stage of [existing, { ...returned, accounts: undefined }]) {
    for (const value of [secondary, 'o***@example.invalid', 'owner…@example.invalid', 'o...@example.invalid', '', 'one or two']) {
      parked(await inspect(stage, value, 1n), 'identity');
    }
  }
  assert.deepEqual(await snapshot(root), before);
  const blocked = plain(await applicationSignInStatus(repository, 'job', 1n, undefined, 'identity'));
  assert.equal(blocked.claim, null);
  const retained = await snapshot(root);
  assert.equal((await inspect(existing, account, 2n)).action, 'ready');
  assert.equal((await inspect({ ...returned, accounts: undefined }, account, 2n)).action, 'resume');
  assert.deepEqual(await snapshot(root), retained);
  assert.equal((await read(root, 'jobs.json')).jobs.job.status, 'needs_info');
  assert.equal(await page.getByLabel('Applicant').inputValue(), '');
  assert.equal(await page.locator('span').textContent(), '0');
  assert.equal(await page.locator('textarea').inputValue(), 'Prior draft');
  assert.equal(await attachment.evaluate(element => element.files[0].text()), 'preserved');
});

test('Google actions and return recheck the posting, Chrome context, visible identity and separate owner grants', async t => {
  const { root, check, patch, profileRevision } = await store(t, grant);
  const before = await snapshot(root);
  for (const stage of ['google', 'choose', 'consent', 'return']) {
    const current = stage === 'return' ? returned : { ...google, stage };
    const action = stage === 'return' ? 'resume' : stage;
    assert.deepEqual(await check(current), { action });
    assert.deepEqual(await check({ ...current, accounts: [...current.accounts].reverse() }), { action });
    for (const [fields, reason] of [
      [{ browser: 'codex_browser', requestedBrowser: 'codex_browser' }, 'browser'],
      [{ browser: undefined }, 'browser'], [{ browserProfile: 'unknown' }, 'profile'],
      [{ draftVerified: undefined }, 'draft'], [{ draftVerified: 'true' }, 'draft'],
      [{ site: 'https://different.invalid' }, 'destination'], [{ returnVerified: false }, 'destination'],
      [{ postingUrl: site + '/other' }, 'destination'], [{ postingVerified: false }, 'destination'],
      [{ postingUrl: undefined }, 'destination'], [{ risk: 'security' }, 'security'],
      [{ provider: undefined }, 'consent'], [{ provider: 'https://accounts.google.com.invalid' }, 'consent'],
      [{ scope: 'expanded' }, 'consent'], [{ signup: true }, 'permission'],
      [{ profileRevision: profileRevision - 1 }, 'permission'], [{ signup: undefined }, 'permission'],
      [{ account: secondary }, 'identity'], [{ intendedAccount: undefined }, 'identity'],
      [{ accounts: [account, secondary] }, 'identity'], [{ accounts: [account, account] }, 'identity'],
      [{ accounts: [account, 'o***@example.invalid'] }, 'identity'],
      [{ accounts: [account, 'o...@example.invalid'] }, 'identity'], [{ accounts: [] }, 'identity'],
      [{ accounts: [secondary] }, 'identity'], [{ signedInVerified: false }, 'identity'],
    ]) parked(await check({ ...current, ...fields }), reason);
    if (stage !== 'return') parked(await check({ ...current, accounts: undefined }), 'identity');
    const verified = await check({ ...current, accounts: undefined, signedInVerified: true });
    if (stage === 'choose') parked(verified, 'identity');
    else assert.deepEqual(verified, { action });
  }
  for (const gateGone of [false, undefined, 'true']) parked(await check({ ...returned, gateGone }), 'destination');
  assert.deepEqual(await snapshot(root), before);
  for (const revoked of [{ shareGoogleProfile: false }, { allowGoogleSignIn: false }, { requireManualSignIn: true }]) {
    const changed = await patch({ ...grant, ...revoked });
    for (const stage of ['google', 'choose', 'consent', 'return']) {
      parked(await check({ ...returned, stage }), 'permission');
      parked(await check({ ...returned, stage, profileRevision: changed }), 'permission');
    }
    assert.equal((await check({ ...existing, profileRevision: changed })).action, 'ready');
  }
});

test('email return retains the known site issuer and requires the exact original posting', () => {
  const site = 'https://builtin.com';
  const issuer = 'https://accounts.builtin.com';
  const postingUrl = site + '/job';
  const event = { ...observed, stage: 'return', account, intendedAccount: account, gateGone: true,
    site, postingUrl, mailbox: account, recipient: account, issuer, purpose: 'job-site', signup: false, profileRevision: 1 };
  const check = changes => signInDecision(fromJSON({ ...event, ...changes }), fromJSON({ url: postingUrl }),
    { ...grant, allowGmailCodes: true }, 1n, false, Date.now(), null);
  assert.equal(check({}).action, 'resume');
  assert.equal(check({ issuer: 'https://unrelated.invalid' }).reason, 'email');
  assert.equal(check({ site: issuer }).reason, 'destination');
  assert.equal(check({ signup: undefined }).reason, 'permission');
  for (const stage of ['request-code', 'lookup', 'read', 'enter']) {
    const step = { stage, site: issuer, attempts: 0, agentTabs: 1, opensTab: false };
    parked(check({ ...step, browserProfile: 'wrong' }), 'profile');
    parked(check({ ...step, draftVerified: false }), 'draft');
    parked(check({ ...step, postingVerified: false }), 'destination');
  }
});

test('a Guided queue can inspect an existing session and park a manual step but cannot sign in', async t => {
  const { check, status, repository, root, claims } = await store(t, grant, false);
  const before = await snapshot(root);
  assert.equal((await status()).eligible, false);
  assert.equal((await status()).allowExistingGoogleSignIn, false);
  assert.equal((await check(existing)).action, 'ready');
  for (const stage of ['google', 'choose', 'consent', 'return']) {
    parked(await check({ ...returned, stage }), 'permission');
  }
  assert.deepEqual(await snapshot(root), before);
  const blocked = plain(await applicationSignInStatus(repository, 'job', 1n, undefined, 'profile'));
  assert.equal(blocked.status, 'needs_info');
  assert.equal(plain(await claims.status()).claim, null);
  assert.equal(plain(await claims.select('other', 1n, true)).job.status, 'ready');
  const jobs = await read(root, 'jobs.json');
  assert.match(jobs.jobs.job.notes, /intended browser profile/);
  assert.doesNotMatch(jobs.jobs.job.notes, /@/);
});

for (const count of [1, 32]) {
  test('Campaign releases the claim after a profile interrupt with a checklist of length ' + count, async t => {
    const { claims, repository } = await store(t, {}, false);
    await claims.select('job', 1n, true);
    await claims.select('other', 1n, true);
    const authority = new ApplicationAuthorityService(repository);
    await authority.set(fromJSON({
      mode: 'campaign_to_review', runId: 'run-fixture', jobIds: ['job', 'other'],
      sensitiveAnswerRefs: [], durationMinutes: 30,
    }), 0n);
    assert.equal(plain(await authority.progress()).nextJob.jobId, 'job');
    const { token } = plain(await claims.acquire('job', text('Campaign'), 2n));
    const outstanding = Array(count).fill('required_question');
    await claims.progress('job', text(token), fromJSON({ handoffChecklist: outstanding }));
    const decision = plain(await authority.evaluate(fromJSON({
      jobId: 'job', claimToken: token, destinationUrl: observed.postingUrl,
      operations: ['fill_canonical_profile'], answerRefs: [], sensitiveAnswerRefs: [],
      interrupts: { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
        providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false,
        ambiguity: true, finalAction: false },
    })));
    assert.equal(decision.authorized, false);
    assert.equal(decision.reasonCode, 'ambiguity');
    const remaining = count === 32 ? outstanding : ['sign_in_profile', ...outstanding];
    const result = plain(await claims.handoff('job', text(token), 'needs_info', fromJSON({
      status: 'active', blockers: [{ type: 'browser_handoff', code: 'browser-state-uncertain' }],
      handoffChecklist: remaining,
    }), 3n));
    assert.deepEqual(result.session.handoffChecklist, remaining);
    assert.equal(result.session.browserHandoff.reasonCode, 'browser-state-uncertain');
    assert.equal(result.job.status, 'needs_info');
    assert.equal(plain(await claims.status()).claim, null);
    assert.equal(plain(await authority.progress()).nextJob.jobId, 'other');
  });
}

test('a single scheduled binding is never mistaken for an individual Guided sign-in', async t => {
  const { check, status, repository, root, profileRevision } = await store(t, grant);
  const track = plain(await new JobTracksService(repository).create(fromJSON({ name: 'Fictional' })));
  const jobs = await read(root, 'jobs.json');
  const id = '00000000-0000-4000-8000-000000000001';
  const run = jobs.metadata.applicationRuns.runs['run-fixture'];
  run.runId = 'run-' + id;
  jobs.metadata.applicationRuns = { activeRunId: run.runId, runs: { [run.runId]: run } };
  jobs.metadata.jobTracks.runs[track.id + ':preparation'] = {
    id: 'track-run-' + id, trackId: track.id, stage: 'preparation', day: '2026-09-10',
    status: 'running', startedAt: run.createdAt, expiresAt: '2026-09-10T13:00:00Z',
    trackRevision: track.revision, settingsRevision: 0, searchDigest: null, jobId: 'job', jobRevision: 1,
    binding: { resumeRevision: 1, profileRevision }, summary: null,
  };
  await write(root, 'jobs.json', jobs);
  const before = await snapshot(root);
  assert.equal((await status()).eligible, false);
  for (const stage of ['google', 'choose', 'consent', 'return']) {
    parked(await check({ ...returned, stage }), 'permission');
  }
  assert.deepEqual(await snapshot(root), before);
});

test('only explicitly chosen optional preferences acquire owner provenance', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { repository } = await setup(fixture, 'optional-preferences');
  const profile = new ProfileService(repository);
  const choices = fromJSON({ applicationPreferences: { optionalGender:'blank', optionalVeteran:'ask', websiteFallback:'github' } });
  const imported = plain(await profile.patch(choices, 1n, 'agent'));
  const gender = fromJSON({ applicationPreferences: { optionalGender:'blank', websiteFallback:'github' } });
  await assert.rejects(profile.patch(gender, 1n, 'user'), /revision conflict/);
  const confirmed = plain(await profile.patch(gender, BigInt(imported.revision), 'user'));
  assert.equal(confirmed.factProvenance['/applicationPreferences/optionalGender'].source, 'user');
  assert.equal(confirmed.factProvenance['/applicationPreferences/optionalVeteran'].source, 'agent');
  assert.equal(confirmed.factProvenance['/applicationPreferences/websiteFallback'].source, 'user');
  assert.deepEqual(confirmed.profile, imported.profile);
  assert.deepEqual(plain(await profile.patch(gender, BigInt(confirmed.revision), 'user')), confirmed);
});
