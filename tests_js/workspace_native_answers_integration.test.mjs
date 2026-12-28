import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, realpath, writeFile, unlink } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { nativeFixture } from './exclusive_file_lock_support.mjs';
import { loadPosixFlockProvider } from '../runtime/store/posix-flock.js';
import { NativeJobsRepository, initializeJobsFixture } from '../runtime/store/native-jobs.js';
import { atomicWritePointJson } from '../runtime/store/point-persistence.js';
import { AnswersService } from '../runtime/workspace-core/answers.js';
import { JobsService } from '../runtime/workspace-core/jobs.js';
import { jobsHttp } from '../runtime/workspace-core/jobs-http.js';
import { fromJSON, serialize } from '../runtime/contracts/workspace/values.js';

const execute = promisify(execFile);

test('native answers share locked durable state across HTTP and Python-free CLI', { timeout: 60000 }, async t => {
    const fixture = await nativeFixture();
    try {
        const root = join(await realpath(fixture.root), 'answers');
        await initializeJobsFixture(root);
        const provider = loadPosixFlockProvider(fixture.receipt.artifact);
        const repository = new NativeJobsRepository(root, provider);
        const service = new AnswersService(repository);
        const jobs = new JobsService(repository);
        const path = join(root, 'answers.json');
        const cli = async args => execute(process.execPath, [join(process.cwd(), 'runtime/cli/native-jobs.js'),
            '--root', root, '--native-lock', fixture.receipt.artifact, ...args], { env: { PATH: '' } });
        await t.test('legacy session reads remain usable and byte preserving after native activation', async () => {
            const path = join(root, 'sessions', 'legacy-session.json');
            const bytes = Buffer.from(JSON.stringify({
                schemaVersion: 1, applicationId: 'legacy-session', status: 'active', ats: 'lever',
                company: 'Private', role: 'Secret', url: 'https://private.invalid', answerKeys: [],
                pendingFields: [{ question: 'Private question', state: 'missing' }],
                createdAt: '2026-09-15T12:00:00Z', updatedAt: '2026-09-15T12:00:00Z',
            }));
            await writeFile(path, bytes, { mode: 0o600 });
            await service.query();
            assert.deepEqual(await readFile(path), bytes);
        });
        await t.test('HTTP creation and CLI editing persist and missing details return 404', async () => {
            const result = await jobsHttp(jobs, repository, 'POST', '/api/answers', JSON.stringify({ answer: {
                key: 'shared', question: 'Preferred location?', state: 'confirmed', value: 'Remote'
            } }));
            assert.equal(result.status, 200);
            const patch = join(fixture.root, 'answer-patch.json');
            await writeFile(patch, '{"value":"Hybrid"}');
            const updated = JSON.parse((await cli(['answer-update', '--key', 'shared', '--expected-revision', '1', '--input', patch])).stdout);
            assert.equal(updated.revision, 2);
            assert.equal(JSON.parse(serialize(await new AnswersService(new NativeJobsRepository(root, provider)).get('shared'))).value, 'Hybrid');
            assert.equal(JSON.parse(await readFile(path, 'utf8')).answers.shared.value, 'Hybrid');
            assert.equal((await jobsHttp(jobs, repository, 'GET', '/api/answers/by-key/bWlzc2luZw')).status, 404);
        });
        await t.test('concurrent CLI writers admit one expected revision', async () => {
            const patch = join(fixture.root, 'answer-concurrent.json');
            await writeFile(patch, '{"value":"Concurrent"}');
            const results = await Promise.allSettled(Array.from({ length: 4 }, () => cli([
                'answer-update', '--key', 'shared', '--expected-revision', '2', '--input', patch
            ])));
            assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
            for (const result of results.filter(result => result.status === 'rejected')) assert.match(result.reason.stderr, /revision conflict/);
            assert.equal(JSON.parse(await readFile(path, 'utf8')).answers.shared.revision, 3);
        });
        await t.test('failed persistence and invalid documents leave canonical bytes unchanged', async () => {
            const before = await readFile(path);
            const failing = new NativeJobsRepository(root, provider, async (file, ...args) => {
                if (basename(file) === 'answers.json') throw Error('injected answer write failure');
                return atomicWritePointJson(file, ...args);
            });
            await assert.rejects(new AnswersService(failing).update('shared', fromJSON({ value: 'Not saved' }), 3n), /injected answer write failure/);
            assert.deepEqual(await readFile(path), before);
            const corrupted = Buffer.from('{"schemaVersion":1,"answers":[],"metadata":{}}');
            await writeFile(path, corrupted);
            await assert.rejects(service.query(), /object/);
            assert.deepEqual(await readFile(path), corrupted);
            await writeFile(path, before);
        });
        await t.test('unsupported reference state is rejected before assuming empty counts', async () => {
            const before = await readFile(path);
            await writeFile(join(root, 'history.jsonl'), '', { mode: 0o600 });
            await assert.rejects(service.query(), /unsupported state/);
            assert.deepEqual(await readFile(path), before);
            await unlink(join(root, 'history.jsonl'));
        });
        await t.test('sensitive HTTP and CLI output is redacted until explicit reveal', async () => {
            await service.put(fromJSON({ key: 'private', question: 'Private fixture?', state: 'sensitive', value: 'synthetic-sensitive' }), true);
            const response = await jobsHttp(jobs, repository, 'GET', '/api/answers/private');
            assert.equal(response.status, 200);
            assert.equal(response.body.includes('synthetic-sensitive'), false);
            assert.equal((await cli(['answer-list'])).stdout.includes('synthetic-sensitive'), false);
            const reveal = await jobsHttp(jobs, repository, 'POST', '/api/answers/private/reveal', '{}');
            assert.equal(JSON.parse(reveal.body).value, 'synthetic-sensitive');
        });
    } finally { await fixture.cleanup(); }
});

test('Guided permission requires explicit, current owner approval and one live field', async t => {
  const { setup, cli, plain, snapshot } = await import('./workspace_native_claims_support.mjs');
  const { ApplicationAuthorityService } = await import('../runtime/workspace-core/application-authority.js');
  const { AttemptAuthority } = await import('../runtime/cli/attempt-authority.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root, jobs, repository, claims, clock } = await setup(fixture, 'guided');
  const answers = new AnswersService(repository);
  const grant = async (key, revision, decision = 'allow', confirmed = true) => cli(fixture, root, 'answer-guided-use',
    ['--key', key, '--expected-id', plain(await answers.get(key)).guidedUseId, '--expected-revision', String(revision), '--decision', decision, ...(confirmed ? ['--owner-confirmed'] : [])]);
  const scope = { country: 'US' };
  const auth = { key: 'auth', question: 'Are you legally authorized to work in the United States?',
    fieldClass: 'authorization', state: 'confirmed', scope, sensitivity: 'high', value: 'Yes' };
  const sponsor = { ...auth, key: 'sponsor', question: 'Will you now or in the future require sponsorship?',
    fieldClass: 'sponsorship', value: 'No' };
  const saved = plain(await answers.put(fromJSON(auth), true));
  assert.equal(saved.guidedUseAllowed, false);
  assert.equal(Object.hasOwn(saved, 'value'), false);
  await answers.put(fromJSON(sponsor), true);
  const http = payload => jobsHttp(jobs, repository, 'PATCH', '/api/answers/auth', JSON.stringify(payload));
  const request = { guidedUseId: saved.guidedUseId, guidedUse: 'allow', expectedRevision: 1, ownerConfirmed: true };
  const before = await snapshot(root);
  await assert.rejects(grant('auth', 1, 'allow', false));
  await assert.rejects(grant('auth', 1, 'maybe'));
  assert.throws(() => answers.put(fromJSON({ ...auth, guidedUseGrant: {} }), true, 1n), /guided use separately/);
  for (const extra of [{ ownerConfirmed: false }, { ownerConfirmed: 'true' }, { rememberSensitive: true },
    { patch: { value: 'No' } }, { expectedRevision: 0 }, { guidedUse: 'enable' }]) {
    assert.notEqual((await http({ ...request, ...extra })).status, 200);
  }
  assert.deepEqual(await snapshot(root), before);
  const changed = await http(request);
  assert.equal(changed.status, 200);
  const row = JSON.parse(changed.body);
  assert.equal(row.guidedUseAllowed, true);
  assert.equal(row.revision, 2);
  assert.doesNotMatch(changed.body, /"value":|"Yes"|guidedUseGrant/);
  const after = await snapshot(root);
  assert.deepEqual({ ...after, 'answers.json': before['answers.json'] }, before);
  const records = JSON.parse(after['answers.json']).answers;
  assert.deepEqual(records.sponsor, JSON.parse(before['answers.json']).answers.sponsor);
  assert.equal(records.auth.guidedUseGrant.source, 'user');
  assert.equal(records.auth.rememberedWithConsentAt, saved.rememberedWithConsentAt);
  await assert.rejects(grant('auth', 1, 'revoke'), /revision conflict/);
  assert.deepEqual(await snapshot(root), after);
  assert.equal((await grant('sponsor', 1)).guidedUseAllowed, true);
  const service = new ApplicationAuthorityService(repository, () => clock.now);
  const broker = new AttemptAuthority(claims, {}, service);
  t.after(() => broker.close());
  await claims.select('job', 1n, true);
  await broker.acquire(fromJSON({ command: 'start', id: 'job', owner: 'fixture', expectedRevision: 2 }));
  const interrupts = { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
    providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false, finalAction: false };
  const guidedUse = { guidedUseId: saved.guidedUseId, answerRevision: 2, attemptRevision: 3, scope, fieldClass: 'authorization', sensitivity: 'high',
    formApproved: true, question: 'Are you legally authorized to work in the US?' };
  const check = async (fields = {}, options = {}) => {
    const { response } = await broker.dispatch(fromJSON({ command: 'authority-evaluate', evaluation: {
      guidedUse: { ...guidedUse, ...fields }, operations: ['fill_confirmed_answer'], destinationUrl: 'https://example.invalid/job',
      answerRefs: [], sensitiveAnswerRefs: ['auth'], interrupts, ...options,
    } }));
    assert.doesNotMatch(serialize(response), /"Yes"|question|token|authorization"|example.invalid/);
    return plain(response).decision.authorized;
  };
  assert.equal(await check(), true);
  const live = { guidedUseId: records.sponsor.guidedUseId, fieldClass: 'sponsorship',
    question: 'Will you now or in the future require Synthetic to sponsor an immigration case in order to employ you?' };
  const refs = { sensitiveAnswerRefs: ['sponsor'] };
  assert.equal(await check(live, refs), true);
  assert.equal(await check({ ...live, question: live.question.replace('Synthetic', 'Someone else') }, refs), false);
  for (const fields of [{ guidedUseId: 'stale' }, { formApproved: false }, { attemptRevision: 2 }, { answerRevision: 1 }, { scope: { country: 'CA' } },
    { scope: { ...scope, employer: 'Other' } }, { sensitivity: 'none' }, { fieldClass: 'sponsorship' },
    { question: 'Are you legally authorized to work in the US without sponsorship?' }, { question: 'I certify my legal status' },
    { question: 'Are you NOT authorized to work in the US?' }, { additional: 'unexpected' }]) {
    assert.equal(await check(fields), false);
  }
  for (const options of [{ destinationUrl: 'https://example.invalid/other' }, { destinationUrl: 'https://other.invalid/job' },
    { operations: ['submit'] }, { operations: ['fill_confirmed_answer', 'navigate_non_final'] },
    { sensitiveAnswerRefs: ['auth', 'sponsor'] }, { answerRefs: ['other'] },
    ...Object.keys(interrupts).map(key => ({ interrupts: { ...interrupts, [key]: true } }))]) {
    assert.equal(await check({}, options), false);
  }
  assert.equal((await grant('auth', 2, 'revoke')).guidedUseAllowed, false);
  assert.equal(await check(), false);
  assert.equal(await check({ answerRevision: 3 }), false);
  await grant('auth', 3);
  assert.equal(await check(), false);
  assert.equal(await check({ answerRevision: 4 }), true);
  await answers.update('auth', fromJSON({ value: 'No' }), 4n, true);
  assert.equal(await check({ answerRevision: 5 }), false);
  assert.equal(await check(live, refs), true);
  const observation = fromJSON({ question: sponsor.question, scope, state: 'missing' });
  const beforeObservation = JSON.parse((await snapshot(root))['answers.json']).answers.sponsor;
  const observed = plain(await answers.observe(observation));
  assert.equal(observed.guidedUseAllowed, true);
  assert.equal(observed.revision, 3);
  const afterObservation = JSON.parse((await snapshot(root))['answers.json']).answers.sponsor;
  assert.deepEqual(afterObservation.guidedUseGrant, { ...beforeObservation.guidedUseGrant, answerRevision: 3 });
  assert.equal(afterObservation.value, beforeObservation.value);
  assert.equal(await check(live, refs), false);
  const refreshed = { ...live, answerRevision: 3 };
  assert.equal(await check(refreshed, refs), true);
  clock.now = '2026-09-10T13:00:00Z';
  assert.equal(await check(refreshed, refs), false);
  await grant('sponsor', 3, 'revoke');
  const revoked = JSON.parse((await snapshot(root))['answers.json']).answers.sponsor.guidedUseGrant;
  assert.equal(revoked.enabled, false);
  assert.equal(revoked.source, 'user');
  assert.equal(plain(await answers.observe(observation)).guidedUseAllowed, false);
  const latest = JSON.parse((await snapshot(root))['answers.json']).answers.sponsor;
  assert.deepEqual(latest.guidedUseGrant, { ...revoked, answerRevision: 5 });
});

test('reusable grants exclude unconfirmed, unscoped, nonbinary, consent and unrelated answers', async t => {
  const { setup } = await import('./workspace_native_claims_support.mjs');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { repository } = await setup(fixture, 'ineligible');
  const service = new AnswersService(repository);
  const prototype = { question: 'Are you authorized to work in the US?', value: 'Yes',
    state: 'confirmed', sensitivity: 'high', fieldClass: 'authorization', scope: { country: 'US' } };
  const cases = [{ state: 'inferred' }, { scope: {} }, { scope: { country: 'CA' } }, { value: 'Long narrative' },
    { fieldClass: 'salary' }, { sensitivity: 'none' }, { state: 'sensitive', consentIntent: { kind: 'agreement', purpose: 'legal' } }];
  for (const [index, change] of cases.entries()) {
    const key = 'case-' + index;
    const { repository: isolated } = await setup(fixture, key);
    const answers = new AnswersService(isolated);
    await answers.put(fromJSON({ ...prototype, key, ...change }), true);
    await assert.rejects(answers.setGuidedUse(key, 1n, 'allow', true, 'legacy'), /not eligible/);
  }
  await service.put(fromJSON({ ...prototype, key: 'one' }), true);
  await service.put(fromJSON({ ...prototype, key: 'two', question: 'Are you legally authorized to work in the US?' }), true);
  const identity = async key => JSON.parse(serialize(await service.get(key))).guidedUseId;
  await service.setGuidedUse('one', 1n, 'allow', true, await identity('one'));
  await assert.rejects(service.setGuidedUse('two', 1n, 'allow', true, await identity('two')), /existing permission/);
});

test('deletion cannot transfer an old permission decision to a replacement answer', async t => {
  const { setup, plain, snapshot } = await import('./workspace_native_claims_support.mjs');
  const { AnswerLifecycleService } = await import('../runtime/workspace-core/answer-lifecycle.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const { root, repository, clock } = await setup(fixture, 'replacement');
  const answers = new AnswersService(repository, () => clock.now);
  const lifecycle = new AnswerLifecycleService(repository, () => clock.now);
  const answer = { key: 'work', question: 'Are you authorized to work in the US?', fieldClass: 'authorization',
    value: 'Yes', state: 'confirmed', sensitivity: 'high', scope: { country: 'US' } };
  const first = plain(await answers.put(fromJSON(answer), true));
  await lifecycle.trash(answer.key, BigInt(first.revision));
  await lifecycle.delete(answer.key, BigInt(first.revision + 1));
  const replacement = plain(await answers.put(fromJSON({ ...answer, value: 'No' }), true));
  assert.equal(replacement.revision, first.revision);
  assert.notEqual(replacement.guidedUseId, first.guidedUseId);
  const before = await snapshot(root);
  await assert.rejects(answers.setGuidedUse(answer.key, BigInt(first.revision), 'allow', true, first.guidedUseId), /revision conflict/);
  assert.deepEqual(await snapshot(root), before);
  const allowed = plain(await answers.setGuidedUse(answer.key, BigInt(replacement.revision), 'allow', true, replacement.guidedUseId));
  assert.equal(allowed.guidedUseAllowed, true);
});

test('Campaign checks the complete question, posting and revision for five observed screens', async t => {
  const { setup, plain, read, write, snapshot } = await import('./workspace_native_claims_support.mjs');
  const { ApplicationAuthorityService } = await import('../runtime/workspace-core/application-authority.js');
  const { AttemptAuthority } = await import('../runtime/cli/attempt-authority.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const prompts = [
      "Are you legally authorized to work in the US?",
      "Will you now or in the future require Emergence AI to sponsor an immigration case in order to employ you?",
      "Are you legally authorized to work in the United States or Canada?",
      "Will you now or in the future require GC AI to commence or sponsor an immigration or work permit case in order to employ you in the country you plan to live and work in (for example, an H-1B or other employment-based work permit sponsorship)?",
      "Are you able to travel to working sessions and offsites in other hub cities for up to one week per quarter (~10%)?"
  ];
  const us = { country: 'US' };
  const rows = [
    ['eligible', 'authorization', us, 'Are you authorized to work in the United States?'],
    ['sponsor', 'sponsorship', us, 'Will you now or in the future require sponsorship?'],
    ['combined', 'authorization', { countries: ['US','CA'] }, prompts[2]],
    ['permit', 'sponsorship', { ...us, employer:'GC AI' }, prompts[3]],
    ['travel', 'travel', {}, prompts[4]],
    ['occasional', 'travel', {}, 'Are you willing to travel occasionally for work?'],
  ].map(([key, fieldClass, scope, question]) => ({ key, fieldClass, scope, question,
    sensitivity: fieldClass === 'travel' ? 'none' : 'high', state:'confirmed', value: 'Yes' }));
  for (const index of [0, 2]) {
    const state = await setup(fixture, 'campaign-' + index);
    const jobs = await read(state.root,'jobs.json');
    jobs.jobs.job.company = index ? 'GC AI' : 'Emergence AI';
    const url = index ? 'https://jobs.ashbyhq.com/gc-ai/aaaaaaaa-bbbb-cccc-dddd-000000000001' : jobs.jobs.job.url;
    jobs.jobs.job.url = jobs.jobs.job.normalizedUrl = url;
    await write(state.root, 'jobs.json', jobs);
    const answers = new AnswersService(state.repository);
    for (const row of rows) await answers.put(fromJSON(row), true);
    const service = new ApplicationAuthorityService(state.repository, () => state.clock.now);
    await state.claims.select('job', 1n, true);
    await service.set(fromJSON({ mode:'campaign_to_review', runId:'run-fixture', jobIds:['job'],
      sensitiveAnswerRefs:rows.slice(0,4).map(row => row.key), durationMinutes:120 }), 0n);
    const broker = new AttemptAuthority(state.claims, {}, service);
    try {
      await broker.acquire(fromJSON({ command:'start', id:'job', owner:'fixture', expectedRevision:2 }));
      const check = async (i, fields={}, changes={}) => {
        const { key, question, scope, fieldClass, sensitivity } = rows[i];
        const evaluation = {
          destinationUrl: index ? url + '/application' : url, operations:['fill_confirmed_answer'],
          answerRefs: sensitivity === 'none' ? [key] : [], sensitiveAnswerRefs:sensitivity === 'high' ? [key] : [],
          interrupts:{ missingOrUncertainData:false, captcha:false, mfa:false, emailVerification:false,
            providerLegalConsent:false, unsupportedControls:false, unexpectedDestination:false, ambiguity:false, finalAction:false },
          campaignUse:{ question:prompts[i] ?? question, scope, fieldClass, sensitivity, answerRevision:1, ...fields },
          ...changes,
        };
        if (evaluation.campaignUse === undefined) delete evaluation.campaignUse;
        const { response } = await broker.dispatch(fromJSON({ command:'authority-evaluate', evaluation }));
        assert.doesNotMatch(serialize(response), /"Yes"|legally authorized|sponsor an immigration|offsites|claimToken/);
        return plain(response).decision.authorized;
      };
      const before = await snapshot(state.root);
      for (const i of index ? [2,3,4] : [0,1]) {
        assert.equal(await check(i), true, rows[i].key);
        assert.equal(await check(i, { answerRevision:2 }), false);
        assert.equal(await check(i, {}, { campaignUse:undefined }), false);
        assert.equal(await check(i, {}, { destinationUrl:url + '-other' }), false);
      }
      assert.equal(await check(0, { question: prompts[2] }), false);
      assert.equal(await check(0, { question: prompts[0].replace('legally','not legally') }), false);
      assert.equal(await check(1, { question: prompts[3] }), false);
      assert.equal(await check(1, { question: prompts[1].replace('Emergence AI','Another') }), false);
      assert.equal(await check(3, { scope:{country:'CA'} }), false);
      assert.equal(await check(5, { question: prompts[4] }), false);
      assert.equal(await check(4, { question: prompts[4].replace('quarter','month') }), false);
      assert.deepEqual(await snapshot(state.root),before);
      await service.revoke(1n);
      assert.equal(await check(index), false);
    } finally { await broker.close(); }
  }
});

test('Campaign respects ordinary aliases and implicit defaults without losing quantities', async () => {
  const { matchesCampaignUse } = await import('../runtime/contracts/workspace/guided-answer-use.js');
  const question = 'Have you ever worked here before?';
  const record = { key:'prior', question, state:'confirmed', value:'Yes', aliases:['are you a former employee'] };
  const check = (visible, fieldClass='general', extra={}) => matchesCampaignUse(
    fromJSON({ ...record, ...extra }), fromJSON({ question:visible, fieldClass, scope:{}, sensitivity:'none', answerRevision:1 }),
    fromJSON({ company:'Synthetic' }));
  assert.equal(check(question),true);
  assert.equal(check('Are you a former employee?', 'prior_employment', {fieldClass:'prior_employment'}),true);
  assert.equal(check('Are you a former contractor?'),false);
  const { normalizeAliases } = await import('../runtime/contracts/workspace/answers.js');
  const aliases = JSON.parse(serialize(normalizeAliases(fromJSON(['Years of experience with C++?']))));
  assert.equal(check('Years of experience with C?', 'general', { question:'How long have you used C++?', aliases }),false);
  assert.equal(check('Travel > 10%?', 'travel', {fieldClass:'travel',aliases:['travel 10']}),false);
});

test('Campaign accepts only the exact Kula posting and its application tab', async t => {
  const posting = 'https://careers.kula.ai/invoca/69543-forward-deployed-engineer';
  const form = posting + '/apply/';
  await checkCampaignDestination(t, 'Invoca', posting, form, [
    form.replace('careers.', 'jobs.'), form.replace('invoca', 'another'),
    form.replace('69543', '69544'), form + 'extra', form + '?job=other', form + '#other',
  ]);
});

test('Campaign recognizes only the Greenhouse anchor on the same HubSpot posting', async t => {
  const posting = 'https://careers.hubspot.com/en/jobs/123456/example-role/';
  const form = posting + '#grnhse_app';
  await checkCampaignDestination(t, 'HubSpot', posting, form, [
    form.replace('careers.', 'jobs.'),
    form.replace('123456', '123457'), form.replace('example-role', 'another-role'),
    form.replace('/en/', '/de/'), posting + '?job=other#grnhse_app',
    posting + '#other', form + '/extra', 'https://job-boards.greenhouse.io/embed/job_app?token=123456',
  ]);
});

async function checkCampaignDestination(t, company, posting, form, rejected) {
  const { setup, plain, read, write } = await import('./workspace_native_claims_support.mjs');
  const { ApplicationAuthorityService } = await import('../runtime/workspace-core/application-authority.js');
  const { AttemptAuthority } = await import('../runtime/cli/attempt-authority.js');
  const fixture = await nativeFixture();
  t.after(() => fixture.cleanup());
  const state = await setup(fixture, 'campaign-destination');
  const jobs = await read(state.root, 'jobs.json');
  Object.assign(jobs.jobs.job, { url:posting, normalizedUrl:posting, company, role:'Example Role' });
  await write(state.root, 'jobs.json', jobs);
  const service = new ApplicationAuthorityService(state.repository, () => state.clock.now);
  await state.claims.select('job', 1n, true);
  await service.set(fromJSON({ mode:'campaign_to_review', runId:'run-fixture', jobIds:['job'],
    sensitiveAnswerRefs:[], durationMinutes:120 }), 0n);
  const broker = new AttemptAuthority(state.claims, {}, service);
  t.after(() => broker.close());
  await broker.acquire(fromJSON({ command:'start', id:'job', owner:'fixture', expectedRevision:2 }));
  const evaluate = async destinationUrl => {
    const { response } = await broker.dispatch(fromJSON({ command:'authority-evaluate', evaluation:{
      destinationUrl, operations:['fill_canonical_profile'], answerRefs:[], sensitiveAnswerRefs:[],
      interrupts:{ missingOrUncertainData:false, captcha:false, mfa:false, emailVerification:false,
        providerLegalConsent:false, unsupportedControls:false, unexpectedDestination:false, ambiguity:false, finalAction:false },
    }}));
    return plain(response).decision;
  };
  assert.equal((await evaluate(posting)).authorized, true);
  assert.equal((await evaluate(form)).authorized, true);
  await assert.rejects(evaluate(form.replace('careers.', 'owner@careers.')), /must not contain credentials/);
  for (const other of rejected) {
    assert.equal((await evaluate(other)).reasonCode, 'unexpected_destination');
  }
  await service.revoke(1n);
  assert.equal((await evaluate(form)).authorized, false);
}
