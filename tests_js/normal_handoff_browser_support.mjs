import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { canonicalFixtureSubmissionObservation } from '../runtime/workspace-core/submission-fingerprint.js';
import { greenhouseQuestions } from './normal_handoff_greenhouse_variant.mjs';
import { leverExpected } from './normal_handoff_lever_variant.mjs';
import { inspectFixtureForm } from './normal_handoff_form_observation.mjs';

export const exec = promisify(execFile);

function matchesFinalBody(request, expected) {
  if (request.method() !== 'POST') return false;
  const body = new URLSearchParams(request.postData() ?? '');
  body.sort();
  return body.toString() === expected;
}

function isReviewedField(field) {
  return field.id !== 'agreement' && (field.verified || (field.role === 'radiogroup' && !field.required && field.exact.length === 0));
}

export async function startNormalBrowser(tls, portal, { root, pluginRoot, cli, headed = false }) {
  const browser = await chromium.launch({
    channel: headed && process.platform === 'darwin' ? 'chrome' : undefined,
    headless: !headed,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ...(tls ? ['--ignore-certificate-errors-spki-list=' + tls.spki] : [])],
  });
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
  await context.routeWebSocket('**/*', socket => socket.close());
  const pages = new Map(), uploads = new Map(), reviews = new Map(), pinnedSessions = new Map(), actions = [];
  let dispatch, beforeActivation, afterReviewCheck;
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const controller = portal.existingTab && /^\/jobs\/[a-z0-9-]+\/adapter\/[a-f0-9]{64}$/.test(url.pathname);
    if (url.origin !== portal.origin || (!controller && !/^\/jobs\/[a-z0-9-]+(?:\/(upload|submit))?$/.test(url.pathname)))
      return route.abort();
    if (!portal.existingTab && url.pathname.endsWith('/submit')) {
      if (!dispatch || dispatch.page !== request.frame().page() || dispatch.url !== request.url()
        || dispatch.sent || Date.now() >= dispatch.deadline || !matchesFinalBody(request, dispatch.body))
        return route.abort();
      dispatch.sent = true;
      return route.continue({ headers: { ...request.headers(), 'x-job-apply-browser-permit': dispatch.permit } });
    }
    return route.continue();
  });

  function current(jobId) {
    const page = pages.get(jobId);
    if (!page || page.url() !== portal.origin + '/jobs/' + jobId) throw Error('The exact fictional tab is unavailable');
    return page;
  }
  const revision = 1;
  const canonical = (input, jobId) => canonicalFixtureSubmissionObservation(input, portal.origin + '/jobs/' + jobId);
  async function observation(jobId) {
    const page = current(jobId);
    const form = await page.evaluate(inspectFixtureForm, { review: pinnedSessions.get(jobId)?.review });
    if (!form) throw Error('The fictional final control changed');
    if (form.action !== page.url() + '/submit') throw Error('The fictional destination changed');
    const upload = uploads.get(jobId);
    const accepted = upload && upload.acceptance === form.upload;
    const acknowledgment = portal.existingTab ? await page.locator('#stage').getAttribute('data-review-ack') : null;
    return { form, upload: accepted ? upload : null, acknowledgment };
  }

  function draft({ form, upload }) {
    if (form.stage !== 'Review application' || !upload || !form.fields.every(isReviewedField))
      throw Error('The fictional application does not have a complete current review');
    return {
      complete: true, destination: form.destination, jobIdentity: form.posting, finalControl: form.final,
      controls: form.fields.map(field => ({ id: field.id, kind: { file: 'file', checkbox: 'check', combobox: 'choice', radiogroup: 'choice' }[field.role] ?? 'text',
        value: field.exact })),
    };
  }

  portal.setActivator(async (input, permit, authorize) => {
    const { jobId, deadline } = input;
    const pinned = pinnedSessions.get(jobId);
    const review = pinned?.review;
    if (!review) return { status: 'not_sent' };
    let page, fresh;
    try {
      if (beforeActivation) await beforeActivation(current(jobId));
      page = current(jobId);
      fresh = await observation(jobId);
      if (fresh.form.radioInventory !== pinned.reviewedRadioInventory) return { status: 'not_sent' };
      const frozen = reviews.get(jobId);
      if (input.review && (!frozen || canonical(frozen.observation, jobId) !== canonical(input.observation, jobId)
        || frozen.attachment.acceptance !== input.attachment.acceptance)) return { status: 'not_sent' };
      if (canonical(draft(fresh), jobId) !== canonical(input.observation, jobId)
        || fresh.upload.acceptance !== input.attachment.acceptance
        || fresh.upload.digest !== input.attachment.digest || Date.now() >= deadline) return { status: 'not_sent' };
    } catch { return { status: 'not_sent' }; }
    const expected = new URLSearchParams(input.observation.controls.flatMap(({ id, kind, value }) => kind === 'text'
      ? [[id, value]] : kind === 'choice' ? value.map(value => [id, value]) : []));
    expected.append('upload', input.attachment.acceptance);
    expected.sort();
    const attempt = { page, url: page.url() + '/submit', permit, sent: false, deadline, body: expected.toString() };
    try {
      if (afterReviewCheck) await afterReviewCheck(jobId, page);
      authorize();
      dispatch = attempt;
      const activated = await page.evaluate(inspectFixtureForm, { review, activation: { form: fresh.form, deadline } });
      if (!activated) return { status: 'not_sent' };
      await page.waitForURL(attempt.url, { waitUntil: 'commit', timeout: 2500 });
      if (!attempt.sent) return { status: 'not_sent' };
      await page.getByRole('heading', { name: 'Application confirmed' }).waitFor({ timeout: 2500 });
      if (await page.locator('#job').textContent() !== jobId) return { status: 'uncertain' };
      return { status: 'confirmed', confirmation: await page.locator('#confirmation').textContent() };
    } catch { return { status: attempt.sent ? 'uncertain' : 'not_sent' }; }
    finally { if (dispatch === attempt) dispatch = undefined; }
  });

  async function operate(operation, args) {
    const { jobId } = args;
    if (!portal.records.has(jobId)) throw Error('The job is outside the fictional portal');
    actions.push({ jobId, operation, ...(operation === 'fill' ? { field: args.field } : {}) });
    if (operation === 'open') {
      if (args.url !== portal.origin + '/jobs/' + jobId || pages.has(jobId)) throw Error('The fictional posting is not the requested tab');
      const page = await context.newPage();
      pages.set(jobId, page);
      if (portal.openPinnedReview) {
        const session = portal.openPinnedReview(jobId);
        pinnedSessions.set(jobId, { session });
        page.once('close', () => portal.disconnectPinnedReview(session));
      }
      await page.goto(args.url);
      return { status: 'opened', accountRequired: false };
    }
    const page = current(jobId);
    if (operation === 'fixture-mutate') {
      if (!['name', 'email', 'phone', 'office'].includes(args.field) || !['change', 'clear', 'remove'].includes(args.action))
        throw Error('Unsupported fictional form mutation');
      const field = page.locator(`[id=${JSON.stringify(args.field)}]`);
      if (args.action === 'remove') await field.evaluate(control => control.remove());
      else await field.fill(args.action === 'clear' ? '' : 'Changed fictional value');
      return { mutated: true };
    }
    if (operation === 'fill') {
      const allowed = portal.platformFamily === 'lever' ? Object.hasOwn(leverExpected, args.field)
        : ['name', 'email', 'phone'].includes(args.field) || Object.hasOwn(greenhouseQuestions, args.field);
      if (!allowed || typeof args.value !== 'string') throw Error('Unsupported fictional control');
      const field = page.locator(`[id=${JSON.stringify(args.field)}]`);
      const kind = await field.evaluate(control => control.tagName);
      if (kind === 'FIELDSET') {
        const choice = field.getByRole('radio', { name: args.value, exact: true });
        await choice.check();
        return { verified: await choice.isChecked() };
      }
      if (kind === 'SELECT') await field.selectOption(args.value);
      else await field.fill(args.value);
      return { verified: await field.inputValue() === args.value };
    }
    if (operation === 'upload') {
      const guard = join(pluginRoot, 'apps/companion/resume-upload-guard.mjs');
      const result = await exec(process.execPath, [guard, '--root', root, '--id', args.resumeId, '--expected-revision',
        String(args.resumeRevision), '--candidate-path', args.path]);
      const resolved = JSON.parse(result.stdout);
      await page.locator('#resume').setInputFiles(resolved.path);
      await page.waitForFunction(() => document.querySelector('#attachment').textContent.startsWith('Accepted: '), null, { timeout: 5000 });
      const id = await page.locator('#upload').inputValue();
      uploads.set(jobId, { resumeId: resolved.id, resumeRevision: resolved.revision,
        digest: 'sha256:' + createHash('sha256').update(await readFile(resolved.path)).digest('hex'), acceptance: id });
      return { accepted: Boolean(id) };
    }
    if (operation === 'continue') {
      await page.locator('#continue').click();
      const atReview = await page.locator('#stage').textContent() === 'Review application';
      if (atReview && portal.existingTab) await page.locator('#stage[data-review-recorded=true]').waitFor();
      if (atReview && !portal.existingTab) {
        const pinned = pinnedSessions.get(jobId);
        pinned.review ??= await page.evaluateHandle(() => ({
          form: document.querySelector('form'), final: document.querySelector('#submit'),
        }));
      }
      return { atReview };
    }
    const observed = await observation(jobId);
    if (operation === 'inspect') {
      const { form, upload } = observed;
      if (!reviews.has(jobId) && form.stage === 'Review application' && upload && form.fields.every(isReviewedField)) {
        const exact = draft(observed);
        reviews.set(jobId, { observation: exact, attachment: upload });
        const pinned = pinnedSessions.get(jobId);
        if (pinned) {
          pinned.reviewedRadioInventory = form.radioInventory;
          portal.recordPinnedReview(pinned.session, { observation: exact, acceptance: upload.acceptance });
        }
      }
      return { destination: form.destination, stage: form.stage, controlInventory: form.fields.map(({ id, role, required }) => ({ id, role, required })),
        visualMaskIds: form.fields.filter(field => field.visuallyMasked).map(field => field.id),
        observedStateFingerprints: form.fields.map(field => ({
          id: field.id, fingerprint: createHash('sha256').update(JSON.stringify([field.role, field.required, field.verified, field.exact])).digest('hex'),
        })),
        verifiedStates: form.fields.filter(field => field.verified && (field.role !== 'file' || observed.upload)).map(field => ({
          id: field.id, state: field.role === 'file' ? 'accepted' : 'complete',
        })), observationRevision: revision, finalControlState: form.final.enabled ? 'available' : 'unknown',
        freshConsent: form.fields.some(field => field.id === 'agreement'),
        ...(observed.acknowledgment ? { fixtureReviewAck: observed.acknowledgment } : {}) };
    }
    if (operation === 'submit') {
      if (!cli) throw Error('The fixture final action is unavailable');
      const currentDraft = draft(observed);
      if (observed.form.radioInventory !== pinnedSessions.get(jobId)?.reviewedRadioInventory)
        return { status: 'stopped', reason: 'review_changed' };
      const review = reviews.get(jobId);
      if (!review || canonical(currentDraft, jobId) !== canonical(review.observation, jobId)
        || observed.upload.acceptance !== review.attachment.acceptance || observed.upload.digest !== review.attachment.digest)
        return { status: 'stopped', reason: 'review_changed' };
      const input = join(root, '..', 'final-' + randomUUID() + '.json');
      try {
        await writeFile(input, JSON.stringify({ jobId, jobRevision: String(args.jobRevision), ...review }), { mode: 0o600, flag: 'wx' });
        return await cli('submission', 'track-send', '--input', input);
      } finally { await unlink(input).catch(() => {}); }
    }
    throw Error('Unsupported fictional browser operation');
  }
  async function settingsPage(url) {
    const origin = new URL(url).origin;
    const settings = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    await settings.routeWebSocket('**/*', socket => socket.close());
    await settings.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await settings.newPage();
    await page.goto(url);
    return page;
  }
  async function manualReview(jobId, jobRevision, file) {
    const observed = await observation(jobId);
    const review = draft(observed);
    if (observed.form.radioInventory !== pinnedSessions.get(jobId)?.reviewedRadioInventory)
      throw Error('The fictional radio controls changed after review');
    const { reviewFingerprint } = await cli('submission', 'fingerprint', '--input', await file({ jobId, jobRevision, observation: review }));
    return { item: { jobId, jobRevision, reviewFingerprint }, review, upload: observed.upload };
  }
  async function manualSelection(jobId, jobRevision, file) {
    return (await manualReview(jobId, jobRevision, file)).item;
  }
  async function submitApprovedManual(jobId, jobRevision, approvalId, file) {
    const { item, review, upload } = await manualReview(jobId, jobRevision, file);
    const claimed = await cli('submission', 'claim', '--approval', approvalId, '--input', await file(item));
    const result = await portal.dispatch({ jobId, attempt: claimed.claimId, deadline: Date.parse(claimed.useBefore),
      observation: review, attachment: upload });
    return cli('submission', 'outcome', '--input', await file({ jobId, claimId: claimed.claimId,
      status: result.status === 'confirmed' ? 'confirmed' : 'uncertain', confirmation: result.confirmation ?? null }));
  }
  async function submitManual(jobId, jobRevision, file) {
    const item = await manualSelection(jobId, jobRevision, file);
    const input = await file({ jobs: [item] });
    const preview = await cli('submission', 'preview', '--input', input);
    const approved = await cli('submission', 'approve', '--preview', preview.previewId, '--input', input, '--owner-confirmed');
    return submitApprovedManual(jobId, jobRevision, approved.approvalId, file);
  }
  async function deferTestUpload(jobId) {
    const page = current(jobId);
    const response = page.waitForResponse(page.url() + '/upload', { timeout: 5000 });
    const completed = page.evaluate(async () => {
      const finish = new Promise(resolve => document.addEventListener('fixture-complete-test-upload', resolve, { once: true }));
      const file = document.querySelector('#resume').files[0];
      const response = await fetch(location.href + '/upload', { method: 'POST', body: file });
      if (!response.ok) throw Error('The fictional portal rejected the replacement file');
      const { upload } = await response.json();
      await finish;
      document.querySelector('#upload').value = upload;
      return upload;
    });
    void completed.catch(() => {});
    if (!(await response).ok()) throw Error('The fictional portal rejected the pending upload');
    return async () => {
      await page.evaluate(() => document.dispatchEvent(new Event('fixture-complete-test-upload')));
      const acceptance = await completed;
      uploads.set(jobId, { ...uploads.get(jobId), acceptance });
    };
  }
  async function changeTestFormAttribute(jobId, selector, name, value) {
    const page = current(jobId);
    const control = page.locator(selector);
    const previous = await control.getAttribute(name);
    await control.evaluate((element, { name, value }) => element.setAttribute(name, value), { name, value });
    let requests = 0, navigations = 0;
    const countRequest = request => { if (new URL(request.url()).pathname.endsWith('/submit')) requests++; };
    const countNavigation = frame => { if (frame === page.mainFrame()) navigations++; };
    context.on('request', countRequest);
    page.on('framenavigated', countNavigation);
    return async () => {
      context.off('request', countRequest);
      page.off('framenavigated', countNavigation);
      await control.evaluate((element, { name, previous }) => {
        if (previous === null) element.removeAttribute(name);
        else element.setAttribute(name, previous);
      }, { name, previous });
      return { requests, navigations };
    };
  }
  async function addTestOptionalRadioGroup(jobId, name) {
    const group = await current(jobId).locator('form').evaluateHandle((form, name) => {
      const fieldset = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = 'Optional fictional question';
      fieldset.append(legend);
      for (const value of ['email', 'phone']) {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = name;
        radio.id = `${name}-${value}`;
        radio.value = value;
        label.append(radio, value);
        fieldset.append(label);
      }
      form.append(fieldset);
      return fieldset;
    }, name);
    return async () => {
      await group.evaluate(element => element.remove());
      await group.dispose();
    };
  }
  return { operate, actions, settingsPage, manualSelection, submitApprovedManual, submitManual, setBeforeActivation: operation => { beforeActivation = operation; },
    setAfterReviewCheck: operation => { afterReviewCheck = operation; },
    testReview: jobId => structuredClone(reviews.get(jobId)),
    deferTestUpload, changeTestFormAttribute, addTestOptionalRadioGroup,
    testCurrentReview: async jobId => {
      const observed = await observation(jobId);
      return { observation: draft(observed), attachment: observed.upload };
    },
    restoreFrozenTestAttachment: jobId => { uploads.set(jobId, reviews.get(jobId).attachment); },
    clearTestAttachment: jobId => current(jobId).locator('#resume').setInputFiles([]),
    disconnectTestPage: async jobId => {
      await current(jobId).close();
      pages.delete(jobId); uploads.delete(jobId); reviews.delete(jobId);
      pinnedSessions.delete(jobId);
    },
    changeTestSubmitDestination: (jobId, destination) => current(jobId).locator('#submit').evaluate((button, action) => {
      if (action) button.formAction = action;
      else button.removeAttribute('formaction');
    }, destination),
    restoreTestDestination: jobId => current(jobId).locator('form').evaluate(form => { form.action = location.href + '/submit'; }),
    restoreTestAttachment: jobId => current(jobId).locator('#upload').evaluate((field, acceptance) => { field.value = acceptance; }, uploads.get(jobId)?.acceptance),
    close: () => browser.close() };
}
