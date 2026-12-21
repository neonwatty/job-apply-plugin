import assert from 'node:assert/strict';
import { clickCompanionNav, jobDetailBack } from './workspace_companion_nav_support.mjs';
import { coverLetterReplay } from './cover_letter_browser_support.mjs';

const aiLetterText = 'Dear Hiring Team,\n\nI build reliable AI tools for fictional research teams.\n\nRegards,\nFictional Applicant';
const consultingLetterText = 'Dear Hiring Team,\n\nI help fictional teams plan and deliver small software projects.\n\nRegards,\nFictional Applicant';

async function holdResponse(page, url, { keepUntilRemoved = false } = {}) {
  const { promise: held, resolve: responseHeld } = Promise.withResolvers();
  const { promise: resume, resolve: release } = Promise.withResolvers();
  const handler = async route => {
    const response = await route.fetch();
    responseHeld(response.status());
    await resume;
    await route.fulfill({ response });
  };
  await page.route(url, handler, keepUntilRemoved ? {} : { times: 1 });
  return { held, release, remove: () => page.unroute(url, handler) };
}

async function prepareApprovedJob(page, installed, job, resumeId, letter) {
  const resume = await installed('store', 'resume-get', undefined, '--id', resumeId);
  const wake = await installed('store', 'track-wake');
  assert.equal(wake.action, 'preparation');
  assert.equal(wake.run.trackId, job.track.id);
  assert.equal(wake.run.jobId, job.id);
  assert.equal(wake.run.jobRevision, job.revision);
  const { event, attempt } = await installed('attempt', 'start', undefined, '--id', job.id,
    '--expected-revision', String(job.revision), '--track-run', wake.run.id, '--owner', 'Scheduled review');
  assert.equal(event, 'acquired');
  assert.equal(attempt.resume.id, resumeId);
  assert.equal(attempt.resume.revision, resume.revision);
  assert.equal(attempt.resume.contentRevision, resume.contentRevision);
  assert.equal(attempt.coverLetter.id, letter.id);
  assert.equal(attempt.coverLetter.revision, letter.revision);
  assert.ok(attempt.coverLetter.text === letter.text, 'Broker returned a different cover letter');
  const readinessInput = await coverLetterReplay(page.context().browser(), attempt, async operations => {
    const { decision } = await installed('attempt', 'authority-evaluate', {
      destinationUrl: job.url, operations, answerRefs: [], sensitiveAnswerRefs: [],
      interrupts: { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
        providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false },
    });
    return decision;
  });
  const handoff = await installed('attempt', 'handoff', { status: 'review', readinessInput, answerKeys: [] },
    '--status', 'awaiting_review');
  assert.equal(handoff.status, 'awaiting_review');
  assert.equal((await installed('store', 'claim-status')).claim, null);
  assert.equal(await installed('store', 'application-run-status'), null);
  const stored = await installed('store', 'job-get', undefined, '--id', job.id);
  assert.deepEqual(stored.trackPreparation.coverLetter, { id: letter.id, revision: letter.revision, name: letter.name });
  return resume;
}

async function approveSelectedJob(page) {
  const [response] = await Promise.all([
    page.waitForResponse(item => item.url().endsWith('/approve') && item.request().method() === 'POST'),
    page.getByRole('button', { name: 'Approve scheduled preparation', exact: true }).click(),
  ]);
  assert.equal(response.status(), 200, await response.text());
  await page.getByText('Approved for scheduled preparation.', { exact: true }).waitFor();
}

export async function companionJobTracksBrowser(page, cli, { resumeId, defaultResumeLabel, installed }) {
  const call = async (name, payload, ...args) => JSON.parse(await cli(name,
    payload === undefined ? undefined : JSON.stringify(payload), ...args));
  const { promise: allowFailedLoad, resolve: releaseFailedLoad } = Promise.withResolvers();
  await page.route('**/api/cover-letters', async route => {
    await allowFailedLoad;
    await route.fulfill({ status: 502, json: { error: { message: 'Synthetic cover letter request failed' } } });
  }, { times: 1 });
  const panel = page.getByRole('region', { name: 'Job Tracks' });
  try {
    await clickCompanionNav(page, 'Automation');
    await panel.getByLabel('Workspace time zone').waitFor();
  } finally { releaseFailedLoad(); }
  const refreshTracks = panel.getByRole('button', { name: 'Refresh tracks', exact: true });
  const letterLoadAlert = panel.getByRole('alert').filter({ hasText: 'Could not refresh cover letters.' });
  await letterLoadAlert.waitFor();
  await refreshTracks.click();
  await letterLoadAlert.waitFor({ state: 'hidden' });
  const nameInput = panel.getByLabel('Track name', { exact: true });
  const selector = panel.getByLabel('Track', { exact: true });
  const zone = panel.getByLabel('Workspace time zone');
  const approvalMode = panel.getByLabel('Approval before scheduled preparation');
  const saveSettings = panel.getByRole('button', { name: 'Save workspace settings', exact: true });
  const waitUntilIdle = () => saveSettings.and(page.locator('button:enabled')).waitFor();
  async function expectRequest(method, path) {
    // Match new requests so an earlier refresh cannot satisfy this save.
    const request = await page.waitForRequest(item => item.method() === method
      && new URL(item.url()).pathname === path, { timeout: 30_000 });
    const response = await request.response();
    assert.ok(response, `${method} ${path} failed before a response`);
    assert.equal(response.status(), 200, `${method} ${path} returned ${response.status()}`);
    assert.equal(await response.finished(), null);
  }
  async function saveWorkspaceSettings(whileSaving) {
    // Busy covers tracks and state, but the cover-letter read runs independently.
    // Wait for all three to finish before changing interception or starting another save.
    await Promise.all([
      expectRequest('PATCH', '/api/job-tracks/settings'),
      expectRequest('GET', '/api/job-tracks'),
      expectRequest('GET', '/api/state'),
      expectRequest('GET', '/api/cover-letters'),
      saveSettings.click().then(whileSaving),
    ]);
    await waitUntilIdle();
    assert.deepEqual(await panel.locator(':scope > [role="alert"]').allTextContents(), []);
  }
  await zone.fill('America/Phoenix');
  // A one-shot route disables Chromium interception just as the PATCH starts
  // its refresh requests. Keep the route active until those requests finish.
  const settingsResponse = await holdResponse(page, '**/api/job-tracks/settings', { keepUntilRemoved: true });
  try {
    await saveWorkspaceSettings(async () => {
      assert.equal(await settingsResponse.held, 200);
      assert.equal(await saveSettings.isDisabled(), true);
      await approvalMode.selectOption('automatic');
      await zone.fill('UTC');
      settingsResponse.release();
    });
  } finally {
    settingsResponse.release();
    await settingsResponse.remove();
  }
  assert.equal(await approvalMode.inputValue(), 'automatic');
  assert.equal(await zone.inputValue(), 'UTC');
  const savedSettings = (await call('track-list')).settings;
  assert.equal(savedSettings.timeZone, 'America/Phoenix');
  assert.equal(savedSettings.requireApproval, true);
  await saveWorkspaceSettings();
  assert.equal((await call('track-list')).settings.requireApproval, false);
  await approvalMode.selectOption('required');
  await saveWorkspaceSettings();
  const restored = (await call('track-list')).settings;
  assert.equal(restored.timeZone, 'UTC');
  assert.equal(restored.requireApproval, true);

  await panel.getByText('Cover letter library', { exact: true }).click();
  const letterPicker = panel.getByLabel('Saved cover letter', { exact: true });
  const letterInput = panel.getByLabel('Cover letter text', { exact: true });
  const letterName = panel.getByLabel('Cover letter name', { exact: true });
  const saveLetter = panel.getByRole('button', { name: 'Save cover letter', exact: true });
  const savedNotice = panel.getByText('Cover letter saved.', { exact: true });
  async function createLetter(name, body) {
    await letterPicker.selectOption('');
    await letterName.fill(name);
    await letterInput.fill(body);
    await saveLetter.click();
    await savedNotice.waitFor();
    const saved = (await call('cover-letter-list')).find(letter => letter.name === name);
    assert.ok(saved.text === body, 'Saved letter text changed');
    return saved;
  }
  const longText = '文'.repeat(20_000);
  const longLetter = await createLetter('Synthetic Unicode letter', longText);
  assert.equal(longLetter.revision, 1);
  const externalName = 'Synthetic Unicode letter refreshed';
  const externalText = '字'.repeat(20_000);
  const updateLetter = (revision, name, text) => call('cover-letter-update', { name, text }, '--id', longLetter.id,
    '--expected-revision', String(revision));
  await updateLetter(1, externalName, externalText);
  await refreshTracks.click();
  await letterPicker.getByRole('option', { name: externalName, exact: true }).waitFor({ state: 'attached' });
  assert.equal(await letterName.inputValue(), externalName);
  assert.ok(await letterInput.inputValue() === externalText, 'Clean editor did not refresh the saved text');
  const updatedText = '語'.repeat(20_000);
  await letterInput.fill(updatedText);
  await saveLetter.click();
  await savedNotice.waitFor();
  const updated = (await call('cover-letter-list')).find(letter => letter.id === longLetter.id);
  assert.equal(updated.revision, 3);
  assert.ok(updated.text === updatedText, 'Unicode edit did not round-trip');

  await letterInput.fill('Unsaved fictional draft');
  const concurrentName = 'Synthetic Unicode letter concurrent edit';
  await updateLetter(3, concurrentName, externalText);
  await refreshTracks.click();
  await letterPicker.getByRole('option', { name: concurrentName, exact: true }).waitFor({ state: 'attached' });
  assert.equal(await letterInput.inputValue(), 'Unsaved fictional draft');
  await saveLetter.click();
  await panel.getByRole('alert').filter({ hasText: 'cover letter revision conflict' }).waitFor();
  assert.equal(await letterInput.inputValue(), 'Unsaved fictional draft');
  page.once('dialog', dialog => dialog.accept());
  await panel.getByRole('button', { name: 'Discard cover letter changes', exact: true }).click();
  assert.equal(await letterName.inputValue(), concurrentName);
  assert.ok(await letterInput.inputValue() === externalText, 'Discard did not reload the current saved text');

  const { promise: refreshStarted, resolve: startRefresh } = Promise.withResolvers();
  const { promise: refreshReleased, resolve: releaseRefresh } = Promise.withResolvers();
  const lettersUrl = '**/api/cover-letters';
  const holdRefresh = async route => {
    startRefresh();
    await refreshReleased;
    await route.continue();
  };
  // Keep interception active while both responses are in flight.
  await page.route(lettersUrl, holdRefresh);
  const delayedSave = await holdResponse(page, `**/api/cover-letters/${longLetter.id}`);
  const newestName = 'Synthetic Unicode letter newest revision';
  await letterName.fill('Synthetic save with delayed acknowledgement');
  await refreshTracks.click();
  try {
    await refreshStarted;
    await saveLetter.click();
    assert.equal(await delayedSave.held, 200);
    await updateLetter(5, newestName, longText);
    releaseRefresh();
    await letterPicker.getByRole('option', { name: newestName, exact: true }).waitFor({ state: 'attached' });
  } finally {
    releaseRefresh();
    delayedSave.release();
  }
  await savedNotice.waitFor();
  await page.unroute(lettersUrl, holdRefresh);
  assert.equal(await letterName.inputValue(), newestName);
  assert.ok(await letterInput.inputValue() === longText, 'An older save response replaced the refreshed letter');

  const aiLetter = await createLetter('Synthetic Principal AI', aiLetterText);
  const initialConsultingLetter = await createLetter('Synthetic Consulting', consultingLetterText);
  await letterName.fill('Synthetic Consulting updated');
  await saveLetter.click();
  await savedNotice.waitFor();
  const consultingLetter = (await call('cover-letter-list')).find(letter => letter.id === initialConsultingLetter.id);
  assert.equal(consultingLetter.revision, initialConsultingLetter.revision + 1);
  assert.ok(consultingLetter.text === consultingLetterText, 'Renaming changed the letter text');
  await panel.getByLabel('Workspace default cover letter', { exact: true }).selectOption(aiLetter.id);
  await saveWorkspaceSettings();
  assert.equal((await call('track-list')).settings.defaultCoverLetterId, aiLetter.id);
  await panel.getByText('Cover letter library', { exact: true }).click();

  async function createTrack(name, title, prepareTime, checkSave = false, letterId = '') {
    await selector.selectOption('');
    await nameInput.fill(name);
    await panel.getByLabel(/^Target titles/).fill(title);
    await panel.getByLabel('Resume', { exact: true }).selectOption(resumeId);
    await panel.getByLabel('Cover letter', { exact: true }).selectOption(letterId);
    await panel.getByRole('checkbox', { name: 'Enable search schedule' }).check();
    const weekdayFields = panel.getByRole('group', { name: 'Search schedule', exact: true });
    await weekdayFields.getByRole('checkbox', { name: 'Sat', exact: true }).check();
    await weekdayFields.getByRole('checkbox', { name: 'Sun', exact: true }).check();
    await panel.getByLabel('Search schedule time', { exact: true }).fill('00:00');
    await panel.getByRole('checkbox', { name: 'Enable preparation schedule' }).check();
    await panel.getByLabel('Preparation schedule time', { exact: true }).fill(prepareTime);
    const create = panel.getByRole('button', { name: 'Create track', exact: true });
    if (checkSave) {
      const tracksUrl = '**/api/job-tracks';
      const creation = await holdResponse(page, tracksUrl);
      await create.click();
      try {
        assert.equal(await creation.held, 201);
        assert.equal(await nameInput.isDisabled(), true);
        await page.route(tracksUrl, route => route.fulfill({ status: 503, json: { error: 'Synthetic refresh unavailable' } }), { times: 1 });
      } finally {
        creation.release();
      }
      await panel.getByRole('alert').filter({ hasText: /Track saved/ }).waitFor();
    } else await create.click();
    await selector.getByRole('option', { name, exact: true }).waitFor({ state: 'attached' });
    await panel.getByRole('button', { name: 'Save track', exact: true }).waitFor();
    assert.equal(await nameInput.inputValue(), name);
  }
  await createTrack('Principal Engineering', 'Principal Engineer', '11:00', true);
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByText('Cover letter library', { exact: true }).click();
  const phonePicker = await letterPicker.boundingBox();
  assert.ok(phonePicker && phonePicker.height >= 44);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await panel.getByText('Cover letter library', { exact: true }).click();
  const previousRefresh = await holdResponse(page, '**/api/job-tracks');
  await panel.getByRole('button', { name: 'Refresh tracks', exact: true }).click();
  try {
    assert.equal(await previousRefresh.held, 200);
    await createTrack('Consulting', 'Engineering Consultant', '09:00', false, consultingLetter.id);
    await waitUntilIdle();
  } finally {
    const delivered = page.waitForResponse(response => response.url().endsWith('/api/job-tracks') && response.request().method() === 'GET');
    previousRefresh.release();
    assert.equal(await (await delivered).finished(), null);
  }
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await selector.locator('option:checked').textContent(), 'Consulting');
  assert.equal(await panel.getByRole('button', { name: 'Create track', exact: true }).count(), 0);
  assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  const configuration = await call('track-list');
  const engineering = configuration.tracks.find(track => track.name === 'Principal Engineering');
  const consulting = configuration.tracks.find(track => track.name === 'Consulting');
  assert.equal(engineering.preparationSchedule.time, '11:00');
  assert.equal(consulting.preparationSchedule.time, '09:00');
  assert.equal(consulting.resumeId, resumeId);
  assert.equal(engineering.effectiveCoverLetter.id, aiLetter.id);
  assert.equal(consulting.effectiveCoverLetter.id, consultingLetter.id);

  for (let index = 0; index < 2; index++) {
    const wake = await call('track-wake');
    assert.equal(wake.action, 'search');
    const isConsulting = wake.track.id === consulting.id;
    const jobNumber = isConsulting ? '000000000002' : '000000000001';
    const candidate = { url: `https://jobs.ashbyhq.com/fictional/aaaaaaaa-bbbb-cccc-dddd-${jobNumber}`,
      role: wake.track.effectiveSearch.targetTitles[0], company: 'Synthetic', source: 'linkedin', ats: 'ashby' };
    if (isConsulting) {
      const input = { trackId: consulting.id, jobs: [{ ...candidate, source: 'go-fractional' }] };
      const preview = await installed('store', 'job-upsert-preview', input, '--origin', 'agent');
      assert.equal(preview.track.name, 'Consulting');
      assert.equal(preview.summary.create, 1);
      assert.equal((await installed('store', 'job-list', undefined, '--track-id', consulting.id)).length, 0);
      const commit = await installed('store', 'job-upsert-commit', input, '--origin', 'agent', '--token', preview.token);
      assert.equal(commit.committed, true);
      assert.deepEqual(commit.decisions, preview.decisions);
    }
    const job = isConsulting ? { ...candidate, url: 'https://boards.greenhouse.io/fictional/jobs/3',
      company: 'Guided Fixture', ats: 'greenhouse' } : candidate;
    const observations = [{ job, compensation: null }];
    const result = await call('track-discover', { runId: wake.run.id, expectedRevision: wake.track.revision, searchDigest: wake.track.searchDigest,
      coverage: 'complete', observations },
      '--id', wake.track.id);
    assert.equal(result.saved, observations.length);
  }
  await call('track-update', { searchSchedule: null, preparationSchedule: { days: consulting.searchSchedule.days, time: '00:00' } },
    '--id', consulting.id, '--expected-revision', String(consulting.revision));
  await selector.selectOption(engineering.id);
  const trackResume = panel.getByLabel('Resume', { exact: true });
  await trackResume.selectOption('');
  assert.equal(await trackResume.locator('option:checked').textContent(), `Workspace default · ${defaultResumeLabel}`);
  await nameInput.fill('Draft engineering label');
  await call('track-update', { name: 'Engineering updated by CLI', searchSchedule: null },
    '--id', engineering.id, '--expected-revision', String(engineering.revision));
  assert.equal((await installed('store', 'track-wake')).action, 'none');
  await panel.getByRole('button', { name: 'Refresh tracks', exact: true }).click();
  await selector.getByRole('option', { name: 'Engineering updated by CLI' }).waitFor({ state: 'attached' });
  assert.equal(await nameInput.inputValue(), 'Draft engineering label');
  await panel.getByRole('button', { name: 'Save track', exact: true }).click();
  await panel.getByRole('alert').filter({ hasText: /revision conflict/ }).waitFor();
  assert.equal(await nameInput.inputValue(), 'Draft engineering label');
  await panel.getByRole('button', { name: 'Load saved track settings' }).click();
  assert.equal(await nameInput.inputValue(), 'Engineering updated by CLI');
  await clickCompanionNav(page, 'Jobs');
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  const jobs = page.getByRole('region', { name: 'Jobs', exact: true });
  const trackFilter = jobs.getByRole('combobox', { name: 'Job track', exact: true });
  await jobs.getByRole('button', { name: 'Filters', exact: true }).click();
  await trackFilter.selectOption(consulting.id);
  const consultJob = page.getByRole('button', { name: /^Engineering Consultant, Synthetic/ });
  await consultJob.waitFor();
  assert.equal(await page.getByRole('button', { name: /^Principal Engineer, Synthetic/ }).count(), 0);
  await page.getByRole('button', { name: /^Engineering Consultant, Guided Fixture/ }).click();
  await page.getByText('This posting requires guided preparation.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Approve scheduled preparation', exact: true }).count(), 0);
  const guided = (await call('job-list', undefined, '--track-id', consulting.id)).find(job => job.company === 'Guided Fixture');
  await assert.rejects(call('track-approve', undefined, '--id', guided.id, '--expected-revision', String(guided.revision)),
    /job requires guided preparation/);
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await clickCompanionNav(page, 'Needs Attention');
  const attention = page.getByRole('region', { name: 'Needs Attention', exact: true });
  await attention.getByRole('combobox', { name: 'Job track', exact: true }).selectOption(consulting.id);
  await attention.getByText('No jobs match these filters.', { exact: true }).waitFor();
  await attention.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(await attention.getByRole('combobox', { name: 'Job track', exact: true }).inputValue(), '');
  await attention.getByRole('button', { name: /Pending regression role/ }).waitFor();
  await attention.getByRole('combobox', { name: 'Job track', exact: true }).selectOption(consulting.id);
  await attention.getByRole('heading', { name: 'Scheduled preparation approvals' }).waitFor();
  assert.equal(await attention.getByRole('button', { name: /Guided Fixture/ }).count(), 0);
  const approvalRow = attention.getByRole('button', { name: 'Engineering Consultant · Synthetic · Consulting', exact: true });
  await approvalRow.click();
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-workspace-focus')?.startsWith('attention-approval:'));
  assert.ok(await approvalRow.evaluate(button => document.activeElement === button), 'Back did not restore focus to the approval');
  await approvalRow.click();
  await page.getByText('Added to this track from an approved selection.', { exact: true }).waitFor();
  await approveSelectedJob(page);
  const consultJobRecord = (await call('job-list', undefined, '--track-id', consulting.id)).find(job => job.company === 'Synthetic');
  assert.equal(consultJobRecord.track.decision, 'approved');
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const preparedResume = await prepareApprovedJob(page, installed, consultJobRecord, resumeId, consultingLetter);
  await clickCompanionNav(page, 'Jobs');
  await jobs.getByRole('button', { name: 'Refresh', exact: true }).click();
  await consultJob.filter({ hasText: 'Awaiting your review' }).click();
  const handoff = page.getByRole('region', { name: 'Ready for your review', exact: true });
  await handoff.getByText(/Submit on the employer site when you’re ready/).waitFor();
  await page.getByText('Scheduled preparation resume', { exact: true }).waitFor();
  await page.getByText(`${preparedResume.label} · revision ${preparedResume.revision}`, { exact: true }).waitFor();
  await page.getByText(`${consultingLetter.name} · revision ${consultingLetter.revision}`, { exact: true }).waitFor();
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await clickCompanionNav(page, 'Automation');
  await approvalMode.selectOption('automatic');
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/job-tracks') && response.request().method() === 'GET'),
    panel.getByRole('button', { name: 'Save workspace settings', exact: true }).click(),
  ]);
  assert.equal((await call('track-list')).settings.requireApproval, false);
  const currentEngineering = (await call('track-list')).tracks.find(track => track.id === engineering.id);
  await call('track-update', { search: { targetTitles: ['Engineering Director'] },
    preparationSchedule: { days: engineering.searchSchedule.days, time: '00:00' } },
    '--id', engineering.id, '--expected-revision', String(currentEngineering.revision));
  await clickCompanionNav(page, 'Needs Attention');
  await attention.getByRole('button', { name: 'Refresh attention', exact: true }).click();
  await attention.getByRole('combobox', { name: 'Job track', exact: true }).selectOption('');
  await attention.getByRole('button', { name: 'Principal Engineer · Synthetic · Engineering updated by CLI', exact: true }).click();
  await page.getByText('Track search criteria changed since this job was found.', { exact: true }).waitFor();
  await approveSelectedJob(page);
  const aiJob = (await call('job-list', undefined, '--track-id', engineering.id)).find(job => job.company === 'Synthetic');
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await prepareApprovedJob(page, installed, aiJob, resumeId, aiLetter);
  await clickCompanionNav(page, 'Jobs');
  await jobs.getByRole('button', { name: 'Refresh', exact: true }).click();
  await trackFilter.selectOption(engineering.id);
  await jobs.getByRole('button', { name: 'Principal Engineer, Synthetic, Awaiting your review', exact: true }).click();
  await handoff.getByText(/Submit on the employer site when you’re ready/).waitFor();
  await page.getByText(`${aiLetter.name} · revision ${aiLetter.revision}`, { exact: true }).waitFor();
  await jobDetailBack(page.getByRole('dialog')).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  return { tracksCreatedThroughCompanion: true, mobile: true, trackFilters: true, jobApproval: true, trackDraftPreserved: true,
    workspaceSettingsDraftPreserved: true, trackSavedThroughRefreshFailure: true, staleRefreshIgnored: true,
    changedSearchRequiresApproval: true, unsupportedTrackGuidance: true, installedReviewHandoff: true,
    coverLetterReviewHandoff: true };
}
