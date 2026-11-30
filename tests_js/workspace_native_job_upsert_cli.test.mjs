import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { setup, snapshot, cli } from './workspace_native_claims_support.mjs';
import { fromJSON } from '../runtime/contracts/workspace/values.js';
import { trackJobEligible } from '../runtime/workspace-core/track-work.js';

test('Python-free upsert CLI previews without writes and commits only the reviewed batch', {timeout:60000}, async () => {
  const fixture = await nativeFixture();
  try {
    const {root} = await setup(fixture,'upsert-cli');
    const payload={jobs:[{url:'https://example.invalid/upsert-cli',role:'Native upsert role',source:'Search'}, {url:''}]};
    const before=await snapshot(root);
    const preview=await cli(fixture,root,'job-upsert-preview',['--origin','agent'],payload);
    assert.equal(preview.committed,false);
    assert.deepEqual(preview.summary,{create:1,update:0,noop:0,conflict:0,invalid:1});
    assert.deepEqual(await snapshot(root),before);
    for(const args of [[],['--origin','migration'],['--origin','agent','--token','extra'],['--origin','agent','--unknown','x']]) {
      await assert.rejects(()=>cli(fixture,root,'job-upsert-preview',args,payload));
    }
    await assert.rejects(()=>cli(fixture,root,'job-upsert-commit',['--origin','agent'],payload),/token/);
    await assert.rejects(()=>cli(fixture,root,'job-upsert-commit',['--origin','agent','--token','forged'],payload),/drifted/);
    assert.deepEqual(await snapshot(root),before);
    const committed=await cli(fixture,root,'job-upsert-commit',['--origin','agent','--token',preview.token],payload);
    assert.equal(committed.committed,true);
    assert.deepEqual(committed.decisions,preview.decisions);
    const saved=await cli(fixture,root,'job-get',['--id',preview.decisions[0].id]);
    assert.equal(saved.role,'Native upsert role');
    assert.equal(saved.status,'saved');
    assert.equal(saved.provenance['/role'].origin,'agent');
    await assert.rejects(()=>cli(fixture,root,'job-upsert-commit',['--origin','agent','--token',preview.token],payload),/drifted/);
    const again=await cli(fixture,root,'job-upsert-preview',['--origin','agent'],payload);
    assert.equal(again.summary.noop,1);
    const settled=await snapshot(root);
    assert.equal((await cli(fixture,root,'job-upsert-commit',['--origin','agent','--token',again.token],payload)).committed,false);
    assert.deepEqual(await snapshot(root),settled);
    for(const name of Object.keys(before).filter(name=>name!=='jobs.json')) assert.equal(settled[name],before[name],name);
  } finally {await fixture.cleanup();}
});

test('bulk upsert stdin accepts the same reviewed batch as file input', {timeout:60000}, async () => {
  const {spawn} = await import('node:child_process');
  const fixture = await nativeFixture();
  try {
    const {root} = await setup(fixture,'upsert-stdin');
    const payload = {jobs:Array.from({length:10},(_,index)=>({url:`https://example.invalid/bulk-${index}`,description:'a'.repeat(8192)}))};
    const stdin = (command,token) => new Promise((resolve,reject) => {
      const child = spawn(process.execPath,['runtime/cli/native-jobs.js','--root',root,'--native-lock',fixture.receipt.artifact,
        command,'--origin','agent','--input','-',...(token?['--token',token]:[])],{cwd:new URL('../',import.meta.url),env:{PATH:''}});
      let stdout='',stderr='';
      child.stdout.on('data',bytes=>{stdout+=bytes;});
      child.stderr.on('data',bytes=>{stderr+=bytes;});
      child.on('error',reject);
      child.on('close',code=>{
        if(code!==0) return reject(Error(stderr));
        try {resolve(JSON.parse(stdout));} catch(error){reject(error);}
      });
      child.stdin.on('error',()=>{});
      child.stdin.end(JSON.stringify(payload));
    });
    const file = await cli(fixture,root,'job-upsert-preview',['--origin','agent'],payload);
    assert.equal(file.summary.create,10);
    const before = await snapshot(root);
    assert.deepEqual(await stdin('job-upsert-preview'),file);
    assert.deepEqual(await snapshot(root),before);
    const committed=await stdin('job-upsert-commit',file.token);
    assert.equal(committed.committed,true);
    assert.deepEqual(committed.decisions,file.decisions);
  } finally {await fixture.cleanup();}
});

test('track intake binds the approved destination and preserves existing application records', {timeout:60000}, async () => {
  const fixture = await nativeFixture();
  try {
    const { root, jobs } = await setup(fixture, 'upsert-track');
    const call = (command, args, payload) => cli(fixture, root, command, args, payload);
    const preview = payload => call('job-upsert-preview', ['--origin', 'agent'], payload);
    const commit = (payload, token) => call('job-upsert-commit', ['--origin', 'agent', '--token', token], payload);
    const engineering = await call('track-create', [], { name: 'Engineering' });
    const consulting = await call('track-create', [], { name: 'Consulting' });
    const ashby = suffix => `https://jobs.ashbyhq.com/fictional/aaaaaaaa-bbbb-cccc-dddd-00000000000${suffix}`;
    const existing = await call('job-create', [], {
      url: ashby(1), role: 'Saved role', source: 'linkedin', sourceId: '123', notes: 'Keep this note',
    });
    const canonical = await call('job-create', [], {
      url: 'https://job-boards.greenhouse.io/fictional/jobs/451', source: 'linkedin', sourceId: '451',
    });
    const external = { url: 'https://www.gofractional.com/jobs/fictional', source: 'go-fractional', role: 'Consultant' };
    const payload = { trackId: consulting.id, jobs: [
      { url: ashby(2), source: 'hn', role: 'New role' },
      { url: `${ashby(1)}/application?utm_source=board`, role: 'Report title', source: 'other board' },
      external, { url: 'https://example.invalid/job' },
      { url: canonical.url, source: 'recruiter-email', sourceId: 'new-source' },
    ] };
    const before = await snapshot(root);
    const planned = await preview(payload);
    assert.deepEqual(planned.track, { id: consulting.id, name: consulting.name, revision: 1 });
    assert.deepEqual(planned.summary, { create: 2, update: 2, noop: 0, conflict: 1, invalid: 0 });
    assert.deepEqual(planned.decisions[1], { index: 1, action: 'update', id: existing.id, fields: ['track'] });
    assert.match(planned.decisions[3].reason, /application or handoff to preserve/);
    await assert.rejects(preview({ ...payload, trackId: null }), /invalid job track id/);
    await assert.rejects(preview({ ...payload, trackId: 'track-00000000-0000-0000-0000-000000000000' }), /track does not exist/);
    await assert.rejects(commit({ ...payload, trackId: engineering.id }, planned.token), /drifted/);
    assert.deepEqual(await snapshot(root), before);

    const renamed = await call('track-update', ['--id', consulting.id, '--expected-revision', '1'], { name: 'AI Consulting' });
    await assert.rejects(commit(payload, planned.token), /drifted/);
    const review = await preview(payload);
    assert.equal(review.track.revision, renamed.revision);
    assert.deepEqual((await commit(payload, review.token)).decisions, review.decisions);
    const records = await call('job-list', ['--track-id', consulting.id]);
    assert.equal(records.length, 4);
    const saved = records.find(job => job.id === existing.id);
    const { track, provenance, revision, updatedAt, ...retained } = saved;
    const { revision: priorRevision, provenance: priorProvenance, updatedAt: _priorUpdatedAt, ...prior } = existing;
    assert.deepEqual(retained, prior);
    const { '/track': selectionProvenance, ...retainedProvenance } = provenance;
    assert.deepEqual(retainedProvenance, priorProvenance);
    assert.equal(selectionProvenance.origin, 'human');
    assert.equal(revision, priorRevision + 1);
    assert.deepEqual(track, { id: consulting.id, decision: 'uncertain', revision, reason: 'criteria_changed' });
    const crossPost = records.find(job => job.id === canonical.id);
    assert.equal(crossPost.source, canonical.source);
    assert.equal(crossPost.sourceId, canonical.sourceId);
    assert.equal(trackJobEligible(fromJSON(saved), consulting.id, false, consulting.searchDigest), false);
    const approved = await call('track-approve', ['--id', saved.id, '--expected-revision', String(saved.revision)]);
    assert.equal(trackJobEligible(fromJSON(approved), consulting.id, true, consulting.searchDigest), true);
    const repeated = await preview(payload);
    assert.deepEqual(repeated.summary, { create: 0, update: 0, noop: 4, conflict: 1, invalid: 0 });
    const otherTrack = await preview({ trackId: engineering.id, jobs: [external] });
    assert.match(otherTrack.decisions[0].reason, /different track/);
    assert.equal((await commit({ trackId: engineering.id, jobs: [external] }, otherTrack.token)).committed, false);
    const conflictingIdentity = await preview({ trackId: engineering.id, jobs: [
      { url: canonical.url, source: saved.source, sourceId: saved.sourceId },
    ] });
    assert.match(conflictingIdentity.decisions[0].reason, /do not resolve to one active record/);
    assert.equal((await call('job-get', ['--id', 'job'])).revision, 1);
    const settled = await snapshot(root);
    for (const name of Object.keys(before).filter(name => name !== 'jobs.json')) assert.equal(settled[name], before[name], name);
    assert.equal((await jobs.list({ trackId: engineering.id })).length, 0);
  } finally { await fixture.cleanup(); }
});
