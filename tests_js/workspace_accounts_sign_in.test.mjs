import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const read=path=>readFile(join(root,path),'utf8');

test('dedicated account workspace keeps redacted configuration separate from automation authority',async()=>{
  const [legacy,legacyAutomation,automation,companion,realm]=await Promise.all([read('workspace/index.html'),read('workspace/features/automation.js'),read('apps/companion/components/Automation.tsx'),read('apps/companion/components/WorkspaceNavigation.tsx'),read('apps/companion/components/AutomationRealm.tsx')]);
  assert.match(legacy,/id="nav-accounts"[\s\S]*Accounts &amp; Sign-in/);
  assert.match(legacy,/id="accounts-workspace"[\s\S]*Workday stays Keychain-managed[\s\S]*MyGreenhouse[\s\S]*Oracle remains email-only[\s\S]*direct Greenhouse applications require no account/);
  assert.match(companion,/tab: 'accounts', label: 'Accounts & Sign-in'/);
  assert.match(realm,/Saved account metadata[\s\S]*Browser session/);
  assert.match(automation,/Sign in through your browser; credentials and email codes stay out of this workspace/);
  assert.doesNotMatch(automation,/Shared credential version|Workday credential strategy|Allow protected Workday preparation/);
  assert.doesNotMatch(legacy,/Shared credential version|Workday credential strategy|Allow protected account preparation/);
  assert.doesNotMatch(automation,/Save settings|Enable account metadata controls/);
  assert.doesNotMatch(legacy,/id="automation-form"|Save settings|Enable account metadata controls/);
  assert.match(automation,/Direct Greenhouse applications do not require an account/);
  assert.match(automation,/myGreenhousePasswordlessConfigurationReady[\s\S]*myGreenhousePasswordlessExecutionReady/);
  assert.match(automation,/add\(undefined,'https:\/\/my\.greenhouse\.io\/',false\)/);
  assert.match(realm,/Keychain[\s\S]*browser-delivered email code[\s\S]*No credential provider/);
  assert.match(legacyAutomation,/\/api\/employer-accounts\/\$\{encodeURIComponent\(account\.realmRef\)\}\/delete[\s\S]*expectedRevision: account\.revision/);
  assert.match(legacyAutomation,/Remove saved account/);
  const legacyAccounts=legacy.match(/<div id="accounts-workspace"[\s\S]*?<div id="automation-workspace"/)?.[0] ?? '';
  assert.doesNotMatch(`${legacyAccounts}\n${automation}\n${realm}`,/type="(?:password|email)"|autocomplete="email"|name="signupEmail"|name="signupEmailOverride"/i);
});

test('application skill checks account readiness before Guided acquisition',async()=>{
  const [skill,intake,check]=await Promise.all([read('skills/job-apply/SKILL.md'),read('skills/job-apply/references/intake.md'),read('skills/job-apply/references/account-readiness.md')]);
  assert.match(skill,/\[early account check\]\(references\/account-readiness\.md\)/);
  assert.match(intake,/Before `task select` in Guided mode, perform the read-only \[early account check\]/);
  assert.match(check,/account-flow-classify[\s\S]*employer-account-get[\s\S]*before `task select` and attempt acquisition/);
  assert.match(check,/leave the job queued with no claim/);
  assert.match(check,/Do not request or handle passwords, codes, or browser secrets/);
});

test('account mutations are revisioned and public removal is allowlisted',async()=>{
  const [accounts,http,routes]=await Promise.all([read('src/workspace-core/accounts.ts'),read('src/workspace-core/automation-http.ts'),read('apps/companion/server/routes.ts')]);
  assert.match(accounts,/remove\(realmRef: string, revision: bigint\)/);
  assert.match(accounts,/employer account revision conflict/);
  assert.match(http,/\/api\\\/employer-accounts\\\/\(\[\^\/\]\+\)\\\/delete\$/);
  assert.match(routes,/"POST",\s*"\/api\/employer-accounts\/\{id\}\/delete"/);
});

test('Guided sign-in uses the native job guard, matching session and exact posting before selection',async()=>{
  const route='account-readiness.md#guided-google-sign-in';
  for (const path of ['job-apply/SKILL.md','account-setup/SKILL.md','application-setup/SKILL.md',
    'job-apply/references/browser.md','job-apply/references/application.md']) {
    assert.ok((await read('skills/'+path)).includes(route),path);
  }
  const guide=await read('skills/job-apply/references/account-readiness.md');
  assert.match(guide,/application-sign-in-status --id <job-id> --expected-revision <current-job-revision>/);
  assert.match(guide,/requireManualSignIn: false.*allowExistingGoogleSignIn: true/);
  assert.match(guide,/no unique match.*stop for the owner/);
  assert.match(guide,/exact employer and posting.*before ordinary selection/);
  assert.match(guide,/Sign-in never authorizes filling or submission/);
});

test('a visible provider popup respects the tab budget, changed grants and retained application draft', async t => {
  const { chromium } = await import('playwright');
  const { signInDecision } = await import('../runtime/workspace-core/sign-in-decision.js');
  const { fromJSON } = await import('../runtime/contracts/workspace/values.js');
  const browser = await chromium.launch({ headless:true });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const account = 'owner@example.invalid';
  const site = 'https://example.invalid';
  const provider = 'https://accounts.google.com';
  const job = fromJSON({url:site+'/job'});
  const grants = { approvedGoogleAccounts:[account],allowGoogleSignIn:true,shareGoogleProfile:true,
    createJobAccounts:true,allowGmailCodes:false };
  // Intercept every URL, including the provider, before any navigation.
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url === site+'/job') return route.fulfill({contentType:'text/html',body:
      '<h1>Synthetic Engineer</h1><button onclick="window.open(\'https://accounts.google.com/chooser\')">Continue</button>'+
      '<output></output><script>window.addEventListener("message",event=>{if(event.origin!=="https://accounts.google.com")return;'+
      'document.querySelector("output").textContent=event.data;document.querySelector("button").hidden=true})</script>'});
    if (url === provider+'/chooser') return route.fulfill({contentType:'text/html',body:
      '<button>other@example.invalid</button><button>owner@example.invalid</button>'+
      '<script>for(const button of document.querySelectorAll("button"))button.onclick=()=>{'+
      'opener.postMessage(button.textContent,"https://example.invalid");window.close()}</script>'});
    return route.abort();
  });
  const user = await context.newPage();
  const draft = await context.newPage();
  await draft.setContent('<textarea aria-label="Draft"></textarea><input type="file">');
  await draft.getByLabel('Draft').fill('preserved');
  await draft.locator('input').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('fixture')});
  const selected = await context.newPage();
  await selected.goto(site+'/job');
  const extras = await Promise.all([context.newPage(),context.newPage(),context.newPage()]);
  const facts = {site,account,intendedAccount:account,provider,scope:'basic',profileRevision:2,
    host:'codex',browser:'chrome',browserProfile:'matched',draftVerified:true,signedInVerified:true,
    postingVerified:await selected.getByText('Synthetic Engineer').isVisible(),postingUrl:selected.url(),
    signup:true,risk:'none',attempts:0,returnVerified:true};
  const count = () => context.pages().filter(page=>page!==user).length;
  const check = (stage,details={},revision=2n) => signInDecision(fromJSON({
    ...facts,stage,agentTabs:count(),opensTab:stage==='google',...details,
  }),job,grants,revision,false,Date.now(),fromJSON({applicationPreferences:{preferredBrowser:'chrome'}}));
  assert.equal(check('google').reason,'tabs');
  assert.equal(count(),5);
  await extras.pop().close();
  assert.equal(check('google').action,'google');
  const [popup] = await Promise.all([selected.waitForEvent('popup'),selected.getByText('Continue').click()]);
  assert.equal(count(),5);
  const accounts = await popup.getByRole('button').allTextContents();
  assert.equal(check('choose',{accounts},3n).reason,'permission');
  assert.equal(await selected.locator('output').innerText(),'');
  assert.equal(check('choose',{accounts}).action,'choose');
  await Promise.all([popup.waitForEvent('close'),popup.getByText(account,{exact:true}).click()]);
  await selected.getByText(account,{exact:true}).waitFor();
  const result=check('return',{account:await selected.locator('output').innerText(),postingUrl:selected.url(),
    postingVerified:await selected.getByText('Synthetic Engineer').isVisible(),
    gateGone:!await selected.getByText('Continue').isVisible()});
  assert.equal(result.action,'resume');
  for (const page of [selected,...extras]) await page.close();
  assert.deepEqual(context.pages(),[user,draft]);
  assert.equal(await draft.getByLabel('Draft').inputValue(),'preserved');
  assert.match(await draft.locator('input').inputValue(),/fixture\.pdf$/);
});

for (const scenario of ['new challenge','inherited checklist','partially resolved answers','reselected job']) {
  test('sign-in preserves a pending browser handoff with ' + scenario,t=>checkHandoff(t,scenario));
}

async function checkHandoff(t,scenario) {
  const {nativeFixture}=await import('./exclusive_file_lock_support.mjs');
  const {setup,plain,snapshot,cli,write}=await import('./workspace_native_claims_support.mjs');
  const {fromJSON,text}=await import('../runtime/contracts/workspace/values.js');
  const fixture=await nativeFixture();
  t.after(()=>fixture.cleanup());
  const {root:store,claims}=await setup(fixture,'sign-in-preserves-checklist');
  await claims.select('job',1n,true);
  const attempt=plain(await claims.acquire('job',text('Fixture'),2n));
  const handoffChecklist=['resume_upload'];
  if (scenario==='inherited checklist') handoffChecklist.push('sign_in_phone');
  const partial=scenario==='partially resolved answers';
  const pendingFields=[{question:'Synthetic question',state:'missing'}];
  if (partial) pendingFields.push({question:'Additional question',state:'missing'});
  const pending=fromJSON({status:'active',handoffChecklist,pendingFields});
  await claims.progress('job',text(attempt.token),pending);
  const blocked=plain(await claims.handoff('job',text(attempt.token),'needs_info',pending,3n));
  const {prepareAnswerResolution,sessionRevision}=await import('../runtime/contracts/workspace/answer-resolution.js');
  function resolve(jobs,saved,revision) {
    const field={...saved.pendingFields[0],answerKey:'answer'};
    const session=fromJSON({...saved,pendingFields:[field,...saved.pendingFields.slice(1)]});
    const answer=fromJSON({answers:{answer:{state:'confirmed',revision:1,value:'test'}}});
    return prepareAnswerResolution(fromJSON(jobs),answer,session,{
      jobId:'job',reference:field.reference,expectedJobRevision:BigInt(revision),
      expectedSessionRevision:sessionRevision(session),expectedAnswerRevision:1n,ownerConfirmed:true,
      at:new Date().toISOString(),operationId:'synthetic-resolution',
    },true);
  }
  if (partial) {
    const initial=await snapshot(store);
    const jobs=JSON.parse(initial['jobs.json']);
    const first=resolve(jobs,JSON.parse(initial['sessions/job.json']),blocked.job.revision);
    assert.equal(plain(first.result).ready,false);
    blocked.job.revision=plain(first.result).job.revision;
    jobs.jobs.job.revision=blocked.job.revision;
    await write(store,'jobs.json',jobs);
    await write(store,'sessions/job.json',plain(first.operation).session);
  }
  const reselected=scenario==='reselected job';
  if (reselected) {
    const selected=plain(await claims.select('job',BigInt(blocked.job.revision),true));
    assert.equal(selected.job.status,'ready');
    blocked.job.revision=selected.job.revision;
  }
  const before=await snapshot(store);
  const args=['--id','job','--expected-revision',String(blocked.job.revision)];
  const status=await cli(fixture,store,'application-sign-in-status',args);
  const park=revision=>cli(fixture,store,'application-sign-in-park',[
    ...args,'--reason','phone','--expected-session-revision',revision]);
  await assert.rejects(park('0'),/session revision conflict/);
  assert.deepEqual(await snapshot(store),before);
  const result=await park(status.sessionRevision);
  assert.equal(result.retainedHandoff,true);
  assert.equal(result.revision,blocked.job.revision+Number(reselected));
  assert.match(result.next,/phone/);
  const after=await snapshot(store);
  const path='sessions/job.json';
  const prior=JSON.parse(before[path]);
  const saved=JSON.parse(after[path]);
  assert.deepEqual(saved,{...prior,updatedAt:saved.updatedAt,handoffChecklist:['resume_upload','sign_in_phone'],
    browserHandoff:{state:'required',reasonCode:'login-required',revision:prior.browserHandoff.revision+1}});
  const resolution=resolve(JSON.parse(after['jobs.json']),saved,result.revision);
  assert.equal(plain(resolution.result).ready,false);
  assert.equal(plain(resolution.result).job.status,'needs_info');
  const expected={...before,[path]:after[path]};
  if (reselected) {
    const jobs=JSON.parse(after['jobs.json']).jobs;
    assert.equal(jobs.job.status,'needs_info');
    assert.deepEqual(jobs.other,JSON.parse(before['jobs.json']).jobs.other);
    expected['jobs.json']=after['jobs.json'];
    args[3]=String(result.revision);
  }
  assert.deepEqual(after,expected);
  await assert.rejects(park(status.sessionRevision),/session revision conflict/);
  const latest=await cli(fixture,store,'application-sign-in-status',args);
  await park(latest.sessionRevision);
  assert.deepEqual(await snapshot(store),after);
  // Resolving the last question leaves the sign-in step, even across revisions.
  const jobs=JSON.parse(after['jobs.json']);
  jobs.jobs.job.revision=plain(resolution.result).job.revision;
  await write(store,'jobs.json',jobs);
  await write(store,path,plain(resolution.operation).session);
  args[3]=String(jobs.jobs.job.revision);
  const resumed=await cli(fixture,store,'application-sign-in-status',args);
  assert.ok(resumed.sessionRevision);
  const changed=await cli(fixture,store,'application-sign-in-park',[
    ...args,'--reason','email','--expected-session-revision',resumed.sessionRevision]);
  assert.equal(changed.retainedHandoff,true);
  const replaced=JSON.parse((await snapshot(store))[path]);
  assert.deepEqual(replaced.handoffChecklist,['resume_upload','sign_in_email']);
  assert.deepEqual(replaced.pendingFields,[]);
  assert.deepEqual(replaced.browserHandoff,saved.browserHandoff);
}

test('Guided queue parks manual gates before acquisition and leaves the next job ready to select', async t => {
  const { nativeFixture } = await import('./exclusive_file_lock_support.mjs');
  const { setup, cli, plain, read: readStore, snapshot } = await import('./workspace_native_claims_support.mjs');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  for (const [reason, step] of [['login', 'Sign in on'], ['signup', 'Create an account'], ['captcha', 'Complete the CAPTCHA']]) {
    const { root: store, claims, repository } = await setup(fixture, 'manual-' + reason);
    const { WorkspaceProjectionsService } = await import('../runtime/workspace-core/workspace-projections.js');
    const park = revision => cli(fixture, store, 'application-sign-in-park',
      ['--id', 'job', '--expected-revision', revision, '--reason', reason]);
    const result = await park('1');
    assert.equal(result.status, 'needs_info');
    assert.equal(result.claim, null);
    assert.ok((await readStore(store, 'jobs.json')).jobs.job.notes.includes(step));
    const { items } = plain(await new WorkspaceProjectionsService(repository).attention());
    assert.equal(items[0].reasonCode, 'browser_action_required');
    assert.ok(items[0].guidance.includes(step));
    assert.equal(items[0].session, null);
    const parked = await snapshot(store);
    await assert.rejects(park('1'), /revision conflict/);
    assert.deepEqual(await park('2'), result);
    assert.deepEqual(await snapshot(store), parked);
    assert.equal(plain(await claims.status()).claim, null);
    assert.equal(plain(await claims.select('other', 1n, true)).job.status, 'ready');
  }
});

test('rechecking a CAPTCHA replaces one generic step without losing pending work', async t => {
  const { nativeFixture } = await import('./exclusive_file_lock_support.mjs');
  const { setup, cli, plain, read: readStore } = await import('./workspace_native_claims_support.mjs');
  const { text, fromJSON } = await import('../runtime/contracts/workspace/values.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root: store, claims } = await setup(fixture, 'retained-captcha');
  await claims.select('job', 1n, true);
  const { token } = plain(await claims.acquire('job', text('fixture'), 2n));
  await claims.handoff('job', text(token), 'needs_info', fromJSON({ status: 'active',
    handoffChecklist: ['captcha', 'required_question'],
    blockers: [{ type: 'browser_handoff', code: 'captcha-required' }] }), 3n);
  const args = ['--id', 'job', '--expected-revision', '4'];
  for (let index = 0; index < 2; index++) {
    const state = await cli(fixture, store, 'application-sign-in-status', args);
    await cli(fixture, store, 'application-sign-in-park',
      [...args, '--reason', 'captcha', '--expected-session-revision', state.sessionRevision]);
    const saved = await readStore(store, 'sessions/job.json');
    assert.deepEqual(saved.handoffChecklist, ['required_question', 'sign_in_captcha']);
  }
});

test('a pre-claim step belongs to its pause, even with a previous attempt on file', async t => {
  const { nativeFixture } = await import('./exclusive_file_lock_support.mjs');
  const { setup, cli, plain } = await import('./workspace_native_claims_support.mjs');
  const { text, fromJSON } = await import('../runtime/contracts/workspace/values.js');
  const { JobTransitionsService } = await import('../runtime/workspace-core/job-transitions.js');
  const { WorkspaceProjectionsService } = await import('../runtime/workspace-core/workspace-projections.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  for (const previous of [false, true]) {
    const { root, claims, repository } = await setup(fixture, 'previous-' + previous);
    if (previous) {
      await claims.select('job', 1n, true);
      const { token } = plain(await claims.acquire('job', text('fixture'), 2n));
      await claims.handoff('job', text(token), 'needs_info', fromJSON({ status: 'active',
        blockers: [{ type: 'browser_handoff', code: 'login-required' }] }), 3n);
      await claims.select('job', 4n, true);
    }
    const service = new WorkspaceProjectionsService(repository);
    const current = previous ? 5n : 1n;
    await cli(fixture, root, 'application-sign-in-park',
      ['--id', 'job', '--expected-revision', String(current), '--reason', 'captcha']);
    const [paused] = plain(await service.attention()).items;
    assert.equal(paused.reasonCode, 'browser_action_required');
    assert.match(paused.guidance, /Complete the CAPTCHA/);
    await claims.select('job', current + 1n, true);
    await new JobTransitionsService(repository).transition('job', 'needs_info', current + 2n);
    const [later] = plain(await service.attention()).items;
    assert.equal(later.reasonCode, 'needs_information');
    assert.doesNotMatch(later.guidance, /CAPTCHA/);
  }
});

test('a new phone check leaves unrelated verification and upload reminders intact', async t => {
  const { nativeFixture } = await import('./exclusive_file_lock_support.mjs');
  const { setup, cli, plain, read: readStore } = await import('./workspace_native_claims_support.mjs');
  const { text, fromJSON } = await import('../runtime/contracts/workspace/values.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root, claims } = await setup(fixture, 'other-verification');
  await claims.select('job', 1n, true);
  const { token } = plain(await claims.acquire('job', text('fixture'), 2n));
  await claims.handoff('job', text(token), 'needs_info', fromJSON({ status: 'active',
    handoffChecklist: ['verification', 'resume_upload'] }), 3n);
  const args = ['--id', 'job', '--expected-revision', '4'];
  const state = await cli(fixture, root, 'application-sign-in-status', args);
  await cli(fixture, root, 'application-sign-in-park',
    [...args, '--reason', 'phone', '--expected-session-revision', state.sessionRevision]);
  const saved = await readStore(root, 'sessions/job.json');
  assert.deepEqual(saved.handoffChecklist, ['verification', 'resume_upload', 'sign_in_phone']);
});

test('returning to a parked email gate preserves a second verification control', async t => {
  const { nativeFixture } = await import('./exclusive_file_lock_support.mjs');
  const { setup, cli, plain, read: readStore } = await import('./workspace_native_claims_support.mjs');
  const { text, fromJSON } = await import('../runtime/contracts/workspace/values.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root, claims } = await setup(fixture, 'multiple-verifications');
  await claims.select('job', 1n, true);
  const { token } = plain(await claims.acquire('job', text('fixture'), 2n));
  await claims.handoff('job', text(token), 'needs_info', fromJSON({ status: 'active',
    handoffChecklist: ['verification', 'verification'],
    blockers: [{ type: 'browser_handoff', code: 'email-verification-required' }] }), 3n);
  const args = ['--id', 'job', '--expected-revision', '4'];
  for (const reason of ['email', 'interrupted', 'email']) {
    const state = await cli(fixture, root, 'application-sign-in-status', args);
    await cli(fixture, root, 'application-sign-in-park',
      [...args, '--reason', reason, '--expected-session-revision', state.sessionRevision]);
    const saved = await readStore(root, 'sessions/job.json');
    assert.deepEqual(saved.handoffChecklist, ['verification', 'sign_in_' + reason]);
  }
});
