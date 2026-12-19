import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { NativeLiveSubmissionLedger } from '../runtime/store/native-live-submission-ledger.js';
import { NativeJobsRepository } from '../runtime/store/native-jobs.js';
import { liveSubmissionJobKey } from '../runtime/workspace-core/live-submission.js';
import { greenhouseAnswerKey, greenhouseAnswers, seedGreenhouseAnswers } from './normal_handoff_greenhouse_variant.mjs';
import { fictionalFacts, fictionalResume } from './normal_handoff_portal_support.mjs';
import { prepareReview } from './normal_handoff_review_support.mjs';
import { installNormalPackage, normalHarness } from './normal_handoff_store_support.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const variant = Object.freeze({
  approval: 'remote', waiting: 'onsite', later: 'remote', unselected: 'remote',
  uncertain: 'onsite', held: 'remote', 'manual-held': 'onsite',
});
const primaryTrack = 'Normal Handoff Engineering';
const controlTrack = 'Empty Simulator Track';

async function approve({ browser, cli, file }, id, revision) {
  const item = await browser.manualSelection(id, revision, file);
  const input = await file({ jobs: [item] });
  const preview = await cli('submission', 'preview', '--input', input);
  assert.equal(preview.status, 'awaiting_approval');
  return { input, preview, confirm: () => cli('submission', 'approve', '--preview', preview.previewId, '--input', input, '--owner-confirmed') };
}

test('the multistep fictional Greenhouse simulator exercises both installed approval paths', { timeout: 180_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-simulator-'));
  let fixture;
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    const ids = Object.keys(variant);
    fixture = await normalHarness(directory, plugin, ids, { greenhouseVariant: variant });
    const { browser, cli, file, portal } = fixture;
    const setup = await fixture.seed(['waiting', 'later', 'uncertain', 'held']);
    await cli('store', 'track-create', '--input', await file({ name: controlTrack }));
    await seedGreenhouseAnswers(fixture);
    await fixture.launch();
    assert.equal(await fixture.toggle().isChecked(), false);
    assert.deepEqual(await cli('submission', 'status'), { enabled: false });
    await fixture.enableManualApproval();
    assert.deepEqual(await cli('submission', 'status'), { enabled: true });

    const revisions = new Map();
    async function review(id, initialFill = false, checkRequired = false) {
      const mode = variant[id];
      const answers = Object.keys(greenhouseAnswers[mode]).map(field => [field, greenhouseAnswerKey(mode, field)]);
      const revision = await prepareReview(fixture, id, setup, initialFill, { answers, checkRequired });
      revisions.set(id, revision);
    }
    const journal = async id => (JSON.parse(await readFile(portal.journal, 'utf8')))[id];
    const counters = async id => {
      const { requests, acceptedCount } = await journal(id);
      return { requests, acceptedCount };
    };
    const send = async id => cli('submission', 'track-send', '--input', await file({
      jobId: id, jobRevision: revisions.get(id), ...browser.testReview(id),
    }));
    async function didNotSend(id) {
      assert.deepEqual(await counters(id), { requests: 0, acceptedCount: 0 }, id);
      assert.equal((await cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'awaiting_review');
    }
    const repository = new NativeJobsRepository(fixture.root, fixture.provider);
    const ledger = new NativeLiveSubmissionLedger(fixture.root);
    async function confirmed(id, result) {
      const row = await journal(id);
      assert.deepEqual(await counters(id), { requests: 1, acceptedCount: 1 }, id);
      assert.equal(row.accepted.jobId, id);
      assert.equal(row.accepted.attachmentDigest, 'sha256:' + hash(fictionalResume));
      const expected = { ...fictionalFacts, ...greenhouseAnswers[variant[id]] };
      const entries = Object.keys(expected).sort().map(field => [field, expected[field]]);
      assert.equal(row.answersDigest, 'sha256:' + hash(JSON.stringify(entries)));
      const action = await repository.claimTransaction(() => ledger.read(liveSubmissionJobKey(id)));
      assert.equal(action.confirmation, row.accepted.confirmation);
      assert.equal(action.claimId, row.accepted.attempt);
      assert.equal(result.status, 'confirmed_submitted');
      assert.equal(result.receiptId, 'receipt:' + hash(`${id}:${row.accepted.attempt}`));
      assert.equal((await cli('store', 'job-get', '--id', id)).status, 'applied');
    }

    await review('approval', true, true);
    const before = await approve(fixture, 'approval', revisions.get('approval'));
    await didNotSend('approval');
    const originalApproval = await before.confirm();
    await browser.operate('fill', { jobId: 'approval', field: 'timezone', value: 'UTC+00:00' });
    const changed = await approve(fixture, 'approval', revisions.get('approval'));
    await assert.rejects(cli('submission', 'approve', '--preview', before.preview.previewId, '--input', changed.input, '--owner-confirmed'),
      error => /preview changed/.test(error.stderr));
    await assert.rejects(browser.submitApprovedManual('approval', revisions.get('approval'), originalApproval.approvalId, file),
      error => /application changed after approval/.test(error.stderr));
    await didNotSend('approval');
    await browser.operate('fill', { jobId: 'approval', field: 'timezone', value: greenhouseAnswers.remote.timezone });
    const renewed = await (await approve(fixture, 'approval', revisions.get('approval'))).confirm();
    await confirmed('approval', await browser.submitApprovedManual('approval', revisions.get('approval'), renewed.approvalId, file));

    await review('waiting', true);
    await assert.rejects(send('waiting'), error => /Track Auto-submit is off/.test(error.stderr));
    await didNotSend('waiting');
    await fixture.selectTrack();
    await fixture.setTrackSelected(controlTrack, true);
    await fixture.setOptIn(true);
    const waitingReceipt = await send('waiting');
    await confirmed('waiting', waitingReceipt);
    await review('later');
    await browser.operate('fill', { jobId: 'later', field: 'work-mode', value: 'onsite' });
    await browser.operate('fill', { jobId: 'later', field: 'office', value: greenhouseAnswers.onsite.office });
    assert.deepEqual(await send('later'), { status: 'stopped', reason: 'review_changed' });
    await didNotSend('later');
    await browser.operate('fill', { jobId: 'later', field: 'work-mode', value: 'remote' });
    await confirmed('later', await send('later'));
    await review('unselected', true);
    await assert.rejects(send('unselected'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('unselected');

    await review('uncertain');
    portal.behaviors.set('uncertain', 'lost');
    assert.equal((await send('uncertain')).status, 'verify_submission_status');
    const lost = await journal('uncertain');
    assert.deepEqual(await counters('uncertain'), { requests: 1, acceptedCount: 1 });
    assert.ok(lost.accepted.confirmation);
    await review('held');
    assert.equal((await send('held')).status, 'verify_previous');
    await fixture.restart();
    await fixture.verifyAttention();
    assert.equal((await fixture.labRequest('track-settings')).enabled, true);
    assert.deepEqual(await journal('uncertain'), lost);
    assert.equal((await cli('submission', 'inspect', '--id', 'uncertain')).status, 'verify_submission_status');
    assert.equal((await cli('store', 'job-get', '--id', 'uncertain')).status, 'awaiting_review');
    await assert.rejects(send('uncertain'), error => /verify submission status before another attempt/.test(error.stderr));
    assert.deepEqual(await journal('uncertain'), lost);
    assert.equal((await send('held')).status, 'verify_previous');
    await didNotSend('held');
    await review('manual-held', true);
    const unrelated = await (await approve(fixture, 'manual-held', revisions.get('manual-held'))).confirm();
    await confirmed('manual-held', await browser.submitApprovedManual('manual-held', revisions.get('manual-held'), unrelated.approvalId, file));
    assert.equal((await send('held')).status, 'verify_previous');
    await didNotSend('held');
    assert.deepEqual(await cli('submission', 'track-verify', '--id', 'waiting'), waitingReceipt);
    await confirmed('uncertain', await cli('submission', 'track-verify', '--id', 'uncertain'));
    await fixture.reloadSettings();
    await fixture.setTrackSelected(primaryTrack, false);
    assert.equal((await fixture.labRequest('track-settings')).enabled, true);
    await assert.rejects(send('held'), error => /outside the selected Track scope/.test(error.stderr));
    await didNotSend('held');
    assert.deepEqual(await journal('uncertain'), lost);
    t.diagnostic(JSON.stringify({
      portal: Object.fromEntries(await Promise.all(ids.map(async id => [id, await counters(id)]))),
      manualBeforeApproval: 0, changedManualReview: 0, changedConditionalBranch: 0,
      autoWhileHeldAfterRestart: 0, duplicateAfterRestart: 0, revokedScope: 0,
      trackOptIns: 1, trackPerJobApprovals: 0, exactReceiptsVerified: 5,
    }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

test('the retained browser fixture binds the multistep review and accepted résumé', { timeout: 90_000 }, async t => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'greenhouse-retained-review-'));
  let fixture;
  try {
    const plugin = process.env.JOB_WORKSPACE_TEST_ROOT ?? (await installNormalPackage(directory, { assembledOnly: true })).plugin;
    const id = 'retained', mode = 'onsite';
    fixture = await normalHarness(directory, plugin, [id], { loopbackHttp: true, existingTab: true, greenhouseVariant: { [id]: mode } });
    const setup = await fixture.seed([id]);
    await seedGreenhouseAnswers(fixture);
    await fixture.launch();
    const answers = Object.keys(greenhouseAnswers[mode]).map(field => [field, greenhouseAnswerKey(mode, field)]);
    const jobRevision = await prepareReview(fixture, id, setup, true, { answers });
    const attachment = { resumeId: setup.resume.id, resumeRevision: setup.resume.revision, digest: 'sha256:' + hash(fictionalResume) };
    const input = await fixture.file({ jobId: id, jobRevision, attachment });
    const submit = () => fixture.cli('submission', 'track-send', '--input', input);
    const record = () => fixture.portal.records.get(id);
    await assert.rejects(submit(), error => /Track Auto-submit is off/.test(error.stderr));
    assert.equal(record().requests, 0);
    await fixture.selectTrack();
    await fixture.setOptIn(true);
    await fixture.browser.operate('fill', { jobId: id, field: 'office', value: 'Altered fictional office' });
    assert.deepEqual(await submit(), { status: 'stopped', reason: 'review_changed' });
    assert.equal(record().requests, 0);
    assert.equal(record().acceptedCount, 0);
    assert.equal((await fixture.cli('submission', 'inspect', '--id', id)).status, 'no_agent_attempt');
    await fixture.browser.operate('fill', { jobId: id, field: 'office', value: greenhouseAnswers.onsite.office });
    const result = await submit();
    assert.equal(result.status, 'confirmed_submitted');
    assert.equal(record().requests, 1);
    assert.equal(record().acceptedCount, 1);
    assert.equal(record().accepted.attachmentDigest, attachment.digest);
    assert.equal(result.receiptId, 'receipt:' + hash(`${id}:${record().accepted.attempt}`));
    t.diagnostic(JSON.stringify({ beforeOptIn: 0, changedReview: 0, restoredRequests: 1, restoredAccepted: 1 }));
  } finally {
    if (fixture) await fixture.dispose();
    else await rm(directory, { recursive: true, force: true });
  }
});

import { createServer } from 'node:https';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { fixtureCertificate } from './normal_handoff_portal_support.mjs';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, plain, readyPacket } from './workspace_native_claims_support.mjs';
import { fromJSON, int, get, text } from '../runtime/contracts/workspace/values.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';
import { LiveSubmissionService } from '../runtime/workspace-core/live-submission.js';
import { launchSubmissionChrome, openChromeSubmission } from '../runtime/cli/chrome-submission.js';

function chromeForm(mode) {
  return `<!doctype html><h1>Engineer</h1><form action="/send" method="post">
    <input id="office" name="office" value="West">
    <input id="resume" type="file" required><output></output><button type="submit" id="apply">Apply</button>
    </form><script>
    const mode=${JSON.stringify(mode)}, form=document.forms[0], field=document.querySelector('#office');
    let upload;
    const file=document.querySelector('#resume');
    file.onchange=async()=>{
      upload=await (await fetch('/upload',{method:'POST',body:file.files[0]})).text();
      document.querySelector('output').textContent='Accepted';
    };
    const send=()=>fetch('/send',{method:'POST',body:JSON.stringify({
      fields:{office:mode==='changed-payload'?'Changed':field.value},upload
    })});
    document.querySelector('#apply').onclick=e=>{
      if(mode==='manual' && !field.required){
        field.required=true;
        field.value='';
      }
      if(mode==='late-request'){
        field.required=true;
        field.value='';
        setTimeout(()=>send().catch(()=>{}),100);
      }
      if(mode==='synthetic-error'){
        e.preventDefault();
        field.required=true;
        field.value='';
        field.dispatchEvent(new Event('invalid'));
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const receipt=await (await send()).text();
      history.pushState({},'', '/job/confirmation');
      document.body.innerHTML='<h1>Thank you for applying to Synthetic!</h1><p id="receipt"></p>';
      document.querySelector('#receipt').innerText=mode==='wrong-receipt'?'different-receipt':receipt;
    };
    </script>`;
}

test('Chrome binds a single reviewed document, request and receipt and denies delayed dispatch', { timeout: 90000 }, async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const tls = await fixtureCertificate(fixture.root);
  const options = { headless: true, args: ['--disable-background-networking', '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--ignore-certificate-errors-spki-list=' + tls.spki] };
  const browser = process.env.JOB_APPLY_TEST_CHROME === '1'
    ? await launchSubmissionChrome(chromium, options) : await chromium.launch(options);
  t.after(() => browser.close());
  const resume = Buffer.from('PRIVATE-RESUME');
  for (const mode of ['changed-review', 'late-request', 'synthetic-error', 'changed-payload', 'wrong-receipt', 'redirect', 'upload-redirect', 'manual', 'query']) {
    await t.test(mode, async () => {
      let posts = 0, leaked = false;
      const server = createServer(tls, (req, res) => {
        if (req.url === '/job' || req.url === '/job?gh_src=source') {
          res.setHeader('content-type', 'text/html');
          return res.end(chromeForm(mode));
        }
        if (req.url === '/upload') {
          leaked ||= Boolean(req.headers['x-job-apply-attempt']);
          if (mode === 'upload-redirect') res.writeHead(307, { location: '/other' });
          return res.end('uploaded');
        }
        if (req.method === 'POST') {
          posts++;
          leaked ||= Boolean(req.headers['x-job-apply-attempt']);
        }
        if (mode === 'redirect' && req.url === '/send') res.writeHead(307, { location: '/other' });
        res.end('same-request-receipt');
      });
      server.listen(0,'127.0.0.1');
      await once(server,'listening');
      const origin = 'https://127.0.0.1:' + server.address().port;
      let host;
      try {
        const posting = origin + (mode === 'query' ? '/job?gh_src=source' : '/job');
        const { repository, root, claims, jobs } = await setup(fixture, mode, origin);
        if (mode === 'query') await jobs.update('job', fromJSON({url:posting}), 1n);
        const profile = new ProfileService(repository);
        await profile.patch(fromJSON({ applicationPreferences: { submitAfterApproval: true } }),
          int(get(await profile.inspect(), 'revision')), 'user');
        const selected = plain(await claims.select('job', mode === 'query' ? 2n : 1n, true)).job;
        const { job, token } = plain(await claims.acquire('job', text('Owner'), BigInt(selected.revision)));
        const review = plain(await claims.handoff('job', text(token), 'awaiting_review',
          fromJSON({ status: 'review', readinessInput: readyPacket(job.revision) }), BigInt(job.revision)));
        const service = new LiveSubmissionService(repository, new NativeLiveSubmissionLedger(root));
        host = await openChromeSubmission(browser, root, { jobId:'job', posting,
          employer: 'Synthetic', action: origin + '/send', upload: origin + '/upload',
          resumeSha256: hash(resume), acceptanceText: 'Accepted', receiptSelector: '#receipt' });
        await host.page.goto(posting);
        const uploadFailed = mode === 'upload-redirect'
          ? host.page.waitForEvent('requestfailed', { predicate: request => request.url() === origin + '/upload', timeout: 4000 })
          : null;
        await host.page.locator('#resume').setInputFiles({ name: 'resume.txt', mimeType:'text/plain', buffer: resume });
        if (uploadFailed) {
          await uploadFailed;
          await assert.rejects(host.fingerprint(String(review.job.revision)));
          assert.equal(posts, 0);
          assert.equal(leaked, false);
          return;
        }
        await host.page.getByText('Accepted').waitFor();
        const item = await host.fingerprint(String(review.job.revision));
        const selection = { jobs: [item] };
        const preview = await service.preview(selection);
        const { approvalId } = await service.preview(selection, preview.previewId);
        if (mode === 'changed-review') {
          await host.page.locator('#office').fill('Updated');
          await assert.rejects(host.submit(approvalId), /cannot be verified/);
          assert.equal((await service.inspect('job')).status, 'no_agent_attempt');
        } else {
          const outcome = await host.submit(approvalId);
          if (mode === 'manual') {
            assert.equal(outcome.status, 'validation_recovery_required');
            await host.handoffToOwner();
            await assert.rejects(host.fingerprint(String(review.job.revision)));
            await host.page.locator('#office').fill('East');
            await host.page.locator('#apply').click();
            await host.page.getByText('Thank you for applying to Synthetic!').waitFor({timeout:4000});
            assert.equal((await service.inspect('job')).status,'validation_recovery_required');
          } else if (mode === 'late-request') {
            assert.equal(outcome.status, 'validation_recovery_required');
            await host.page.waitForTimeout(300);
            await assert.rejects(host.correct(new Map([['office','New']])));
          } else {
            assert.equal(outcome.status, 'verify_submission_status');
            await assert.rejects(host.handoffToOwner());
            if (mode === 'query') assert.equal((await host.verify()).status, 'confirmed_submitted');
            if (mode === 'wrong-receipt') assert.equal((await host.verify()).status, 'verify_submission_status');
            await assert.rejects(host.correct(new Map([['office','New']])));
          }
          await assert.rejects(host.submit(approvalId));
        }
        assert.equal(posts, ['wrong-receipt','redirect','manual','query'].includes(mode) ? 1 : 0);
        assert.equal(leaked, false);
      } finally {
        await host?.close();
        server.closeAllConnections();
        server.close();
      }
    });
  }
});

import { openExistingChromeSubmission } from '../runtime/cli/existing-chrome-submission.js';

test('Existing Chrome binds one delivery and never trusts an error after it', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const resume = Buffer.from('PRIVATE-RESUME');
  const posting = 'https://example.invalid/job';
  const payload = Buffer.from(JSON.stringify({ fields: { office: '' }, upload: 'accepted' }));
  for (const mode of ['concurrent', 'lost', 'blocked', 'changed', 'post-error', 'wrong-job', 'mismatch', 'closed', 'tampered']) {
    await t.test(mode, async () => {
      const { repository, root, claims } = await setup(fixture, mode);
      const profile = new ProfileService(repository);
      await profile.patch(fromJSON({ applicationPreferences: { submitAfterApproval: true } }),
        int(get(await profile.inspect(), 'revision')), 'user');
      const selected = plain(await claims.select('job', 1n, true)).job;
      const { job, token } = plain(await claims.acquire('job', text('Owner'), BigInt(selected.revision)));
      const review = plain(await claims.handoff('job', text(token), 'awaiting_review',
        fromJSON({ status: 'review', readinessInput: readyPacket(job.revision) }), BigInt(job.revision)));
      const service = new LiveSubmissionService(repository, new NativeLiveSubmissionLedger(root));
      const boundUrl = mode === 'wrong-job' ? posting + '-other' : posting;
      const office = { id:'office', name:'office', type:'text', required:false, valid:true,
        error:false, value:'', editable:true };
      const view = { location:boundUrl, heading:'Engineer', formPresent:true, complete:true,
        buttons:[{id:'apply',label:'Apply',enabled:true}], accepted:'Accepted', alerts:'',
        fields:[office, { ...office, name:'', id:'resume', type:'file', editable:false, value:'resume.txt' }] };
      let deliveries = 0, marker, replay, edits = 0;
      const receipt = 'same-request-receipt';
      const send = async () => {
        deliveries++;
        if (mode === 'lost') throw Error('lost after acceptance');
        return { status: mode === 'post-error' ? 500 : 200, body:receipt };
      };
      const tab = await openExistingChromeSubmission(root, {
        posting:boundUrl, jobId:'job', employer:'Synthetic', acceptanceText:'Accepted', resumeSha256:hash(resume),
        read: async phase => {
          if (phase === 'verify') return { location:posting+'/confirmation', heading:'Thank you for applying to Synthetic!',
            complete:true, formPresent:false, receipt:mode === 'mismatch' ? 'wrong-receipt' : receipt };
          return structuredClone(view);
        },
        fill: async answers => {
          edits++;
          Object.assign(office,{value:answers.get('office'),valid:true,error:false});
          view.alerts = '';
          return view;
        },
        click: async key => {
          marker = key;
          if (mode === 'closed') tab.close();
          if (mode === 'tampered') {
            replay = await tab.receive('wrong-marker',payload,send);
            await tab.receive(key,Buffer.from('{"fields":{},"upload":"accepted"}'),send);
          } else if (mode !== 'blocked') {
            const first = tab.receive(key,payload,send);
            replay = await tab.receive(key,payload,send);
            await first.catch(() => {});
          }
          Object.assign(office,{required:true,valid:false,error:true});
          view.alerts = 'Office required';
          return structuredClone(view);
        },
      });
      assert.equal(await tab.receive('unarmed',payload,send),null);
      await assert.rejects(tab.upload(Buffer.from('changed'),async () => 'accepted'));
      await tab.upload(resume,async () => 'accepted');
      await assert.rejects(tab.upload(resume,async () => 'new'));
      if (mode === 'wrong-job') {
        await assert.rejects(tab.fingerprint(String(review.job.revision)),/exact saved posting/);
        assert.equal((await service.inspect('job')).status,'no_agent_attempt');
        assert.equal(deliveries,0);
        tab.close();
        return;
      }
      const selection = { jobs:[await tab.fingerprint(String(review.job.revision))] };
      const preview = await service.preview(selection);
      const {approvalId} = await service.preview(selection,preview.previewId);
      if (mode === 'changed') {
        office.value = 'changed';
        await assert.rejects(tab.submit(approvalId));
        assert.equal((await service.inspect('job')).status,'no_agent_attempt');
      } else {
        const result = await tab.submit(approvalId);
        assert.equal(await tab.receive(marker,payload,send),null);
        if (mode === 'blocked' || mode === 'tampered') {
          assert.equal(result.status,'validation_recovery_required');
          await assert.rejects(tab.correct(new Map([['unrelated','x']])));
          await tab.correct(new Map([['office','West']]));
          assert.equal(edits,1);
          assert.equal(await tab.receive(marker,payload,send),null);
          await assert.rejects(tab.submit(approvalId));
        } else {
          assert.equal(replay,null);
          assert.equal(result.status,'verify_submission_status');
          await assert.rejects(tab.correct(new Map([['office','West']])));
          assert.equal(edits,0);
          if (mode === 'concurrent') assert.equal((await tab.verify()).status,'confirmed_submitted');
          if (mode === 'mismatch') assert.equal((await tab.verify()).status,'verify_submission_status');
        }
      }
      assert.equal(deliveries,['lost','concurrent','post-error','mismatch'].includes(mode) ? 1 : 0);
      tab.close();
    });
  }
});

import { existingHost } from './existing_chrome_recovery_host.mjs';

test('Chrome QA relay drops a canceled click and accepts the next observation', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const tls = await fixtureCertificate(fixture.root);
  const host = await existingHost('A','simple',tls);
  host.bind({ close() {} });
  t.after(() => host.close());
  const browser = await chromium.launch({headless:true,args:['--ignore-certificate-errors-spki-list='+tls.spki]});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(host.origin+'/job');
  const controller = new AbortController();
  const canceled = host.relay('click',{useBefore:new Date(Date.now()+5000).toISOString()},controller.signal);
  const panel = page.locator('aside pre');
  await panel.filter({hasText:'"click"'}).waitFor({timeout:3000});
  controller.abort();
  await assert.rejects(canceled,/expired/);
  const result = host.relay('result',{},AbortSignal.timeout(5000));
  const box = page.locator('aside textarea');
  const observation = {location:page.url()};
  await box.fill(JSON.stringify(observation));
  await box.press('Enter');
  await panel.filter({hasText:'"result"'}).waitFor({timeout:3000});
  await box.fill(JSON.stringify(observation));
  await box.press('Enter');
  assert.deepEqual(await result,observation);
  assert.equal(host.counts().posts,0);
});
