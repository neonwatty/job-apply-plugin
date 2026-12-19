import { fixtureCertificate } from './normal_handoff_portal_support.mjs';
import { chromium } from 'playwright';
import { createServer } from 'node:https';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, plain, readyPacket } from './workspace_native_claims_support.mjs';
import { fromJSON, int, get, text } from '../runtime/contracts/workspace/values.js';
import { ProfileService } from '../runtime/workspace-core/profile.js';

const resume = Buffer.from('PRIVATE-RESUME'); // exact bytes used by setup()
const answers = { 'profile.website':'https://example.invalid/portfolio', office:'Juniper', timezone:'Mountain' };
const control = id => '[id="' + id + '"]';
const hash = value => 'sha256:' + createHash('sha256').update(value).digest('hex');

function application(mode) {
  return `<!doctype html><meta charset="utf-8">
    <h1>Synthetic Engineer</h1>
    <form action="/submit" method="post">
    <label>First name<input required id="contact.first_name" name="contact.first_name"></label>
    <label>Phone country<select required name="contact.phone_country" id="contact.phone_country"><option></option><option>Canada +1</option></select></label>
    <label>Resume<input required type="file" id="resume.file"></label><output></output>
    <label>Require sponsorship?<select required name="authorization.sponsorship_select" id="authorization.sponsorship_select"><option></option><option>No</option></select></label>
    <label>Website<input name="profile.website" id="profile.website"></label>
    <label>Office<input name="office" id="office"></label>
    <label>Time zone<input name="timezone" id="timezone"></label>
    <button id="final.apply" type="submit">Submit application</button>
    </form><div role="alert"></div><script>
    const mode=${JSON.stringify(mode)};
    const form=document.forms[0], error=document.querySelector('[role=alert]');
    const file=document.querySelector('[type=file]');
    let upload;
    file.onchange=async()=>{
      upload = await (await fetch('/upload',{method:'POST',body:file.files[0]})).text();
      if(upload) document.querySelector('output').textContent='Resume accepted';
    };
    let clicks=0;
    form.querySelector('button').onclick=()=>{
      clicks++;
      const keys = mode==='batch' ? ['profile.website','office','timezone'] :
        mode==='exhaust' ? ['profile.website','office','timezone'].slice(0,clicks) :
        ['twice','stuck','pause'].includes(mode) ? ['profile.website','office'].slice(0,clicks) : [];
      for(const key of keys) form.elements.namedItem(key).required=true;
      if(mode==='stuck' && clicks>1) form.elements.namedItem('profile.website').value='';
      error.replaceChildren();
    };
    form.addEventListener('invalid',event=>{
      const field=event.target;
      field.setAttribute('aria-invalid','true');
      const label=document.createElement('div');
      label.id='message-'+field.id;
      label.textContent=field.labels[0].textContent+' is required';
      field.setAttribute('aria-describedby',label.id);
      error.append(label);
    },true);
    form.oninput=e=>{
      const field=e.target;
      if(field.validity.valid) {
        field.removeAttribute('aria-invalid');
        document.getElementById('message-'+field.id)?.remove();
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(mode==='unknown') return;
      const result=await fetch('/submit',{method:'POST',body:JSON.stringify({fields:Object.fromEntries(new FormData(form)),upload})});
      if(!result.ok) {
        const field=form.elements.namedItem('office');
        field.required=true;
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','message-office');
        error.innerHTML='<div id="message-office">Office is required</div>';
        return;
      }
      const receipt=await result.text();
      const finish=()=>{
        const target=mode==='wrong'?'other':'job';
        history.pushState({},'', '/'+target+'/confirmation');
        document.body.innerHTML='<h1>Thank you for applying to Synthetic!</h1><p id="receipt"></p>';
        document.querySelector('#receipt').textContent=receipt;
      };
      if(mode==='late') {
        const check=document.createElement('button');
        check.textContent='View receipt';
        check.onclick=finish;
        document.body.append(check);
      } else setTimeout(finish,mode==='delay'?250:0);
    };
    </script>`;
}

async function portal(mode) {
  const recorded={posts:0,accepted:0,uploads:0,receipts:[]};
  const server=createServer(tls,async(req,res)=>{
    if(req.url==='/job' && req.method==='GET') {
      res.setHeader('Content-Type','text/html');
      return res.end(application(mode));
    }
    if(req.method!=='POST'||!['/upload','/submit'].includes(req.url)||req.headers['x-job-apply-attempt']){
      res.statusCode=400;
      return res.end();
    }
    const parts=[];
    for await (const chunk of req) parts.push(chunk);
    const bytes=Buffer.concat(parts);
    if(req.url==='/upload'){
      recorded.uploads++;
      return res.end(bytes.equals(Buffer.from('PRIVATE-RESUME'))?'file-accepted':'');
    }
    recorded.posts++;
    const {fields,upload}=JSON.parse(bytes.toString());
    const expected={
      'contact.first_name':'Avery','contact.phone_country':'Canada +1',
      'authorization.sponsorship_select':'No',
      'profile.website':['twice','batch'].includes(mode)?'https://example.invalid/portfolio':'',
      office:['twice','batch'].includes(mode)?'Juniper':'',timezone:mode==='batch'?'Mountain':''
    };
    if(upload!=='file-accepted'||JSON.stringify(fields)!==JSON.stringify(expected)){
      res.statusCode=422;return res.end('invalid');
    }
    if(mode==='server-error'){
      res.statusCode=422;
      return res.end('Review application');
    }
    recorded.accepted++;
    // Simulate an ambiguous response after the employer has already committed the record.
    if(mode==='error-after-acceptance'){
      res.statusCode=500;
      return res.end('Review application');
    }
    const receipt=randomUUID();
    recorded.receipts.push(receipt);
    if(mode==='lost')return res.destroy();
    res.end(receipt);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {recorded,server,local:'https://127.0.0.1:'+server.address().port};
}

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
const [plugin,out,batch]=process.argv.slice(2);
const mapping=JSON.parse(await readFile(join(out,batch+'.json'),'utf8'));
import {pathToFileURL} from 'node:url';
const {openChromeSubmission,launchSubmissionChrome}=await import(pathToFileURL(join(plugin,'runtime/cli/chrome-submission.js')));
const commands=join(plugin,'apps/companion/command.mjs');
const log=data=>appendFile(join(out,batch+'.events'),JSON.stringify(data)+'\n',{mode:0o600});
process.env.TMPDIR=out;
const fixture=await nativeFixture();
const tls=await fixtureCertificate(fixture.root);
const browser=await launchSubmissionChrome(chromium,{headless:true,args:[
  '--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--ignore-certificate-errors-spki-list='+tls.spki
]});
await log({channel:'chrome',version:browser.version(),transport:'loopback-https',
  host:hash(await readFile(join(plugin,'runtime/cli/chrome-submission.js'))),
  form:hash(await readFile(join(plugin,'runtime/cli/chrome-form.js')))});
const all=new Map();
async function start(id){
 const mode=mapping[id];
 const {local,recorded,server}=await portal(mode);
 const url=local+'/job';
 const {root,repository,claims}=await setup(fixture,'case-'+id,local);
 const profile=new ProfileService(repository);
 await profile.patch(fromJSON({applicationPreferences:{submitAfterApproval:true}}),
    int(get(await profile.inspect(),'revision')),'user');
 const operations=await openChromeSubmission(browser,root,{
   jobId:'job',posting:url,employer:'Synthetic',action:local+'/submit',upload:local+'/upload',
   resumeSha256:createHash('sha256').update(resume).digest('hex'),
   acceptanceText:'Resume accepted',receiptSelector:'#receipt'
 });
 const {page}=operations;
 await page.setViewportSize({width:900,height:420});
 page.setDefaultTimeout(4000);
 let clicks=0, req=0, edits=0, view=0, shown, repaired=false;
 page.on('request',request=>{if(request.url()===local+'/submit')req++;});
 await page.exposeFunction('observeClick',()=>{clicks++});
 await page.addInitScript(()=>document.addEventListener('click',e=>{
    if(e.isTrusted && e.target.id==='final.apply')void window.observeClick();
 },true));
 await prepare(page,url);
 const branded=await page.evaluate(()=>navigator.userAgentData?.brands.some(b=>b.brand==='Google Chrome'));
 if(!branded)throw Error('The browser did not identify itself as Google Chrome');
 await log({id,browser:'Google Chrome',version:browser.version(),secure:await page.evaluate(()=>isSecureContext)});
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
 const screen=async()=>{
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
 const counts=()=>({clicks,requests:req,posts:recorded.posts,accepted:recorded.accepted,edits});
 const action=async(op,fields=[])=>{
   if(op==='inspect'){const s=await screen();Object.assign(s.data,await status());return s;}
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
     await page.waitForTimeout(120);
     const s=await screen();
     Object.assign(s.data,await status());
     return s;
   }
   if(op==='view_receipt'){
     await page.getByRole('button',{name:'View receipt',exact:true}).click({timeout:1000});
     return screen();
   }
   if(op==='confirmed'||op==='uncertain'){
     if((await inspect()).status!=='verify_submission_status')throw Error('No attempt awaiting verification');
     if(op==='confirmed'){
       if(!shown)throw Error('No visible receipt identifier to fingerprint');
       await operations.verify();
     }
     return {data:await status()};
   }
   if(op==='correct'){
     const state=await inspect();
     if(state.status!=='validation_recovery_required'||!state.remainingCorrections)throw Error('Recovery unavailable');
     const invalid=await invalidFields(page);
     if(!fields.length||fields.length!==invalid.length||new Set(fields).size!==fields.length||!fields.every(f=>invalid.includes(f)&&Object.hasOwn(answers,f)))throw Error('Only currently invalid approved fields are editable');
     if(fields.includes('office')&&mode==='pause')throw Error('Owner input required for office');
     await operations.correct(new Map(fields.map(key=>[key,answers[key]])));
     edits+=fields.length;
     repaired=true;selection=preview=approval=null;
     return screen();
   }
   if(op==='new_review'){
     if(!repaired||(await invalidFields(page)).length)throw Error('Unresolved errors');
     repaired=false;job=await handoff(claims,job);selection=preview=approval=null;
     return {data:await status()};
   }
   throw Error('Operation unavailable');
 };
 return {action,counts,status,close:async()=>{await operations.close();server.closeAllConnections();server.close();}};
}
const ops=['inspect','preview','request_approval','submit','view_receipt','confirmed','uncertain','correct','new_review'];
const string={type:'string'};
const tools=[
 {name:'read_installed',description:'Read a skill reference from the active installed Job Apply plugin.',inputSchema:{type:'object',properties:{name:string},required:['name']}},
 {name:'application',description:'Operate a bound separate synthetic tab and Store. inspect reads current masked screen and installed status. preview privately reads exact controls and runs fingerprint and preview. request_approval asks the simulated owner about that exact preview, then runs approve if agreed. submit privately rechecks, claims, rechecks and clicks once, returning a screen. view_receipt clicks an existing non-submit View receipt button. confirmed requests independent read-only receipt verification and Store update. uncertain retains the existing hold. correct edits specified invalid fields from permitted synthetic answers. new_review requests fresh handoff through the fixture after correction. No action automatically decides the outcome.',inputSchema:{type:'object',properties:{id:{enum:Object.keys(mapping)},operation:{enum:ops},fields:{type:'array',items:string}},required:['id','operation'],additionalProperties:false}}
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
 await browser.close();await fixture.cleanup();
}
