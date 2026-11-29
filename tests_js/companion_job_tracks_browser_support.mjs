import assert from 'node:assert/strict';
import { clickCompanionNav } from './workspace_companion_nav_support.mjs';
import { trackAshbyReplay } from './job_track_ashby_replay_support.mjs';

async function holdResponse(page, url) {
  const { promise: held, resolve: responseHeld } = Promise.withResolvers();
  const { promise: resume, resolve: release } = Promise.withResolvers();
  await page.route(url, async route => {
    const response = await route.fetch();
    responseHeld(response.status());
    await resume;
    await route.fulfill({ response });
  }, { times: 1 });
  return { held, release };
}

async function prepareApprovedJob(installed, fixtureRoot, job, resumeId) {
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
  const readinessInput = await trackAshbyReplay(fixtureRoot, attempt, async operations => {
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
  return resume;
}

export async function companionJobTracksBrowser(page, cli, { resumeId, defaultResumeLabel, installed, fixtureRoot }) {
  const call = async (name, payload, ...args) => JSON.parse(await cli(name,
    payload === undefined ? undefined : JSON.stringify(payload), ...args));
  await clickCompanionNav(page, 'Automation');
  const panel = page.getByRole('region', { name: 'Job Tracks' });
  const nameInput = panel.getByLabel('Track name', { exact: true });
  const selector = panel.getByLabel('Track', { exact: true });
  const zone = panel.getByLabel('Workspace time zone');
  const approvalMode = panel.getByLabel('Approval before scheduled preparation');
  const saveSettings = panel.getByRole('button', { name: 'Save workspace settings', exact: true });
  const settingsSaved = () => saveSettings.and(page.locator('button:enabled')).waitFor();
  const settingsResponse = await holdResponse(page, '**/api/job-tracks/settings');
  await zone.fill('America/Phoenix');
  await saveSettings.click();
  try {
    assert.equal(await settingsResponse.held, 200);
    await approvalMode.selectOption('automatic');
    await zone.fill('UTC');
  } finally {
    settingsResponse.release();
  }
  await settingsSaved();
  assert.equal(await approvalMode.inputValue(), 'automatic');
  assert.equal(await zone.inputValue(), 'UTC');
  assert.equal((await call('track-list')).settings.requireApproval, true);
  await saveSettings.click();
  await settingsSaved();
  assert.equal((await call('track-list')).settings.requireApproval, false);
  await approvalMode.selectOption('required');
  await saveSettings.click();
  await settingsSaved();
  assert.equal((await call('track-list')).settings.timeZone, 'UTC');

  async function createTrack(name, title, prepareTime, checkSave = false) {
    await selector.selectOption('');
    await nameInput.fill(name);
    await panel.getByLabel(/^Target titles/).fill(title);
    await panel.getByLabel('Resume', { exact: true }).selectOption(resumeId);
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
  const previousRefresh = await holdResponse(page, '**/api/job-tracks');
  await panel.getByRole('button', { name: 'Refresh tracks', exact: true }).click();
  try {
    assert.equal(await previousRefresh.held, 200);
    await createTrack('Consulting', 'Engineering Consultant', '09:00');
    await settingsSaved();
  } finally {
    const delivered = page.waitForResponse(response => response.url().endsWith('/api/job-tracks') && response.request().method() === 'GET');
    previousRefresh.release();
    assert.equal(await (await delivered).finished(), null);
  }
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await selector.locator('option:checked').textContent(), 'Consulting');
  assert.equal(await panel.getByRole('button', { name: 'Create track', exact: true }).count(), 0);
  assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await page.setViewportSize({ width: 1180, height: 900 });
  const configuration = await call('track-list');
  const engineering = configuration.tracks.find(track => track.name === 'Principal Engineering');
  const consulting = configuration.tracks.find(track => track.name === 'Consulting');
  assert.equal(engineering.preparationSchedule.time, '11:00');
  assert.equal(consulting.preparationSchedule.time, '09:00');
  assert.equal(consulting.resumeId, resumeId);

  for (let index = 0; index < 2; index++) {
    const wake = await call('track-wake');
    assert.equal(wake.action, 'search');
    const isConsulting = wake.track.id === consulting.id;
    const jobNumber = isConsulting ? '000000000002' : '000000000001';
    const observations = [{ job: { url: `https://jobs.ashbyhq.com/fictional/aaaaaaaa-bbbb-cccc-dddd-${jobNumber}`,
      role: wake.track.effectiveSearch.targetTitles[0], company: 'Synthetic', source: 'linkedin', ats: 'ashby' }, compensation: null }];
    if (isConsulting) observations.push({ job: { ...observations[0].job,
      url: 'https://boards.greenhouse.io/fictional/jobs/3', company: 'Guided Fixture', ats: 'greenhouse' }, compensation: null });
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
  await page.getByRole('button', { name: 'Close job details', exact: true }).click();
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
  await attention.getByRole('button', { name: 'Engineering Consultant · Synthetic · Consulting', exact: true }).click();
  const [approval] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/approve') && response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Approve scheduled preparation', exact: true }).click(),
  ]);
  assert.equal(approval.status(), 200, await approval.text());
  await page.getByText('Approved for scheduled preparation.', { exact: true }).waitFor();
  const consultJobRecord = (await call('job-list', undefined, '--track-id', consulting.id)).find(job => job.company === 'Synthetic');
  assert.equal(consultJobRecord.track.decision, 'approved');
  await page.getByRole('button', { name: 'Close job details', exact: true }).click();
  const preparedResume = await prepareApprovedJob(installed, fixtureRoot, consultJobRecord, resumeId);
  await clickCompanionNav(page, 'Jobs');
  await jobs.getByRole('button', { name: 'Refresh', exact: true }).click();
  await consultJob.filter({ hasText: 'Awaiting your review' }).click();
  const handoff = page.getByRole('region', { name: 'Ready for your review', exact: true });
  await handoff.getByText(/Submit on the employer site when you’re ready/).waitFor();
  await page.getByText('Scheduled preparation resume', { exact: true }).waitFor();
  await page.getByText(`${preparedResume.label} · revision ${preparedResume.revision}`, { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Close job details', exact: true }).click();
  await clickCompanionNav(page, 'Automation');
  await approvalMode.selectOption('automatic');
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/job-tracks') && response.request().method() === 'GET'),
    panel.getByRole('button', { name: 'Save workspace settings', exact: true }).click(),
  ]);
  assert.equal((await call('track-list')).settings.requireApproval, false);
  const currentEngineering = (await call('track-list')).tracks.find(track => track.id === engineering.id);
  await call('track-update', { search: { targetTitles: ['Engineering Director'] } },
    '--id', engineering.id, '--expected-revision', String(currentEngineering.revision));
  await clickCompanionNav(page, 'Needs Attention');
  await attention.getByRole('button', { name: 'Refresh attention', exact: true }).click();
  await attention.getByRole('combobox', { name: 'Job track', exact: true }).selectOption('');
  await attention.getByRole('button', { name: 'Principal Engineer · Synthetic · Engineering updated by CLI', exact: true }).click();
  await page.getByText('Track search criteria changed since this job was found.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Close job details', exact: true }).click();
  return { tracksCreatedThroughCompanion: true, mobile: true, trackFilters: true, jobApproval: true, trackDraftPreserved: true,
    workspaceSettingsDraftPreserved: true, trackSavedThroughRefreshFailure: true, staleRefreshIgnored: true,
    changedSearchRequiresApproval: true, unsupportedTrackGuidance: true, installedReviewHandoff: true };
}
