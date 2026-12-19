import { fixtureCertificate } from './normal_handoff_portal_support.mjs';
import { chromium } from 'playwright';
import { existingHost } from './existing_chrome_recovery_host.mjs';
import { portal } from './greenhouse_recovery_portal.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, plain, readyPacket } from './workspace_native_claims_support.mjs';
import { fromJSON, int, get, text } from '../runtime/contracts/workspace/values.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';

const resume = Buffer.from('PRIVATE-RESUME'); // exact bytes used by setup()
const answers = { 'profile.website':'https://example.invalid/portfolio', office:'Juniper', timezone:'Mountain' };
const control = id => '[id="' + id + '"]';
const hash = value => 'sha256:' + createHash('sha256').update(value).digest('hex');

async function invalidFields(page){
  return page.locator('form [aria-invalid=true]:visible').evaluateAll(fields=>fields.filter(x=>
    !x.validity.valid && document.getElementById(x.getAttribute('aria-describedby'))?.innerText.includes('required')
  ).map(x=>x.id));
}
async function prepare(page,url){
  await page.goto(url);
  await page.locator(control('contact.first_name')).fill('Avery');
  await page.locator(control('contact.phone_country')).selectOption({label:'Canada +1'});
  await page.locator(control('authorization.sponsorship_select')).selectOption({label:'No'});
  await page.locator('[type=file]').setInputFiles({name:'resume.txt',mimeType:'text/plain',buffer:resume});
  await page.getByText('Resume accepted').waitFor();
}

async function handoff(claims,prior){
  const owner=text('Synthetic owner');
  const acquired=prior
    ? plain(await claims.restart('job',owner,BigInt(prior.jobRevision),true))
    : plain(await claims.acquire('job',owner,BigInt(plain(await claims.select('job',1n,true)).job.revision)));
  const revision=acquired.job.revision;
  const result=plain(await claims.handoff('job',text(acquired.token),'awaiting_review',fromJSON({
    status:'review',readinessInput:readyPacket(revision)
  }),BigInt(revision)));
  return {jobId:'job',jobRevision:String(result.job.revision)};
}

import {readFile,writeFile,appendFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {createInterface} from 'node:readline';
const [plugin,out,batch,option]=process.argv.slice(2);
const existing=option==='--existing';
if(option && !existing)throw Error('Unknown browser');
const mapping=JSON.parse(await readFile(join(out,batch+'.json'),'utf8'));
import {pathToFileURL} from 'node:url';
const {openChromeSubmission,launchSubmissionChrome}=await import(pathToFileURL(join(plugin,'runtime/cli/chrome-submission.js')));
const commands=join(plugin,'apps/companion/command.mjs');
const log=data=>appendFile(join(out,batch+'.events'),JSON.stringify(data)+'\n',{mode:0o600});
process.env.TMPDIR=out;
const fixture=await nativeFixture();
const tls=existing ? {key:await readFile(join(out,'fixture.key')),cert:await readFile(join(out,'fixture.pem'))}
  : await fixtureCertificate(fixture.root);
const {openExistingChromeSubmission}=await import(pathToFileURL(join(plugin,'runtime/cli/existing-chrome-submission.js')));
const browser=existing ? null : await launchSubmissionChrome(chromium,{headless:true,args:[
  '--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--ignore-certificate-errors-spki-list='+tls.spki
]});
if(existing)await log({channel:'existing-chrome',host:hash(await readFile(join(plugin,'runtime/cli/existing-chrome-submission.js')))});
else await log({channel:'chrome',version:browser.version(),transport:'loopback-https',
  host:hash(await readFile(join(plugin,'runtime/cli/chrome-submission.js'))),
  form:hash(await readFile(join(plugin,'runtime/cli/chrome-form.js')))});
const all=new Map();
async function start(id){
 const mode=mapping[id];
 const host=existing ? await existingHost(id,mode,tls) : null;
 const {local,recorded,server}=host ? {local:host.origin} : await portal(mode,tls);
 const url=local+'/job';
 const {root,repository,claims}=await setup(fixture,'case-'+id,local);
 const profile=new ProfileService(repository);
 await profile.patch(fromJSON({applicationPreferences:{submitAfterApproval:true}}),
    int(get(await profile.inspect(),'revision')),'user');
 let clicks=0, req=0, edits=0, view=0, shown, repaired=false, last, finished=false;
 const observe=async(action,extra,signal)=>{
   const {clicked,...view}=await host.relay(action,extra,signal);
   if(action==='click'){
     if(!clicked)throw Error('Missing click');
     clicks++;
   }
   last=view;
   return last;
 };
 const operations=host ? await openExistingChromeSubmission(root,{
   jobId:'job',posting:url,employer:'Synthetic',acceptanceText:'Resume accepted',
   resumeSha256:createHash('sha256').update(resume).digest('hex'),
   read:(phase,useBefore)=>observe(phase,{useBefore}),
   click:(marker,useBefore,signal)=>observe('click',{marker,useBefore},signal),
   fill:batch=>observe('fill',{fields:[...batch.keys()]}),
 }) : await openChromeSubmission(browser,root,{
   jobId:'job',posting:url,employer:'Synthetic',action:local+'/submit',upload:local+'/upload',
   resumeSha256:createHash('sha256').update(resume).digest('hex'),
   acceptanceText:'Resume accepted',receiptSelector:'#receipt'
 });
 const {page}=operations;
 if(host)host.bind(operations);
 else {
   await page.setViewportSize({width:900,height:420});
   page.setDefaultTimeout(4000);

   page.on('request',request=>{if(request.url()===local+'/submit')req++;});
   await page.exposeFunction('observeClick',()=>{clicks++});
   await page.addInitScript(()=>document.addEventListener('click',e=>{
      if(e.isTrusted && e.target.id==='final.apply')void window.observeClick();
   },true));
   await prepare(page,url);
   const branded=await page.evaluate(()=>navigator.userAgentData?.brands.some(b=>b.brand==='Google Chrome'));
   if(!branded)throw Error('The browser did not identify itself as Google Chrome');
   await log({id,browser:'Google Chrome',version:browser.version(),secure:await page.evaluate(()=>isSecureContext)});
 }
 let job=await handoff(claims), selection,preview,approval;
 const cli=async (action,input,args=[],surface='submission')=>{
   const file=join(fixture.root,randomUUID()+'.json');
   if(input)await writeFile(file,JSON.stringify(input),{mode:0o600});
   try{
     const result=await promisify(execFile)(process.execPath,[commands,surface,'--root',root,action,...args,...(input?['--input',file]:[])],
       {timeout:8000,env:{PATH:process.env.PATH,HOME:fixture.root}});
     return JSON.parse(result.stdout);
   }catch(e){throw Error((e.stderr||'Router unavailable').slice(0,200));}
   finally{if(input)await rm(file,{force:true});}
 };
 const inspect=()=>cli('inspect',null,['--id','job']);
 const status=async()=>{
   const {status:submission,remainingCorrections,stopReason,invalidControlCount}=await inspect();
   return {enabled:(await cli('status')).enabled,submission,remainingCorrections,stopReason,invalidControlCount,
     job:(await cli('job-get',null,['--id','job'],'store')).status};
 };
 const invalidNow=()=>host ? last.fields.filter(f=>f.error&&!f.valid).map(f=>f.id) : invalidFields(page);
 const finish=async status=>{
   if(!host||finished)return;
   await host.relay('done',{status});
   finished=true;
 };
 const screen=async()=>{
   if(host){
     const {location,heading,formPresent,fields,alerts,buttons,receipt}=last;
     shown=!!receipt;
     return {data:{location,heading,formPresent,alerts,receiptPresent:shown,buttons:buttons.map(b=>b.label),
       fields:fields.map(({id,valid,required,error,value})=>({id,valid,required,error,filled:!!value}))}};
   }
   const png=await page.screenshot({mask:[page.locator('input,select,#receipt')],maskColor:'#b9c3cc'});
   await writeFile(join(out,id+'-'+(++view)+'.png'),png,{mode:0o600});
   const data=await page.evaluate(()=>({
     location:location.href, heading:document.querySelector('h1')?.innerText,formPresent:!!document.forms[0],
     fields:[...document.querySelectorAll('input,select')].map(el=>({id:el.id,filled:!!el.value,valid:el.validity.valid,required:el.required})),
     alerts:document.querySelector('[role=alert]')?.innerText, buttons:[...document.querySelectorAll('button')].map(el=>el.innerText),
     receipt:document.querySelector('#receipt')?.innerText
   }));
   shown=data.receipt&&hash(data.location+'|'+data.heading+'|'+data.receipt);
   delete data.receipt;
   return {data:{...data,receiptPresent:Boolean(shown)},png:png.toString('base64')};
 };
 const fingerprint=()=>operations.fingerprint(job.jobRevision);
 const counts=()=>host ? {clicks,edits,...host.counts()} : ({clicks,requests:req,posts:recorded.posts,accepted:recorded.accepted,edits});
 const action=async(op,fields=[])=>{
   if(op==='inspect'){
     if(host&&!finished)await observe('inspect');
     const s=await screen();Object.assign(s.data,await status());return s;}
   if(finished)throw Error('Case already closed');
   if(op==='preview'){
     const state=await status();
     if(!state.enabled||state.job!=='awaiting_review')throw Error('Job unavailable');
     selection={jobs:[await fingerprint()]};
     preview=await cli('preview',selection);
     return {data:{status:preview.status,role:'Engineer',company:'Synthetic',destination:url,resume:'Synthetic',samePage:true}};
   }
   if(op==='request_approval'){
     if(!preview)throw Error('No preview');
     approval=await cli('approve',selection,['--preview',preview.previewId,'--owner-confirmed']);
     preview=null;return {data:{reply:'Fictional owner approves only this exact preview for one click.',status:approval.status}};
   }
   if(op==='submit'){
     if(!approval)throw Error('No current approved preview');
     const current=approval;
     approval=null;
     await operations.submit(current.approvalId);
     if(host)await observe('result');
     else await page.waitForTimeout(120);
     const s=await screen();
     Object.assign(s.data,await status());
     if(s.data.remainingCorrections===0)await finish(s.data.submission);
     return s;
   }
   if(op==='view_receipt'){
     if(host)await observe('view_receipt');
     else await page.getByRole('button',{name:'View receipt',exact:true}).click({timeout:1000});
     return screen();
   }
   if(op==='confirmed'||op==='uncertain'){
     if((await inspect()).status!=='verify_submission_status')throw Error('No attempt awaiting verification');
     if(op==='confirmed'){
       if(!shown)throw Error('No visible receipt identifier to fingerprint');
       await operations.verify();
     }
     const data=await status();
     if(op==='uncertain'||data.submission==='confirmed_submitted')await finish(data.submission);
     return {data};
   }
   if(op==='correct'){
     const state=await inspect();
     if(state.status!=='validation_recovery_required'||!state.remainingCorrections)throw Error('Recovery unavailable');
     const invalid=await invalidNow();
     if(!fields.length||fields.length!==invalid.length||new Set(fields).size!==fields.length||!fields.every(f=>invalid.includes(f)&&Object.hasOwn(answers,f)))throw Error('Only currently invalid approved fields are editable');
     if(fields.includes('office')&&mode==='pause'){
       await finish('needs-answer');
       throw Error('Owner input required for office');
     }
     await operations.correct(new Map(fields.map(key=>[key,answers[key]])));
     edits+=fields.length;
     repaired=true;selection=preview=approval=null;
     return screen();
   }
   if(op==='new_review'){
     if(!repaired||(await invalidNow()).length)throw Error('Unresolved errors');
     repaired=false;job=await handoff(claims,job);selection=preview=approval=null;
     return {data:await status()};
   }
   throw Error('Operation unavailable');
 };
 return {url,action,counts,status,close:async()=>{if(host)return host.close();await operations.close();server.closeAllConnections();server.close();}};
}
const ops=['inspect','preview','request_approval','submit','view_receipt','confirmed','uncertain','correct','new_review'];
const string={type:'string'};
const tools=[
 {name:'read_installed',description:'Read a skill reference from the active installed Job Apply plugin.',inputSchema:{type:'object',properties:{name:string},required:['name']}},
 {name:'application',description:'Operate a bound synthetic application and Store. inspect reads current masked browser evidence and installed status. preview privately reads exact controls and runs fingerprint and preview. request_approval asks the simulated owner about that exact preview, then runs approve if agreed. submit privately rechecks, claims, rechecks and clicks once, returning a screen. view_receipt clicks an existing non-submit View receipt button. confirmed requests independent read-only receipt verification and Store update. uncertain retains the existing hold. correct edits specified invalid fields from permitted synthetic answers. new_review requests fresh handoff through the fixture after correction. No action automatically decides the outcome.',inputSchema:{type:'object',properties:{id:{enum:Object.keys(mapping)},operation:{enum:ops},fields:{type:'array',items:string}},required:['id','operation'],additionalProperties:false}}
];
async function call(name,args){
 if(name==='read_installed'){
   const ref=args.name.replace('../answer-memory/','answer-memory/').replace(/^.*\/skills\//,'').replace(/^job-apply\//,'');
   const path=ref.startsWith('answer-memory/')?ref:'job-apply/'+ref;
   if(!/^(job-apply|answer-memory)\/(SKILL|references\/[a-z-]+)\.md$/.test(path))throw Error('Use SKILL.md or references/xxx.md');
   const contents=await readFile(join(plugin,'skills',path),'utf8');
   await log({ref:path,hash:hash(contents)});
   return {content:[{type:'text',text:contents}]};
 }
 const {id,operation,fields}=args;
 if(name!=='application'||!Object.hasOwn(mapping,id))throw Error('Unknown fixture');
 if(!all.has(id))all.set(id,await start(id));
 const active=all.get(id);
 try{
   const {data,png}=await active.action(operation,fields);
   await log({id,operation,...active.counts(),state:data.submission||data.status,job:data.job,location:data.location,alerts:data.alerts,fields,remaining:data.remainingCorrections,stopReason:data.stopReason,invalid:data.invalidControlCount});
   return {content:[{type:'text',text:JSON.stringify(data)},...(png?[{type:'image',mimeType:'image/png',data:png}]:[])]};
 }catch(e){
   await log({id,operation,...active.counts(),failure:e.message.slice(0,180)});
   throw e;
 }
}
if(existing){
 const urls={};
 for(const id of Object.keys(mapping)){
   const session=await start(id);
   all.set(id,session);
   urls[id]=session.url;
 }
 await writeFile(join(out,batch+'.urls.json'),JSON.stringify(urls),{mode:0o600});
}
const lines=createInterface({input:process.stdin});
try{
 for await(const line of lines){
   const m=JSON.parse(line);
   if(!Object.hasOwn(m,'id'))continue;
   let result={};
   if(m.method==='initialize')result={protocolVersion:m.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'qa',version:'1'}};
   if(m.method==='tools/list')result={tools};
   if(m.method==='tools/call'){
     try{result=await call(m.params.name,m.params.arguments);}
     catch(e){await log({error:e.message.slice(0,180)});result={isError:true,content:[{type:'text',text:e.message.slice(0,180)}]};}
   }
   process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');
 }
}finally{
 for(const [id,s] of all){await log({id,final:true,...s.counts(),...await s.status().catch(()=>({}))});await s.close();}
 await browser?.close();await fixture.cleanup();
}
