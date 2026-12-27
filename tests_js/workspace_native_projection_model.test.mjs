import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../apps/companion/components/projection-model.ts', import.meta.url), 'utf8');
const emitted = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
  .replaceAll('../../../src/contracts/workspace/sign-in-actions',new URL('../runtime/contracts/workspace/sign-in-actions.js',import.meta.url).href)
  .replaceAll('../../../src/contracts/workspace/values', new URL('../runtime/contracts/workspace/values.js', import.meta.url).href)
  .replaceAll('../../../src/contracts/workspace/screening-sources', new URL('../runtime/contracts/workspace/screening-sources.js', import.meta.url).href);
const model = await import(`data:text/javascript;base64,${Buffer.from(emitted).toString('base64')}`);
const row = {jobId:'job/a',status:'needs_info',revision:1,priority:0,reasonCode:'needs_information',attentionAt:'2026-09-01T00:00:00Z',missingInformationCount:2,sessionRevision:null,session:null};
test('attention preserves canonical server order and lossless revisions', () => {
 const parsed=model.attentionProjection(JSON.stringify({items:[row,{...row,jobId:'b'}],snapshotSignature:'x'}).replace('"revision":1','"revision":9007199254740993'));
 assert.deepEqual(parsed.items.map(r=>r.jobId), ['job/a','b']);
 assert.equal(parsed.items[0].revision,9007199254740993n);
 assert.equal(model.filterAttention(parsed.items,'browser_action_required').length,0);
});
test('Companion parses and labels closed handoff actions',()=>{
 const checklist=['resume_upload','passport_country','country_of_residence','age_over_18'];
 const parsed=model.attentionProjection(JSON.stringify({items:[{...row,session:{handoffChecklist:checklist}}],snapshotSignature:'x'}));
 assert.deepEqual(parsed.items[0].session.handoffChecklist,checklist);
 assert.equal(parsed.items[0].session.handoffChecklistRecorded,true);
 const cleared=model.attentionProjection(JSON.stringify({items:[{...row,session:{handoffChecklist:[]}}],snapshotSignature:'x'}));
 assert.equal(cleared.items[0].session.handoffChecklistRecorded,true);
 const older=model.attentionProjection(JSON.stringify({items:[{...row,session:{}}],snapshotSignature:'x'}));
 assert.equal(older.items[0].session.handoffChecklistRecorded,false);
 assert.equal(model.handoffActionLabels.resume_upload,'Attach resume');
 const parked=model.attentionProjection(JSON.stringify({items:[{...row,revision:4,session:{
   handoffChecklist:['resume_upload','sign_in_phone'],attemptRevision:3,
   browserHandoff:{state:'required',reasonCode:'owner-upload-required'}
 }}]})).items[0];
 assert.equal(model.isCurrentHandoff(parked.session,parked.revision),true);
 assert.deepEqual(model.recordedFormActions(parked.session),['Attach resume','Verify your phone on the job site.']);
 for (const revision of [5n,6n]) {
   assert.equal(model.isCurrentHandoff(parked.session,revision),false);
   assert.deepEqual(model.savedSignInSteps(parked.session),['Verify your phone on the job site.']);
 }
 assert.deepEqual(model.savedSignInSteps({...parked.session,handoff:'not_required'}),[]);
 const retained={...parked.session,handoff:'ready_for_owner',handoffReason:'final-review-required',
   handoffChecklist:['resume_upload','sign_in_email']};
 assert.deepEqual(model.savedSignInSteps(retained),['Complete email verification on the job site.']);
 assert.equal(model.isCurrentHandoff(retained,6n),false);
 assert.deepEqual(model.handoffChecklistLabels(['resume_upload','required_question','required_question']),['Attach resume','Answer required question (2)']);
 const uploadFallback=model.attentionProjection(JSON.stringify({items:[{...row,session:{
   handoffChecklist:['required_question'],browserHandoff:{state:'required',reasonCode:'owner-upload-required'},
 }}]})).items[0].session;
 assert.deepEqual(model.recordedFormActions(uploadFallback),['Attach resume','Answer required question']);
 assert.throws(()=>model.attentionProjection(JSON.stringify({items:[{...row,session:{handoffChecklist:['PRIVATE_VALUE']}}],snapshotSignature:'x'})));
});
test('Companion distinguishes recorded optional blanks from older reports',()=>{
 const projected=readiness=>model.activityProjection(JSON.stringify({job:{status:'awaiting_review',revision:2},
   session:{revision:3,readiness},claim:{state:'none'},history:[]})).session;
 const current=projected({status:'ready',optionalUnansweredControlIds:['social.x']});
 assert.equal(current.optionalUnansweredRecorded,true);
 assert.deepEqual(current.optionalUnansweredControlIds,['social.x']);
 assert.equal(projected({status:'ready',optionalUnansweredControlIds:[]}).optionalUnansweredRecorded,true);
 assert.equal(projected({status:'ready'}).optionalUnansweredRecorded,false);
 assert.throws(()=>projected({status:'ready',optionalUnansweredControlIds:['social.x','social.x']}));
 assert.throws(()=>projected({status:'ready',optionalUnansweredControlIds:['private value']}));
});
test('Companion projects only known source names recorded for reviewed fields',()=>{
 const projected=readiness=>model.activityProjection(JSON.stringify({job:{status:'awaiting_review',revision:2},
   session:{revision:3,readiness},claim:{state:'none'},history:[]})).session;
 const id='screening.project';
 const review=projected({status:'ready',screeningSourceControlIds:[id],screeningSourcesByControl:{[id]:['github','portfolio']}});
 assert.deepEqual(review.screeningSourcesByControl.get(id),['github','portfolio']);
 assert.deepEqual(projected({status:'ready',linkedinControlIds:[id]}).screeningSourcesByControl.get(id),['linkedin']);
 assert.throws(()=>projected({status:'ready',screeningSourceControlIds:[id],screeningSourcesByControl:{[id]:['https://example.invalid/private']}}));
});
test('malformed attention fails without silently producing an empty queue',()=>{
 for(const items of [null,[{...row,revision:0}],[{...row,missingInformationCount:-1}],[{...row,reasonCode:'secret'}],[row,row]]) assert.throws(()=>model.attentionProjection(JSON.stringify({items,snapshotSignature:'x'})));
});
test('activity strips arbitrary values, tokens, answer identities and approval contents',()=>{
 const activity=model.activityProjection(JSON.stringify({job:{status:'needs_info',revision:1},session:{revision:2,step:'Review',pendingInformation:[{reference:'private-ref',answerKey:'private-key',resolutionEligible:false,sensitive:true,value:'private-value'}],approvals:[{reference:'private-ref',token:'private-token'}]},claim:{state:'expired',token:'private-token'},history:[{event:'opened',status:'saved',at:'2026-09-01'}],value:'private-value'}));
 assert.doesNotMatch(JSON.stringify(activity,(_,v)=>typeof v==='bigint'?String(v):v),/private-/);
 assert.equal(activity.session.pending[0].sensitive,true);
 assert.equal(activity.session.approvalCount,1);
 assert.equal(activity.session.pending[0].approved,true);
});
test('activity rejects malformed revision and eligibility',()=>{
 for(const revision of [0,true,1.5]) assert.throws(()=>model.activityProjection(JSON.stringify({job:{status:'saved',revision},session:null,claim:{state:'none'},history:[]})));
 assert.throws(()=>model.activityProjection(JSON.stringify({job:{status:'saved',revision:1},session:{revision:1,pendingInformation:[{resolutionEligible:'yes'}]},claim:{state:'none'},history:[]})));
});

test('native recovery and review guidance describes only supported authority',()=>{
 assert.match(model.recoveryGuidance.interrupted, /change this interrupted attempt to Needs information/);
 assert.equal(model.attentionGuidance.claimless_interrupted_attempt, model.recoveryGuidance.interrupted);
 assert.doesNotMatch(model.attentionGuidance.claimless_interrupted_attempt, /job-transition/);
 assert.match(model.recoveryGuidance.expired, /reset this expired attempt/);
 assert.match(model.attentionGuidance.awaiting_human_review, /check the draft in your application tab/);
 assert.match(model.attentionGuidance.awaiting_human_review, /After the employer confirms submission, record it in Companion/);
 assert.match(model.attentionGuidance.verify_submission_status, /email code.*original tab.*receipt.*Do not send again/);
});

test('attention and activity allow a null unbound attempt revision but reject malformed bindings',()=>{
 const attention = attemptRevision => model.attentionProjection(JSON.stringify({items:[{...row,session:{attemptRevision}}],snapshotSignature:'x'})).items[0].session;
 const activity = attemptRevision => model.activityProjection(JSON.stringify({job:{status:'needs_info',revision:1},session:{revision:2,attemptRevision},claim:{state:'none'},history:[]})).session;
 for (const project of [attention,activity]) {
   assert.equal(Object.hasOwn(project(null),'attemptRevision'),false);
   assert.equal(Object.hasOwn(project(undefined),'attemptRevision'),false);
   assert.equal(project(3).attemptRevision,3n);
   for (const invalid of [0,-1,true,1.5,'3',{},[]]) assert.throws(()=>project(invalid));
 }
});

test('Companion only describes recorded form checks from the matching agent-attested review', () => {
 const assertions={'required-controls-complete':'passed','validation-clear':'passed','final-action-untouched':'passed'};
 const readiness={attemptRevision:3,status:'ready',evidenceKind:'agent_attested_current_attempt',assertions};
 const browserHandoff={state:'ready_for_owner',reasonCode:'final-review-required'};
 const check=(report,handoff=browserHandoff)=>model.activityProjection(JSON.stringify({
   job:{status:'awaiting_review',revision:4},claim:{state:'none'},history:[],
   session:{revision:1,attemptRevision:3,status:'review',readiness:report,browserHandoff:handoff},
 })).session.reviewChecksRecorded;
 assert.equal(check(readiness),true);
 assert.equal(check(null),false);
 assert.equal(check({...readiness,attemptRevision:2}),false);
 assert.equal(check({...readiness,evidenceKind:'repository_replay'}),false);
 assert.equal(check({...readiness,assertions:{...assertions,'final-action-untouched':'failed'}}),false);
 assert.equal(check(readiness,{state:'required',reasonCode:'unsupported-control'}),false);
});

test('current manual blockers explain signup and refine one generic verification step', () => {
  const actions = (handoffReason, handoffChecklist) => model.recordedFormActions({
    handoff: 'required', handoffReason, handoffChecklist, blockers: [],
  });
  assert.deepEqual(actions('account-creation-required', ['sign_in', 'resume_upload']),
    ['Create a job site account', 'Attach resume']);
  assert.deepEqual(actions('account-creation-required', []), ['Create a job site account']);
  assert.deepEqual(actions('account-creation-required', ['sign_in_email']),
    ['Complete email verification on the job site.']);
  assert.deepEqual(actions('email-verification-required', ['resume_upload', 'sign_in_phone']),
    ['Attach resume', 'Verify your phone on the job site.']);
  assert.deepEqual(actions('email-verification-required', ['verification']),
    ['Complete email verification on the job site.']);
  assert.deepEqual(actions('mfa-required', ['verification']), ['Complete multi-factor authentication']);
  assert.deepEqual(actions('captcha-required', ['captcha', 'required_question']),
    ['Complete CAPTCHA', 'Answer required question']);
});
