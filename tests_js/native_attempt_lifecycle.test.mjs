import assert from 'node:assert/strict';
import test from 'node:test';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, plain, read, readyPacket } from './workspace_native_claims_support.mjs';
import { installAttempt, nativeCli, killAttempt, eventually, rawAttempt } from './native_attempt_support.mjs';
import { attemptSocketPath } from '../runtime/cli/attempt-protocol.js';
import { requestAttempt, runAttemptBroker } from '../runtime/cli/attempt-broker.js';
import { fromJSON } from '../runtime/contracts/workspace/values.js';
import { ScreeningSourcesService } from '../runtime/workspace-core/screening-sources.js';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';
const start=['start','--id','job','--owner','owner','--expected-revision','2'];
const rejected={ok:false,error:{code:'request_rejected'}};

test('review catches an omitted confirmed LinkedIn link without treating GitHub as Website', {timeout:60000}, async()=>{
  const fixture=await nativeFixture();
  let root;
  try {
    const executable=await installAttempt(fixture),state=await setup(fixture,'optional-links');
    root=state.root;
    const {contentRevision,resumeId}=state.run.selection;
    const facts={linkedInUrl:'https://example.invalid/private-profile',githubUrl:'https://example.invalid/private-code'};
    const version={revision:1,contentRevision,state:'confirmed',facts,createdAt:state.clock.now,confirmedAt:state.clock.now};
    await writeFile(join(root,'resume-facts.json'),JSON.stringify({
      schemaVersion:1,metadata:{},sets:{[resumeId]:{resumeId,versions:[version]}},
    }),{mode:0o600});
    await state.claims.select('job',1n,true);
    const call=args=>nativeCli(executable,root,args);
    assert.equal((await call(start)).value.event,'acquired');
    const form={attemptRevision:3,platformFamily:'greenhouse',observationRevision:1,complete:true,
      inventories:[{controls:[
        {id:'contact.email',role:'textbox',required:true},
        {id:'cover.file',role:'file',required:false},
        {id:'links.linkedin',role:'textbox',required:false},
        {id:'links.website',role:'textbox',required:false},
      ]}],verifiedStates:[{id:'contact.email',state:'complete'}],adapterState:'accessible',
      uploadCapability:'available',validationErrorControlIds:[],finalControlState:'available'};
    const handoff=async(extra={})=>{
      const input=join(fixture.root,'links.json');
      await writeFile(input,JSON.stringify({status:'review',readinessInput:buildReadinessPacket(form).readinessInput,...extra}));
      return (await call(['handoff','--status','awaiting_review','--input',input])).value;
    };
    const missing=controlIds=>({ok:false,error:{code:'optional_field_review_required',controlIds}});
    assert.deepEqual(await handoff(),missing(['cover.file','links.linkedin','links.website']));
    assert.equal((await read(root,'jobs.json')).jobs.job.status,'in_progress');
    assert.equal((await call(['heartbeat'])).value.event,'heartbeat');
    assert.deepEqual(await handoff({optionalFieldSkips:{'links.linkedin':'private-profile'}}),rejected);
    const skips={'links.website':'no_value','cover.file':'not_authorized'};
    assert.deepEqual(await handoff({optionalFieldSkips:{...skips,'links.linkedin':'no_value'}}),missing(['links.linkedin']));
    form.verifiedStates.push({id:'links.linkedin',state:'complete'});
    form.inventories.push({controls:[{id:'links.linkedin.2',role:'textbox',required:false}]});
    assert.deepEqual(await handoff({optionalFieldSkips:{...skips,'links.linkedin.2':'no_value'}}),
      missing(['links.linkedin.2']));
    form.verifiedStates.push({id:'links.linkedin.2',state:'complete'});
    assert.deepEqual(await handoff({optionalFieldSkips:{...skips,'links.linkedin':'owner_declined'}}),rejected);
    form.verifiedStates.push({id:'cover.file',state:'rejected'});
    assert.deepEqual(await handoff({optionalFieldSkips:skips}),rejected);
    form.verifiedStates.pop();
    const result=await handoff({optionalFieldSkips:skips});
    assert.equal(result.event,'handed_off');
    assert.deepEqual(result.optionalUnansweredControlIds,['cover.file','links.website']);
    assert.equal(plain(await state.claims.status()).claim,null);
    assert.doesNotMatch(JSON.stringify(await read(root,'sessions/job.json')),/private-profile|private-code/);
  } finally {if(root) await killAttempt(root);await fixture.cleanup();}
});

test('installed detached broker supports independent clients and review restart without Python', {timeout:60000},async()=>{
  const fixture=await nativeFixture(); let root;
  try {
    const executable=await installAttempt(fixture),state=await setup(fixture,'store'); root=state.root;
    await state.claims.select('job',1n,true);
    const evidence = 'I deployed a synthetic production model.';
    const sources = new ScreeningSourcesService(state.repository);
    await sources.update(fromJSON({
      expectedRevision: 0, sources: { linkedin: { content: evidence } },
    }), true);
    const call=args=>nativeCli(executable,root,args);
    const screening = (id = 'job', revision = 3, sourceRevision = 1) => call([
      'screening-sources', '--id', id, '--expected-revision', String(revision),
      '--expected-source-revision', String(sourceRevision), '--sources', 'linkedin',
    ]);
    assert.equal((await screening()).exitCode, 2);
    const acquired=await call(start); assert.equal(acquired.exitCode,0);assert.equal(acquired.value.event,'acquired');
    assert.equal(acquired.stdout.trim().split('\n').length,1); assert.equal(acquired.stderr,'');
    assert.doesNotMatch(acquired.stdout,/token|claim|PRIVATE-/);
    const socket=attemptSocketPath(root,process.getuid());
    assert.equal((await stat(socket)).mode&0o777,0o600);assert.equal((await stat(dirname(socket))).mode&0o777,0o700);
    const pid=await readFile(join(root,'.job-apply-attempt.pid'),'utf8');assert.match(pid,/^\d+\n$/);
    assert.equal((await call(['heartbeat'])).value.event,'heartbeat');
    assert.deepEqual((await screening('other')).value, rejected);
    assert.deepEqual((await screening('job', 2)).value, rejected);
    assert.deepEqual((await screening()).value, {
      ok: true, event: 'screening_sources_loaded', screeningSources: { revision: 1, sources: { linkedin: evidence } },
    });
    await sources.update(fromJSON({
      expectedRevision: 1, sources: { github: { content: 'Synthetic project evidence.' } },
    }), true);
    assert.deepEqual((await screening()).value, rejected);
    assert.deepEqual((await screening('job', 3, 2)).value, {
      ok: true, event: 'screening_sources_loaded', screeningSources: { revision: 2, sources: { linkedin: evidence } },
    });
    for(const bytes of [Buffer.from('{}\n{}'),Buffer.from('[]\n'),Buffer.from('{'),Buffer.from([0xff,10]),Buffer.alloc(1024*1024+1,32)]) {
      assert.deepEqual(await rawAttempt(root,bytes),rejected);
      assert.equal((await call(['heartbeat'])).value.event,'heartbeat');
    }
    assert.deepEqual(plain(await requestAttempt(root,fromJSON({command:'progress',id:'other',session:{}}))),rejected);
    const input=join(fixture.root,'input.json');
    await writeFile(input,JSON.stringify({status:'active',pendingFields:[{question:'PRIVATE QUESTION',state:'missing'}]}));
    assert.equal((await call(['progress','--input',input])).value.event,'progress_saved');
    await writeFile(input,JSON.stringify({status:'review',pendingFields:[],readinessInput:readyPacket(3)}));
    assert.equal((await call(['handoff','--status','awaiting_review','--input',input])).value.event,'handed_off');
    await eventually(async()=>!(await stat(socket).catch(()=>null)));
    assert.equal((await screening()).exitCode, 2);
    assert.equal((await read(root,'jobs.json')).jobs.job.status,'awaiting_review');
    const restart=['restart-review','--id','job','--owner','second','--expected-revision','4'];
    assert.deepEqual((await call([...restart.slice(0,-1),'3'])).value,rejected);
    await eventually(async()=>!(await stat(socket).catch(()=>null)));
    assert.equal((await call(restart)).value.attempt.job.revision,5);
    assert.equal((await call(['heartbeat'])).value.event,'heartbeat');
    await writeFile(input,'{"status":"active"}');
    assert.equal((await call(['handoff','--status','needs_info','--input',input])).value.status,'needs_info');
    assert.equal(plain(await state.claims.status()).claim,null);
  } finally {if(root) await killAttempt(root);await fixture.cleanup();}
});
test('concurrent launchers have one winner and process loss retains the exact claim through stale socket cleanup',{timeout:60000},async()=>{
  const fixture=await nativeFixture();let root;
  try {
    const executable=await installAttempt(fixture),state=await setup(fixture,'race');root=state.root;
    await state.claims.select('job',1n,true);
    const results=await Promise.all([nativeCli(executable,root,start),nativeCli(executable,root,start)]);
    assert.equal(results.filter(result=>result.value.ok).length,1);
    const before=await read(root,'coordinator.json');await killAttempt(root);
    await new Promise(resolve=>setTimeout(resolve,100));
    const failed=await nativeCli(executable,root,start);assert.equal(failed.exitCode,2);
    assert.deepEqual(await read(root,'coordinator.json'),before);
    assert.doesNotMatch(failed.stdout,/job|token|claim|PRIVATE/);
  } finally {if(root)await killAttempt(root);await fixture.cleanup();}
});
test('unacquired broker idles out and scheduled heartbeat failure shuts it down without releasing claim',{timeout:60000},async()=>{
  const fixture=await nativeFixture();let root;
  try {
    const state=await setup(fixture,'idle');root=state.root;
    await runAttemptBroker(root,state.claims,state.provider,{idleMilliseconds:30});
    assert.equal(await stat(attemptSocketPath(root,process.getuid())).catch(()=>null),null);
    await state.claims.select('job',1n,true);
    const running=runAttemptBroker(root,state.claims,state.provider,{heartbeatMilliseconds:30});
    await eventually(async()=>!!(await stat(attemptSocketPath(root,process.getuid())).catch(()=>null)));
    assert.equal(plain(await requestAttempt(root,fromJSON({command:'start',id:'job',owner:'owner',expectedRevision:2}))).ok,true);
    const before=await read(root,'coordinator.json'); state.clock.now='2026-09-10T12:10:00Z';
    await running;assert.deepEqual(await read(root,'coordinator.json'),before);
  } finally {if(root)await killAttempt(root);await fixture.cleanup();}
});

test('newline transport requires EOF and rejects delayed trailing bytes before Store mutation', {timeout:30000},async()=>{
  const {createConnection}=await import('node:net');
  const fixture=await nativeFixture();let running;
  try {
    const state=await setup(fixture,'frames');
    await state.claims.select('job',1n,true);
    const socketPath=attemptSocketPath(state.root,process.getuid());
    running=runAttemptBroker(state.root,state.claims,state.provider,{idleMilliseconds:5000});
    await eventually(async()=>!!(await stat(socketPath).catch(()=>null)));
    const result=await new Promise((resolve,reject)=>{
      const socket=createConnection(socketPath);let output='', responded=false;
      socket.on('connect',()=>{
        socket.write('{"command":"start","id":"job","owner":"owner","expectedRevision":2}\n');
        setTimeout(()=>{
          if(responded){socket.destroy();reject(Error('broker dispatched before client EOF'));return;}
          socket.end('x');
        },50);
      });
      socket.on('data',bytes=>{output+=bytes;});
      socket.on('data',()=>{responded=true;});
      socket.on('end',()=>{socket.destroy();resolve(output);});
      socket.on('error',reject);
      socket.setTimeout(1500,()=>{socket.destroy();reject(Error('newline client received no response'));});
    });
    assert.deepEqual(JSON.parse(result),rejected);
    assert.equal(plain(await state.claims.status()).claim,null);
    assert.equal((await read(state.root,'jobs.json')).jobs.job.status,'ready');
    await running;
  } finally {if(running){process.emit('SIGTERM');await running;}await fixture.cleanup();}
});

test('optional Store PID accepts stale positive PID and rejects unsafe metadata',async()=>{
  const {chmod,unlink,symlink,link,mkdir}=await import('node:fs/promises');
  const fixture=await nativeFixture();
  try {
    const state=await setup(fixture,'pid');const path=join(state.root,'.job-apply-attempt.pid');
    await writeFile(path,'999999999\n',{mode:0o600});
    assert.equal(plain(await state.claims.status()).claim,null);
    for(const value of ['0\n','-1\n','1','1\n\n','1\nextra','١\n','9'.repeat(100)+'\n']) {
      await writeFile(path,value);await assert.rejects(state.claims.status());
    }
    await writeFile(path,'123\n');await chmod(path,0o644);await assert.rejects(state.claims.status());
    await chmod(path,0o600);const target=join(fixture.root,'target');await writeFile(target,'123\n',{mode:0o600});
    await unlink(path);await symlink(target,path);await assert.rejects(state.claims.status());
    await unlink(path);await link(target,path);await assert.rejects(state.claims.status());
    await unlink(path);await mkdir(path);await assert.rejects(state.claims.status());
  } finally {await fixture.cleanup();}
});
test('hard-linked broker ownership files are rejected before Store mutation',async()=>{
  const {link}=await import('node:fs/promises');
  const fixture=await nativeFixture();
  try {
    const state=await setup(fixture,'hard-linked-lock');
    const lockPath=attemptSocketPath(state.root,process.getuid())+'.lock';
    const foreignPath=join(fixture.root,'foreign-lock');
    await writeFile(foreignPath,'',{mode:0o600});
    await link(foreignPath,lockPath);
    const before=await Promise.all(['coordinator.json','jobs.json'].map(name=>readFile(join(state.root,name),'utf8')));
    await assert.rejects(
      runAttemptBroker(state.root,state.claims,state.provider,{idleMilliseconds:20}),
      {message:'attempt ownership unavailable'},
    );
    assert.deepEqual(await Promise.all(['coordinator.json','jobs.json'].map(name=>readFile(join(state.root,name),'utf8'))),before);
  } finally {await fixture.cleanup();}
});

test('killing the launcher process group leaves its detached broker usable',{timeout:30000},async()=>{
  const {spawn}=await import('node:child_process');
  const fixture=await nativeFixture();let root,launcher;
  try {
    const state=await setup(fixture,'group');root=state.root;await state.claims.select('job',1n,true);
    const executable=await installAttempt(fixture);
    launcher=spawn('/bin/sh',['-c','"$@"; /bin/sleep 30','attempt-launcher',process.execPath,executable,'--root',root,...start],{detached:true,env:{...process.env,PATH:''},stdio:['ignore','pipe','pipe']});
    const closed=new Promise(resolve=>launcher.once('close',resolve));
    const output=await new Promise((resolve,reject)=>{
      let output='';launcher.stdout.on('data',bytes=>{output+=bytes;if(output.includes('\n'))resolve(output);});
      launcher.once('error',reject);launcher.once('exit',()=>reject(Error('launcher exited before acquisition')));
    });
    assert.equal(JSON.parse(output).event,'acquired');
    process.kill(-launcher.pid,'SIGKILL');await closed;launcher=null;
    assert.equal((await nativeCli(executable,root,['heartbeat'])).value.event,'heartbeat');
  } finally {if(launcher)process.kill(-launcher.pid,'SIGKILL');if(root)await killAttempt(root);await fixture.cleanup();}
});

test('failed PID bootstrap releases endpoint ownership and preserves foreign metadata',async()=>{
  const {mkdir,rmdir}=await import('node:fs/promises');
  const { readFileSync } = await import('node:fs');
  const fixture=await nativeFixture();
  try {
    const state=await setup(fixture,'bad-pid'),path=join(state.root,'.job-apply-attempt.pid');
    let notifications = 0;
    const options = { idleMilliseconds: 20, onReady: () => {
      notifications++;
      assert.equal(readFileSync(path, 'utf8'), `${process.pid}\n`);
    } };
    await mkdir(path);
    await assert.rejects(runAttemptBroker(state.root, state.claims, state.provider, options));
    assert.equal(notifications, 0);
    assert.equal((await stat(path)).isDirectory(),true);
    await rmdir(path);
    await writeFile(path, '999999999\n', { mode: 0o600 });
    await runAttemptBroker(state.root, state.claims, state.provider, options);
    assert.equal(notifications, 1);
    await assert.rejects(stat(path), { code: 'ENOENT' });
  } finally {await fixture.cleanup();}
});

test('invalid earlier handoff status never contacts or changes an installed live attempt',async()=>{
  const fixture=await nativeFixture();let root;
  try {
    const state=await setup(fixture,'invalid-duplicate');root=state.root;
    await state.claims.select('job',1n,true);const executable=await installAttempt(fixture);
    assert.equal((await nativeCli(executable,root,start)).value.event,'acquired');
    const names=['coordinator.json','jobs.json','.job-apply-attempt.pid'];
    const before=await Promise.all(names.map(name=>readFile(join(root,name),'utf8')));
    const input=join(fixture.root,'session.json');await writeFile(input,'{"status":"active"}');
    const result=await nativeCli(executable,root,['handoff','--status','invalid','--status','needs_info','--input',input]);
    assert.equal(result.exitCode,2);
    assert.deepEqual(result.value,{ok:false,error:{code:'invalid_invocation'}});
    assert.equal(result.stderr,'');
    assert.deepEqual(await Promise.all(names.map(name=>readFile(join(root,name),'utf8'))),before);
    assert.equal((await nativeCli(executable,root,['heartbeat'])).value.event,'heartbeat');
  } finally {if(root)await killAttempt(root);await fixture.cleanup();}
});

test('interrupted PID publication preserves Store status, claim recovery and later broker startup',{timeout:30000},async()=>{
  const {child}=await import('./exclusive_file_lock_support.mjs');
  const {text}=await import('../runtime/contracts/workspace/values.js');
  const fixture=await nativeFixture();
  const script=`
    import {open} from 'node:fs/promises';
    import {join} from 'node:path';
    import {runAttemptBroker} from './runtime/cli/attempt-broker.js';
    import {NativeJobsRepository} from './runtime/store/native-jobs.js';
    import {loadPosixFlockProvider} from './runtime/store/posix-flock.js';
    import {ClaimsService} from './runtime/workspace-core/claims.js';
    const [root,addon,mode]=process.argv.slice(1);
    const probe=await open(join(root,'.store.lock'),'r');
    const prototype=Object.getPrototypeOf(probe);await probe.close();
    const originalTruncate=prototype.truncate,originalWrite=prototype.writeFile;
    let armed=false;
    prototype.truncate=async function(...args) {
      const result=await Reflect.apply(originalTruncate,this,args);armed=true;
      if(mode==='kill')process.kill(process.pid,'SIGKILL');
      return result;
    };
    prototype.writeFile=async function(...args) {
      if(armed&&mode==='write-failure')throw Error('injected write failure');
      return Reflect.apply(originalWrite,this,args);
    };
    const provider=loadPosixFlockProvider(addon);
    try {
      await runAttemptBroker(root,new ClaimsService(new NativeJobsRepository(root,provider)),provider,{idleMilliseconds:20});
      console.log('unexpected-success');
    } catch(error) {
      if(error.message!=='injected write failure')throw error;
      console.log('write-failed');
    }
  `;
  try {
    for(const mode of ['kill','write-failure']) for(const priorPid of [null,'999999999\n']) {
      const state=await setup(fixture,`${mode}-${priorPid===null?'absent':'stale'}`),root=state.root;
      await state.claims.select('job',1n,true);await state.claims.acquire('job',text('owner'),2n);
      const pidPath=join(root,'.job-apply-attempt.pid');
      if(priorPid!==null)await writeFile(pidPath,priorPid,{mode:0o600});
      const coordinator=await readFile(join(root,'coordinator.json'),'utf8');
      const worker=child(script,[root,fixture.receipt.artifact,mode]);
      try {
        if(mode==='kill')assert.equal((await worker.exited).signal,'SIGKILL');
        else {await worker.line('write-failed');await worker.success();}
      } finally {await worker.stop();}
      assert.equal(await readFile(pidPath,'utf8').catch(error=>error.code==='ENOENT'?null:Promise.reject(error)),priorPid);
      assert.equal(await readFile(join(root,'coordinator.json'),'utf8'),coordinator);
      assert.equal(plain(await state.claims.status()).claim.jobId,'job');
      state.clock.now='2026-09-10T12:10:00Z';
      assert.equal(plain(await state.claims.recover('job',text('recovery'))).job.id,'job');
      const recovered=await readFile(join(root,'coordinator.json'),'utf8');
      await runAttemptBroker(root,state.claims,state.provider,{idleMilliseconds:20});
      assert.equal(await readFile(join(root,'coordinator.json'),'utf8'),recovered);
      assert.equal(plain(await state.claims.status()).claim.jobId,'job');
    }
  } finally {await fixture.cleanup();}
});

test('orphan PID staging prefixes remain disposable while unsafe staging metadata is rejected',async()=>{
  const {chmod,unlink,symlink}=await import('node:fs/promises');
  const {nativeAttemptPidPendingName}=await import('../runtime/store/native-store-layout.js');
  const fixture=await nativeFixture();
  try {
    const state=await setup(fixture,'pending-pid'),path=join(state.root,nativeAttemptPidPendingName);
    for(const prefix of ['', '1', '12345', '12345\n']) {
      await writeFile(path,prefix,{mode:0o600});
      assert.equal(plain(await state.claims.status()).claim,null);
    }
    for(const invalid of ['garbage','0','\n','1\n\n','9'.repeat(22)]) {
      await writeFile(path,invalid);await assert.rejects(state.claims.status());
    }
    await writeFile(path,'123');await chmod(path,0o644);await assert.rejects(state.claims.status());
    await unlink(path);const target=join(fixture.root,'external-pid');
    await writeFile(target,'123\n',{mode:0o600});await symlink(target,path);
    await assert.rejects(state.claims.status());
  } finally {await fixture.cleanup();}
});

test('job revision drift stops renewal and preserves the claim for explicit recovery', async () => {
  const { AttemptAuthority } = await import('../runtime/cli/attempt-authority.js');
  const { TaskIntakeService } = await import('../runtime/workspace-core/task-intake.js');
  const fixture = await nativeFixture();
  try {
    for (const detect of ['handoff', 'heartbeat']) {
      const state = await setup(fixture, `revision-drift-${detect}`);
      await state.claims.select('job', 1n, true);
      let tick, cancelled = false, stopped = false;
      const authority = new AttemptAuthority(state.claims, {
        timers: { every(callback) { tick = callback; return 1; }, cancel() { cancelled = true; } },
        onHeartbeatFailure() { stopped = true; },
      });
      await authority.acquire(fromJSON({ command: 'start', id: 'job', owner: 'owner', expectedRevision: 2 }));
      await authority.dispatch(fromJSON({ command: 'progress', session: { status: 'active' } }));
      await new TaskIntakeService(state.repository, () => state.clock.now).intake(fromJSON({
        url: 'https://example.invalid/job', role: 'Engineer', company: 'Synthetic', location: 'Remote',
      }));
      assert.equal((await read(state.root, 'jobs.json')).jobs.job.revision, 4);
      const before = await readFile(join(state.root, 'coordinator.json'), 'utf8');
      const session = await readFile(join(state.root, 'sessions/job.json'), 'utf8');
      if (detect === 'handoff') await assert.rejects(authority.dispatch(fromJSON({
        command: 'handoff', status: 'needs_info', session: { status: 'active' },
      })), /job revision conflict/);
      else await tick();
      assert.equal(cancelled, true);
      assert.equal(stopped, true);
      await assert.rejects(authority.dispatch(fromJSON({ command: 'heartbeat' })), /not active/);
      assert.equal(await readFile(join(state.root, 'coordinator.json'), 'utf8'), before);
      assert.equal(await readFile(join(state.root, 'sessions/job.json'), 'utf8'), session);
      await assert.rejects(state.claims.recover('job', fromJSON('recovery')), /live claim/);
      state.clock.now = '2026-09-10T12:10:00Z';
      assert.ok(plain(await state.claims.recover('job', fromJSON('recovery'))).token);
    }
  } finally { await fixture.cleanup(); }
});

test('a complete broker request waits for a busy Store while incomplete frames still expire', { timeout: 15000 }, async () => {
  const { open } = await import('node:fs/promises');
  const { createConnection } = await import('node:net');
  const fixture = await nativeFixture();
  let running, lock, release;
  try {
    const state = await setup(fixture, 'slow-acquisition');
    await state.claims.select('job', 1n, true);
    running = runAttemptBroker(state.root, state.claims, state.provider, { idleMilliseconds: 10000 });
    const socketPath = attemptSocketPath(state.root, process.getuid());
    await eventually(async () => !!(await stat(socketPath).catch(() => null)));
    lock = await open(join(state.root, '.store.lock'), 'r+');
    assert.equal(state.provider.tryLock(lock.fd), true);
    release = setTimeout(() => state.provider.unlock(lock.fd), 1400);
    const started = Date.now();
    const acquired = plain(await requestAttempt(state.root, fromJSON({ command: 'start', id: 'job', owner: 'owner', expectedRevision: 2 })));
    assert.ok(Date.now() - started >= 1200);
    assert.equal(acquired.event, 'acquired');
    assert.equal(acquired.attempt.job.revision, 3);
    await new Promise((resolve, reject) => {
      const socket = createConnection(socketPath);
      const timer = setTimeout(() => { socket.destroy(); reject(Error('incomplete frame did not expire')); }, 3000);
      socket.once('connect', () => socket.write('{'));
      socket.once('close', () => { clearTimeout(timer); resolve(); });
      socket.on('error', reject);
    });
    assert.equal(plain(await requestAttempt(state.root, fromJSON({ command: 'heartbeat' }))).event, 'heartbeat');
    assert.equal(plain(await requestAttempt(state.root, fromJSON({ command: 'handoff', status: 'needs_info', session: { status: 'active' } }))).event, 'handed_off');
    await running;
  } finally {
    clearTimeout(release);
    if (lock) { try { await lock.close(); } catch {} }
    if (running) { process.emit('SIGTERM'); await running; }
    await fixture.cleanup();
  }
});
