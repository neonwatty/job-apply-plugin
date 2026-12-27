import assert from 'node:assert/strict';
import test from 'node:test';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, plain, read, write, snapshot, readyPacket, cli } from './workspace_native_claims_support.mjs';
import { ApplicationAuthorityService } from '../runtime/workspace-core/application-authority.js';
import { ApplicationRunsService } from '../runtime/workspace-core/application-runs.js';
import { JobsService } from '../runtime/workspace-core/jobs.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';
import { jobsHttp } from '../runtime/workspace-core/jobs-http.js';
import { fromJSON, text } from '../runtime/contracts/workspace/values.js';

const interrupts = overrides => ({missingOrUncertainData:false,captcha:false,mfa:false,emailVerification:false,
  providerLegalConsent:false,unsupportedControls:false,unexpectedDestination:false,ambiguity:false,finalAction:false,...overrides});
const authorityInput = (mode='autofill_to_review',ids=['job']) => ({mode,runId:'run-fixture',jobIds:ids,
  sensitiveAnswerRefs:[],durationMinutes:120});
const evaluation = (token,overrides={}) => ({jobId:'job',claimToken:token,destinationUrl:'https://example.invalid/application/page-2',
  operations:['fill_canonical_profile','upload_managed_resume','navigate_non_final'],answerRefs:[],sensitiveAnswerRefs:[],
  interrupts:interrupts(),...overrides});

test('native application authority is revisioned, claim-bound, redacted, and final-action safe', {timeout:60000}, async t => {
  const fixture=await nativeFixture(); t.after(()=>fixture.cleanup());
  const state=await setup(fixture,'application-authority'), service=new ApplicationAuthorityService(state.repository,()=>state.clock.now);

  await t.test('missing document is Guided without a write',async()=>{
    const before=await snapshot(state.root),status=plain(await service.status());
    assert.deepEqual(status,{mode:'guided',status:'active',authorizationId:null,expiresAt:null,runId:null,jobIds:[],sensitiveAnswerRefs:[],revision:0});
    assert.deepEqual(await snapshot(state.root),before);
    await assert.rejects(access(join(state.root,'application-authority.json')),{code:'ENOENT'});
  });

  await t.test('legacy Python authority is fail-closed to Guided and replaced only on approval',async()=>{
    const other=await setup(fixture,'application-authority-legacy');
    await write(other.root,'application-authority.json',{schemaVersion:1,activeAuthorityId:'application-authority-00000000-0000-4000-8000-000000000001',
      authorities:{'application-authority-00000000-0000-4000-8000-000000000001':{
        authorizationId:'application-authority-00000000-0000-4000-8000-000000000001',mode:'fill_to_review',status:'active',revision:1,
        issuedAt:'2026-09-10T10:00:00Z',expiresAt:'2026-09-10T14:00:00Z',revokedAt:null,
        jobBindings:[{jobId:'job',approvedJobRevision:1,destinationOrigin:'https://example.invalid',resumeId:'resume',resumeRevision:1}],
        workerIds:['legacy-worker'],sensitiveFieldClasses:[]}},
      metadata:{revision:4,createdAt:'2026-09-10T10:00:00Z',updatedAt:'2026-09-10T10:00:00Z'}});
    const authority=new ApplicationAuthorityService(other.repository,()=>other.clock.now);
    assert.deepEqual(plain(await authority.status()),{mode:'guided',status:'active',authorizationId:null,expiresAt:null,
      runId:null,jobIds:[],sensitiveAnswerRefs:[],revision:4});
    const legacy=await read(other.root,'application-authority.json');assert.equal(legacy.authorities[legacy.activeAuthorityId].mode,'fill_to_review');
    await other.claims.select('job',1n,true);
    const active=plain(await authority.set(fromJSON(authorityInput()),4n));assert.equal(active.mode,'autofill_to_review');assert.equal(active.revision,5);
    assert.equal(JSON.stringify(await read(other.root,'application-authority.json')).includes('workerIds'),false);
  });

  let token;
  await t.test('one exact Ready job authorizes only its live claim and destination',async()=>{
    await state.claims.select('job',1n,true);
    const active=plain(await service.set(fromJSON(authorityInput()),0n));
    assert.equal(active.mode,'autofill_to_review');assert.equal(active.revision,1);assert.deepEqual(active.jobIds,['job']);
    assert.doesNotMatch(JSON.stringify(await read(state.root,'application-authority.json')),/PRIVATE-|claimToken|tokenHash/);
    const acquired=plain(await state.claims.acquire('job',text('Authority worker'),2n));token=acquired.token;
    const allowed=plain(await service.evaluate(fromJSON(evaluation(token))));
    assert.equal(allowed.authorized,true);assert.equal(allowed.mode,'autofill_to_review');
    const wrongClaim=plain(await service.evaluate(fromJSON(evaluation('wrong'))));
    assert.deepEqual({authorized:wrongClaim.authorized,reasonCode:wrongClaim.reasonCode},{authorized:false,reasonCode:'claim_missing_or_expired'});
    const wrongOrigin=plain(await service.evaluate(fromJSON(evaluation(token,{destinationUrl:'https://other.invalid/application'}))));
    assert.equal(wrongOrigin.reasonCode,'unexpected_destination');
  });

  await t.test('every final action interrupts before authority use and revocation restores Guided',async()=>{
    const before=await readFile(join(state.root,'application-authority.json'),'utf8');
    const denied=plain(await service.evaluate(fromJSON(evaluation(token,{interrupts:interrupts({finalAction:true})}))));
    assert.deepEqual(denied,{authorized:false,mode:'guided',reasonCode:'final_action_manual',interrupt:true});
    assert.equal(await readFile(join(state.root,'application-authority.json'),'utf8'),before);
    const guided=plain(await service.revoke(1n));assert.equal(guided.mode,'guided');assert.equal(guided.revision,2);
    await assert.rejects(()=>service.revoke(1n),/revision conflict/);
  });

  await t.test('canonical profile changes invalidate previously granted authority',async()=>{
    const other=await setup(fixture,'application-authority-profile-revision');
    const authority=new ApplicationAuthorityService(other.repository,()=>other.clock.now);
    await other.claims.select('job',1n,true);await authority.set(fromJSON(authorityInput()),0n);
    const acquired=plain(await other.claims.acquire('job',text('Profile revision worker'),2n));
    await new ProfileService(other.repository,()=>other.clock.now).patch(fromJSON({name:'Updated owner'}),1n,'user');
    const status=plain(await authority.status());assert.equal(status.mode,'guided');assert.equal(status.status,'stale');
    const denied=plain(await authority.evaluate(fromJSON(evaluation(acquired.token))));
    assert.deepEqual({authorized:denied.authorized,reasonCode:denied.reasonCode},{authorized:false,reasonCode:'canonical_data_changed'});
  });

  await t.test('Autofill to Review is consumed in the durable review handoff journal',async()=>{
    const other=await setup(fixture,'application-authority-consumption');
    const authority=new ApplicationAuthorityService(other.repository,()=>other.clock.now);
    await other.claims.select('job',1n,true);await authority.set(fromJSON(authorityInput()),0n);
    const acquired=plain(await other.claims.acquire('job',text('Review worker'),2n));
    const review={status:'review',readinessInput:readyPacket(3)};
    const handed=plain(await other.claims.handoff('job',text(acquired.token),'awaiting_review',fromJSON(review),3n));
    assert.equal(handed.job.status,'awaiting_review');
    const status=plain(await authority.status());assert.equal(status.mode,'guided');assert.equal(status.revision,2);
    const stored=await read(other.root,'application-authority.json');
    assert.equal(stored.authorities[stored.activeAuthorityId]?.status,undefined);
    assert.equal(Object.values(stored.authorities)[0].status,'consumed');
    assert.equal((await read(other.root,'coordinator-journal.json')).operation,null);
  });

  await t.test('Campaign to Review exposes deterministic sequential progress and stop controls',async()=>{
    const other=await setup(fixture,'application-authority-campaign');
    const authority=new ApplicationAuthorityService(other.repository,()=>other.clock.now);
    await other.claims.select('job',1n,true);await other.claims.select('other',1n,true);
    const active=plain(await authority.set(fromJSON(authorityInput('campaign_to_review',['other','job'])),0n));
    assert.equal(active.mode,'campaign_to_review');assert.deepEqual(active.jobIds,['job','other']);
    let progress=plain(await authority.progress());assert.equal(progress.counts.ready,2);assert.equal(progress.nextJob.jobId,'job');
    const paused=plain(await authority.control('pause',1n));assert.equal(paused.status,'paused');assert.equal(paused.revision,2);
    await assert.rejects(()=>authority.control('pause',2n),/current state/);
    assert.equal(plain(await authority.progress()).nextJob,null);
    const resumed=plain(await authority.control('resume',2n));assert.equal(resumed.status,'active');assert.equal(resumed.revision,3);
    const acquired=plain(await other.claims.acquire('job',text('Campaign worker'),2n));
    progress=plain(await authority.progress());assert.equal(progress.counts.inProgress,1);assert.equal(progress.nextJob.jobId,'other');
    const different = plain(await authority.evaluate(fromJSON(evaluation(acquired.token, { destinationUrl: 'https://example.invalid/other' }))));
    assert.equal(different.reasonCode, 'unexpected_destination');
    const decision = plain(await authority.evaluate(fromJSON(evaluation(acquired.token, { destinationUrl: acquired.job.url }))));
    assert.equal(decision.authorized, true);
    const stopped=plain(await authority.control('stop',3n));assert.equal(stopped.mode,'guided');assert.equal(stopped.revision,4);
    assert.equal(plain(await authority.progress()).nextJob,null);
  });

  await t.test('campaign progress fails closed when its application run changes or completes',async()=>{
    const updated=await setup(fixture,'application-authority-run-update');
    const updatedAuthority=new ApplicationAuthorityService(updated.repository,()=>updated.clock.now);
    await updated.claims.select('job',1n,true);await updated.claims.select('other',1n,true);
    await updatedAuthority.set(fromJSON(authorityInput('campaign_to_review',['job','other'])),0n);
    const runs=new ApplicationRunsService(updated.repository,()=>updated.clock.now);
    await runs.update('run-fixture',1n,fromJSON({jobIds:['other']}));
    const stale=plain(await updatedAuthority.progress());
    assert.equal(stale.mode,'guided');assert.equal(stale.status,'stale');assert.deepEqual(stale.jobs,[]);assert.equal(stale.nextJob,null);

    const completed=await setup(fixture,'application-authority-run-complete');
    const completedAuthority=new ApplicationAuthorityService(completed.repository,()=>completed.clock.now);
    await completed.claims.select('job',1n,true);await completedAuthority.set(fromJSON(authorityInput('campaign_to_review',['job'])),0n);
    await new ApplicationRunsService(completed.repository,()=>completed.clock.now).complete('run-fixture',1n);
    const ended=plain(await completedAuthority.progress());
    assert.equal(ended.mode,'guided');assert.equal(ended.status,'stale');assert.deepEqual(ended.jobs,[]);assert.equal(ended.nextJob,null);
  });

  await t.test('expired authority exposes no runnable campaign queue',async()=>{
    const other=await setup(fixture,'application-authority-expired');
    const authority=new ApplicationAuthorityService(other.repository,()=>other.clock.now);
    await other.claims.select('job',1n,true);await authority.set(fromJSON(authorityInput('campaign_to_review',['job'])),0n);
    other.clock.now='2026-09-11T12:00:01Z';
    const progress=plain(await authority.progress());assert.equal(progress.mode,'guided');assert.equal(progress.status,'expired');
    assert.deepEqual(progress.jobs,[]);assert.equal(progress.nextJob,null);assert.equal(progress.counts.ready,0);
  });

  await t.test('HTTP and CLI expose the same optimistic concurrency contract',async()=>{
    const other=await setup(fixture,'application-authority-transports');
    await other.claims.select('job',1n,true);
    const jobs=new JobsService(other.repository,()=>other.clock.now);
    const call=(method,path,payload)=>jobsHttp(jobs,other.repository,method,path,payload===undefined?'':JSON.stringify(payload));
    const projection=JSON.parse((await call('GET','/api/automation')).body);
    assert.equal(projection.applicationAuthority.mode,'guided');
    const set=await call('POST','/api/application-authority',{authority:authorityInput(),expectedRevision:0});
    assert.equal(set.status,200,set.body);assert.equal(JSON.parse(set.body).revision,1);
    const conflict=await call('POST','/api/application-authority',{authority:authorityInput(),expectedRevision:0});
    assert.equal(conflict.status,409);
    const status=await cli(fixture,other.root,'application-authority-status');assert.equal(status.mode,'autofill_to_review');
    const revoked=await cli(fixture,other.root,'application-authority-revoke',['--expected-revision','1']);
    assert.equal(revoked.mode,'guided');assert.equal(revoked.revision,2);
  });
});

test('explicit sensitive grants accept saved sensitive states and bind the exact revision', async () => {
  const { AnswersService } = await import('../runtime/workspace-core/answers.js');
  const fixture = await nativeFixture();
  try {
    for (const typed of [false, true]) {
      const state = await setup(fixture, `sensitive-grant-${typed}`);
      const answers = new AnswersService(state.repository, () => state.clock.now);
      const saved = plain(await answers.put(fromJSON({ key: 'private', question: 'Sensitive fixture?',
        state: 'sensitive', value: typed ? 'I am not a veteran' : 'Private synthetic value',
        sensitivity: 'high', scope: typed ? { country: 'US' } : {},
        ...(typed ? { fieldClass: 'veteran_status', answerIntent: { kind: 'veteran_status', status: 'not_a_veteran' } } : {}),
      }), true));
      await state.claims.select('job', 1n, true);
      const service = new ApplicationAuthorityService(state.repository, () => state.clock.now);
      await service.set(fromJSON(authorityInput()), 0n);
      const acquired = plain(await state.claims.acquire('job', text('Sensitive grant worker'), 2n));
      const check = overrides => service.evaluate(fromJSON(evaluation(acquired.token, overrides))).then(plain);
      assert.equal((await check({ sensitiveAnswerRefs: ['private'] })).reasonCode, 'sensitive_current_use_not_approved');
      await service.set(fromJSON({ ...authorityInput(), sensitiveAnswerRefs: ['private'] }), 1n);
      const allowed = await check({ sensitiveAnswerRefs: ['private'] });
      assert.equal(allowed.authorized, true);
      assert.doesNotMatch(JSON.stringify(allowed), /Private synthetic value|I am not a veteran|answerIntent/);
      assert.equal((await check({ answerRefs: ['private'] })).reasonCode, 'answer_not_confirmed_non_sensitive');
      assert.equal((await check({ sensitiveAnswerRefs: ['private'], interrupts: interrupts({ providerLegalConsent: true }) })).authorized, false);
      await answers.update('private', fromJSON({ question: 'Updated sensitive fixture?' }), BigInt(saved.revision));
      assert.equal((await check({ sensitiveAnswerRefs: ['private'] })).reasonCode, 'sensitive_current_use_not_approved');
    }
  } finally { await fixture.cleanup(); }
});

test('only an owner-enabled standalone CAPTCHA can interrupt and resume a scoped fill', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  for (const source of ['agent', 'user']) {
    const state = await setup(fixture, 'captcha-' + source);
    const service = new ApplicationAuthorityService(state.repository, () => state.clock.now);
    const profile = new ProfileService(state.repository, () => state.clock.now);
    const patch = fromJSON({ applicationPreferences: { allowCaptcha: true } });
    const initial = plain(await profile.inspect());
    const imported = plain(await profile.patch(patch, 1n, 'agent'));
    const saved = source === 'agent' ? imported : plain(await profile.patch(patch, 2n, 'user'));
    assert.equal(saved.factProvenance['/applicationPreferences/allowCaptcha'].source, source);
    assert.deepEqual(saved.profile, { ...initial.profile, applicationPreferences: {
      ...initial.profile.applicationPreferences, allowCaptcha:true,
    } });
    await assert.rejects(profile.patch(patch, 1n, 'user'), /revision conflict/);
    await new ApplicationRunsService(state.repository, () => state.clock.now)
      .update('run-fixture', 1n, fromJSON({ jobIds: ['job'] }));
    await state.claims.select('job', 1n, true);
    await service.set(fromJSON(authorityInput()), 0n);
    const { token } = plain(await state.claims.acquire('job', text('Challenge worker'), 2n));
    const challenge = { operations:['solve_captcha'], interrupts:interrupts({ captcha:true }),
      destinationUrl:'https://example.invalid/job', challenge:{state:'present', draftIntact:true, authorityRevision:1} };
    const check = async changes => plain(await service.evaluate(fromJSON(evaluation(token, { ...challenge, ...changes }))));
    for (const flag of Object.keys(interrupts()).filter(key => key !== 'captcha')) {
      assert.equal((await check({ interrupts:interrupts({ captcha:true, [flag]:true }) })).authorized, false);
    }
    for (const op of [['fill_canonical_profile'], ['solve_captcha','navigate_non_final']]) {
      assert.equal((await check({ operations:op })).authorized, false);
    }
    for (const change of [{ answerRefs:['other'] }, { sensitiveAnswerRefs:['other'] },
      { destinationUrl:'https://other.invalid/jobs' }, { claimToken:'invalid' }]) {
      assert.equal((await check(change)).authorized, false);
    }
    await assert.rejects(check({ interrupts:interrupts() }), /operations are invalid/);
    assert.equal((await check()).authorized, source === 'user');
    await profile.patch(fromJSON({ applicationPreferences:{ allowCaptcha:false } }), BigInt(saved.revision), 'user');
    assert.equal((await check()).authorized, false);
  }
});

test('editing a browser preference does not promote a parent stamp into CAPTCHA permission', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const state = await setup(fixture, 'captcha-parent');
  const profile = new ProfileService(state.repository);
  const before = plain(await profile.inspect());
  const parent = plain(await profile.replace(fromJSON({
    ...before.profile, applicationPreferences:{ allowCaptcha:true, submitAfterApproval:true },
  }), BigInt(before.revision), 'user'));
  const path = '/applicationPreferences/allowCaptcha';
  assert.equal(parent.factProvenance[path], undefined);
  const next = plain(await profile.patch(fromJSON({ applicationPreferences:{ preferredBrowser:'chrome' } }),
    BigInt(parent.revision), 'user'));
  assert.equal(next.factProvenance[path], undefined);
  const enabled = plain(await profile.patch(fromJSON({ applicationPreferences:{ allowCaptcha:true } }),
    BigInt(next.revision), 'user'));
  assert.equal(enabled.factProvenance[path].source, 'user');
  assert.equal(enabled.factProvenance['/applicationPreferences/submitAfterApproval'], undefined);
  assert.equal(enabled.profile.applicationPreferences.submitAfterApproval, true);
  assert.equal(enabled.profile.applicationPreferences.preferredBrowser, 'chrome');
});

test('manual sign-in is the default and only an exact owner opt-out enables an individual Guided job', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { repository, root, claims } = await setup(fixture, 'session-choice');
  await new ApplicationRunsService(repository).update('run-fixture',1n,fromJSON({jobIds:['job']}));
  const profile = new ProfileService(repository);
  const inspect = (id = 'job', rev = 1) => cli(fixture, root, 'application-sign-in-status',
    ['--id', id, '--expected-revision', String(rev)]);
  const status = async (...args) => {
    const { requireManualSignIn, allowExistingGoogleSignIn } = await inspect(...args);
    return { requireManualSignIn, allowExistingGoogleSignIn };
  };
  const manual = { requireManualSignIn:true, allowExistingGoogleSignIn:false };
  const allowed = { requireManualSignIn:false, allowExistingGoogleSignIn:true };
  const path = '/applicationPreferences/requireManualSignIn';
  const patch = value => fromJSON({ applicationPreferences:{ requireManualSignIn:value } });
  const before = await snapshot(root);
  assert.deepEqual(await status(), manual);
  assert.deepEqual(await snapshot(root), before);
  await assert.rejects(status('job', 2), /revision conflict/);
  await assert.rejects(cli(fixture, root, 'application-sign-in-status', ['--id','job']));
  const initial = plain(await profile.inspect());
  const imported = plain(await profile.patch(patch(false), BigInt(initial.revision), 'migration'));
  assert.deepEqual(await status(), manual);
  const accepted = plain(await profile.patch(patch(false), BigInt(imported.revision), 'user'));
  assert.equal(accepted.factProvenance[path].source, 'user');
  assert.equal(accepted.revision, imported.revision + 1);
  assert.deepEqual(accepted.profile, imported.profile);
  assert.equal((await inspect()).allowExistingGoogleSignIn,false);
  const configured=plain(await profile.patch(fromJSON({applicationPreferences:{
    approvedGoogleAccounts:['owner@example.invalid'],allowGoogleSignIn:true,shareGoogleProfile:true,
  }}),BigInt(accepted.revision),'user'));
  assert.deepEqual(await status(), allowed);
  await assert.rejects(profile.patch(patch(true), BigInt(imported.revision), 'user'), /revision conflict/);
  assert.deepEqual(plain(await profile.inspect()), configured);
  const saved = plain(await profile.patch(fromJSON({ applicationPreferences:{ allowCaptcha:true, preferredBrowser:'chrome' } }),
    BigInt(configured.revision), 'user'));
  assert.deepEqual(await status(), allowed);
  const disabled = plain(await profile.patch(patch(true), BigInt(saved.revision), 'user'));
  assert.deepEqual(disabled.profile, { ...saved.profile, applicationPreferences:{
    ...saved.profile.applicationPreferences, requireManualSignIn:true,
  } });
  assert.deepEqual(await status(), manual);
  await assert.rejects(profile.patch(patch(false), BigInt(disabled.revision), 'agent'), /user-provenanced/);
  const malformed = plain(await profile.patch(patch(0), BigInt(disabled.revision), 'user'));
  assert.deepEqual(await status(), manual);
  await profile.patch(patch(false), BigInt(malformed.revision), 'user');
  assert.deepEqual(await status(), allowed);
  const selected = plain(await claims.select('job', 1n, true)).job;
  assert.deepEqual(await status('job', selected.revision), allowed);
  await new ApplicationAuthorityService(repository).set(fromJSON(authorityInput()), 0n);
  assert.deepEqual(await status('job', selected.revision), { ...allowed, allowExistingGoogleSignIn:false });
  const acquired = plain(await claims.acquire('job', text('Fixture'), BigInt(selected.revision)));
  await assert.rejects(status('job', acquired.job.revision), /claim|worker|attempt|progress/);
});

test('a parent provenance stamp and sibling edits cannot silently authorize Google sign-in', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { repository, root } = await setup(fixture,'manual-sign-in-parent');
  const profile = new ProfileService(repository);
  const before = plain(await profile.inspect());
  const parent = plain(await profile.replace(fromJSON({
    ...before.profile, applicationPreferences:{ requireManualSignIn:false },
  }), BigInt(before.revision), 'user'));
  const patch = await profile.patch(fromJSON({ applicationPreferences:{ preferredBrowser:'chrome' } }),
    BigInt(parent.revision), 'user');
  assert.equal(plain(patch).factProvenance['/applicationPreferences/requireManualSignIn'], undefined);
  const check = id => cli(fixture, root, 'application-sign-in-status',['--id',id,'--expected-revision','1']);
  assert.equal((await check('job')).requireManualSignIn, true);
  await profile.patch(fromJSON({ applicationPreferences:{ requireManualSignIn:false,
    approvedGoogleAccounts:['owner@example.invalid'],allowGoogleSignIn:true,shareGoogleProfile:true } }), BigInt(plain(patch).revision), 'user');
  await new ApplicationRunsService(repository).update('run-fixture',1n,fromJSON({jobIds:['other']}));
  assert.equal((await check('job')).allowExistingGoogleSignIn, false);
  assert.equal((await check('other')).allowExistingGoogleSignIn, true);
});

test('Guided sign-in checks current grants at every boundary and parks only the blocked row', async t => {
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root,repository,claims } = await setup(fixture,'scoped-sign-in');
  await new ApplicationRunsService(repository).update('run-fixture',1n,fromJSON({jobIds:['job']}));
  const profile = new ProfileService(repository);
  const account = 'fixture@example.invalid';
  const site = 'https://example.invalid';
  const args = ['--id','job','--expected-revision','1'];
  const initial = plain(await profile.inspect());
  const grants = {requireManualSignIn:false,approvedGoogleAccounts:[account,'second@example.invalid'],allowGoogleSignIn:true,
    shareGoogleProfile:true,createJobAccounts:true,allowGmailCodes:true};
  const patch = async (preferences,base,source = 'user') => plain(await profile.patch(
    fromJSON({applicationPreferences:preferences}),BigInt(base.revision),source));
  const status = () => cli(fixture,root,'application-sign-in-status',args);
  const imported = await patch(grants,initial,'migration');
  assert.equal((await status()).allowGmailCodes,false);
  const accepted = await patch(grants,imported);
  assert.deepEqual(accepted.profile,imported.profile);
  for (const key of Object.keys(grants)) assert.equal(accepted.factProvenance['/applicationPreferences/'+key].source,'user');
  assert.equal((await status()).allowGmailCodes,true);
  await assert.rejects(patch({approvedGoogleAccounts:[account,account.toUpperCase()]},accepted),/invalid authentication/);
  await assert.rejects(patch({allowGmailCodes:false},imported),/revision conflict/);
  const before = await snapshot(root);
  const event = {host:'codex',browser:'chrome',browserProfile:'matched',draftVerified:true,postingUrl:site+'/job',postingVerified:true,
    stage:'choose',account,intendedAccount:account,accounts:['another@example.invalid',account],site,returnVerified:true,
    risk:'none',signup:true,scope:'basic',provider:'https://accounts.google.com',agentTabs:4,opensTab:true,
    profileRevision:accepted.revision,attempts:0};
  const check = changes => cli(fixture,root,'application-sign-in-check',args,{...event,...changes});
  assert.deepEqual(await check({}),{action:'choose'});
  for (const [changes,reason] of [
    [{accounts:[account,account]},'identity'], [{account:'other@example.invalid'},'identity'],
    [{stage:'return',account:'second@example.invalid',postingVerified:true,gateGone:true,postingUrl:site+'/job'},'identity'],
    [{scope:'drive'},'consent'], [{agentTabs:5},'tabs'], [{attempts:1},'interrupted'],
    [{site:'https://unrelated.invalid'},'destination'], [{returnVerified:false},'destination'],
    [{stage:'return',postingVerified:true,gateGone:true,postingUrl:site+'/other'},'destination'],
  ]) assert.equal((await check(changes)).reason,reason);
  assert.deepEqual(await check({stage:'return',postingVerified:true,gateGone:true,postingUrl:site+'/job'}),{action:'resume'});
  await assert.rejects(check({code:'SYNTHETIC-SECRET'}),error=>!error.message.includes('SYNTHETIC-SECRET'));
  assert.deepEqual(await snapshot(root),before);
  const revoked = await patch({createJobAccounts:false},accepted);
  assert.equal((await check({})).reason,'permission');
  assert.equal((await check({profileRevision:revoked.revision})).reason,'permission');
  assert.equal((await check({profileRevision:revoked.revision,signup:false})).action,'choose');
  const removed = await patch({approvedGoogleAccounts:[]},revoked);
  assert.equal((await check({profileRevision:removed.revision})).reason,'identity');
  const blocked = await cli(fixture,root,'application-sign-in-park',[...args,'--reason','phone']);
  assert.deepEqual(blocked,{id:'job',status:'needs_info',reason:'phone',claim:null,revision:2});
  await assert.rejects(check({}),/revision conflict/);
  const jobs = (await read(root,'jobs.json')).jobs;
  assert.match(jobs.job.notes,/Verify your phone/);
  const retry = ['--id','job','--expected-revision','2'];
  assert.deepEqual(await cli(fixture,root,'application-sign-in-park',[...retry,'--reason','phone']),blocked);
  const restored = await patch({approvedGoogleAccounts:[account]},removed);
  assert.deepEqual(await cli(fixture,root,'application-sign-in-check',retry,
    {...event,profileRevision:restored.revision,signup:false}),{action:'choose'});
  assert.equal((await read(root,'jobs.json')).jobs.job.status,'needs_info');
  assert.equal(jobs.other.revision,1);
  await new ApplicationRunsService(repository).update('run-fixture',2n,fromJSON({jobIds:['job','other']}));
  assert.equal(plain(await claims.select('other',1n,true)).job.status,'ready');
  assert.doesNotMatch(JSON.stringify(await snapshot(root)),/SYNTHETIC-SECRET|another@example/);
});

test('isolated browser and mailbox exercise the authentication decisions without storing a code', async t => {
  const {chromium} = await import('playwright');
  const browser = await chromium.launch({headless:true});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const fixture = await nativeFixture();
  t.after(()=>fixture.cleanup());
  const {repository,root} = await setup(fixture,'auth-mail');
  await new ApplicationRunsService(repository).update('run-fixture',1n,fromJSON({jobIds:['job']}));
  const {applicationSignInStatus} = await import('../runtime/workspace-core/application-sign-in.js');
  const profile = new ProfileService(repository);
  const account = 'fixture@example.invalid', site = 'https://example.invalid';
  const setupGrants = async prefs => plain(await profile.patch(fromJSON({applicationPreferences:prefs}),
    BigInt(plain(await profile.inspect()).revision),'user'));
  const grants = await setupGrants({approvedGoogleAccounts:[account],allowGmailCodes:true,allowGoogleSignIn:true,
    shareGoogleProfile:true,createJobAccounts:true,requireManualSignIn:false});
  const current = Date.now();
  const observation = {host:'codex',browser:'chrome',browserProfile:'matched',draftVerified:true,postingUrl:site+'/job',postingVerified:true,
    stage:'request-code',profileRevision:grants.revision,site,returnVerified:true,risk:'none',
    account,intendedAccount:account,signup:true,agentTabs:1,opensTab:false,attempts:0,mailbox:account,recipient:account,issuer:site,
    purpose:'job-site',senderDomain:'notify.example.invalid',issuedAt:current-500,expiresAt:current+60000};
  const actions = [];
  const decide = async extra => {
    const result = plain(await applicationSignInStatus(repository,'job',1n,fromJSON({...observation,...extra})));
    actions.push(result);
    return result;
  };
  const mailbox = [{receivedAt:current,code:'912047'}];
  let reads=0,entries=0,requests=0;
  await page.route(site+'/**',route=>route.fulfill({contentType:'text/html',body:
    '<button onclick="this.hidden=true;document.querySelector(\'form\').hidden=false">Get code</button>'+
    '<form hidden><input aria-label="Site code"><button type="button">Verify</button></form>'+
    '<output></output><script>document.querySelector("form button").onclick=()=>{'+
    'const ok = document.querySelector("input").value === "912047";'+
    'document.querySelector("form").hidden=ok;'+
    'document.querySelector("output").textContent=ok?"fixture@example.invalid":"Code rejected";'+
    'if(ok) document.body.insertAdjacentHTML("beforeend","<h1>Synthetic Engineer</h1>");}</script>'}));
  await page.goto(site+'/job');
  if ((await decide({})).action==='request-code') {
    requests++;
    await page.getByText('Get code').click();
  }
  assert.equal(await page.getByLabel('Site code').isVisible(),true);
  const run = async (extra={},beforeEntry=async()=>{},beforeRead=async()=>{}) => {
    if ((await decide({stage:'lookup',...extra})).action!=='lookup') return;
    await beforeRead();
    if ((await decide({stage:'read',matches:mailbox.length,...extra})).action!=='read') return;
    reads++;
    const message = mailbox[0];
    await beforeEntry();
    const result=await decide({stage:'enter',matches:mailbox.length,receivedAt:message?.receivedAt,unused:true,...extra});
    if(result.action!=='enter')return;
    entries++;
    await page.getByLabel('Site code').fill(message.code);
    await page.getByText('Verify').click();
  };
  for(const extra of [{mailbox:'other@example.invalid'},{recipient:'wrong@example.invalid'},{issuer:'https://other.invalid'},
    {senderDomain:'example.invalid.example.org'},{expiresAt:current-10},{issuedAt:current-310000},{purpose:'recovery'},
    {attempts:1},{risk:'security'},{risk:'consent'},{risk:'phone'},{risk:'interrupted'}])await run(extra);
  assert.equal(reads,0);
  for(const extra of [{matches:0},{matches:2},{unused:false},{receivedAt:current-600}])await run(extra);
  assert.equal(entries,0);
  await run({},async()=>{await setupGrants({allowGmailCodes:false});});
  assert.equal(entries,0);
  const revoked = plain(await profile.inspect());
  await run({profileRevision:revoked.revision});
  assert.equal(reads,3);
  observation.profileRevision=(await setupGrants({allowGmailCodes:true})).revision;
  await run({},undefined,async()=>{await setupGrants({allowGmailCodes:false});});
  assert.equal(reads,3);
  const fresh = await setupGrants({allowGmailCodes:true});
  observation.profileRevision=fresh.revision;
  const returned = async () => decide({stage:'return',postingUrl:page.url(),
    postingVerified:await page.getByRole('heading',{name:'Synthetic Engineer'}).isVisible(),
    gateGone:!await page.getByLabel('Site code').isVisible(),
    account:await page.locator('output').innerText()});
  mailbox[0].code='000000';
  await run();
  assert.equal(await page.locator('output').innerText(),'Code rejected');
  assert.equal((await returned()).action,'park');
  await run({attempts:1});
  assert.equal(entries,1);
  // Independent fresh challenge after resolving the first blocker.
  await page.reload();
  observation.issuedAt=Date.now();
  observation.expiresAt=observation.issuedAt+60000;
  assert.equal((await decide({})).action,'request-code');
  await page.getByText('Get code').click();
  requests++;
  await run();
  assert.equal(entries,1);
  mailbox.splice(0,1,{code:'912047',receivedAt:Date.now()});
  await run();
  assert.equal((await returned()).action,'resume');
  assert.deepEqual({reads,entries,requests},{reads:6,entries:2,requests:2});
  for (const stage of ['google','choose','consent']) {
    const context={stage,accounts:[account],scope:'basic',provider:'https://accounts.google.com'};
    assert.equal((await decide(context)).action,stage);
    assert.equal((await decide({...context,provider:'https://accounts.google.com.example.invalid'})).action,'park');
  }
  assert.doesNotMatch(JSON.stringify([actions,await snapshot(root)]),/912047|notify\.example/);
});
