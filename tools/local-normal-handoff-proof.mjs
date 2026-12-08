#!/usr/bin/env node
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { exec } from '../tests_js/normal_handoff_browser_support.mjs';
import { installNormalPackage, normalHarness } from '../tests_js/normal_handoff_store_support.mjs';

if (process.env.CI) throw Error('The model-driven handoff is a local fictional acceptance run');
if (process.argv.slice(2).join(' ') !== '--isolated-supplemental')
  throw Error('This runner requires --isolated-supplemental and uses only a disposable Chrome profile');
const root = await mkdtemp(join(await realpath(tmpdir()), 'normal-job-apply-agent-'));
const id = ['waiting', 'later'], receipts = [], toolEvents = [];
const mcp = fileURLToPath(new URL('../tests_js/normal_handoff_agent_mcp.mjs', import.meta.url));
const references = new Set(['SKILL.md', 'references/intake.md', 'references/application.md', 'references/readiness.md',
  'references/application-automation.md', 'references/browser.md', 'references/normal-handoff-fixture.md']);
const commands = {
  store: ['job-get', 'application-run-status', 'resume-facts-get', 'resume-resolve',
    'account-flow-classify', 'claim-status', 'application-authority-status', 'application-authority-set'],
  task: ['intake', 'snapshot', 'select', 'activity'],
  attempt: ['start', 'authority-evaluate', 'handoff'],
  submission: ['inspect'],
};
let fixture, server, optIn = false;

async function runModel(options, home) {
  const child = spawn('codex', options, { cwd: root, env: { ...process.env, CODEX_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = createInterface({ input: child.stdout });
  let failure = '', progress = '', errorOutput = '', modelMessage = '';
  lines.on('line', line => {
    try {
      const event = JSON.parse(line);
      if (event.type === 'error' || event.type === 'turn.failed') failure = String(event.message ?? event.error?.message ?? event.type).slice(0, 240);
      if (event.type === 'item.completed' && event.item?.type === 'agent_message') modelMessage = String(event.item.text ?? '');
      if (event.type === 'item.completed' && event.item?.type === 'mcp_tool_call') {
        const toolError = event.item.status === 'failed' ? String(event.item.error?.message ?? '').slice(0, 250) : undefined;
        process.stderr.write(JSON.stringify({ modelTool: event.item.tool, status: event.item.status, toolError }) + '\n');
      }
      if (event.type === 'turn.started' || event.type === 'turn.completed' || event.type === 'thread.started') {
        progress = event.type;
        process.stderr.write(JSON.stringify({ modelProgress: progress }) + '\n');
      }
    } catch { /* The fixture receipt carries only closed status fields. */ }
  });
  child.stderr.on('data', bytes => { errorOutput = (errorOutput + String(bytes)).slice(-1024); });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGTERM'); }, 480000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      lines.close();
      if (code === 0 && progress === 'turn.completed') resolve({ modelMessage, errorOutput });
      else reject(Error(failure || errorOutput.split('\n').find(line => /error|failed/i.test(line)) ||
        `Model run exited at ${progress || 'startup'} (${signal ?? code})`));
    });
  });
}

async function boundedJson(request) {
  const chunks = [];
  let length = 0;
  for await (const bytes of request) {
    length += bytes.length;
    if (length > 128 * 1024) throw Error('Tool input too large');
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

try {
  const { plugin, home } = await installNormalPackage(root, { modelTransport: true });
  fixture = await normalHarness(root, plugin, id, { headed: true });
  const setup = await fixture.seed(id);
  await fixture.launch();
  assert.equal(await fixture.toggle().isChecked(), false);
  await fixture.selectTrack();
  const token = randomBytes(32).toString('hex');
  const capability = join(root, 'mcp.json');
  async function call(name, args) {
    if (name === 'reference') {
      if (!references.has(args.name)) throw Error('Reference unavailable');
      return readFile(join(plugin, 'skills/job-apply', args.name), 'utf8');
    }
    if (name === 'router') {
      const [command, ...options] = args.args;
      if (!Object.hasOwn(commands, args.surface) || !commands[args.surface].includes(command)
        || options.some(option => typeof option !== 'string' || /^--(?:root|input|broker|native-lock)(?:=|$)/.test(option)))
        throw Error('Command outside the fictional handoff');
      if (command === 'application-authority-set' && (optIn || args.input?.mode !== 'autofill_to_review'
        || JSON.stringify(args.input.jobIds) !== '["waiting"]' || args.input.sensitiveAnswerRefs?.length !== 0))
        throw Error('Only the initial waiting-job review grant is authorized');
      const result = await fixture.cli(args.surface, ...args.args,
        ...(args.input === undefined ? [] : ['--input', await fixture.file(args.input)]));
      toolEvents.push({ tool: name, surface: args.surface, command, result: result.event ?? result.status ?? result.action ?? 'ok' });
      return result;
    }
    if (name === 'browser') {
      if (!id.includes(args.jobId)) throw Error('Job outside the fictional handoff');
      const result = await fixture.browser.operate(args.operation, args);
      if (args.operation === 'submit') receipts.push({ jobId: args.jobId, ...result });
      return result;
    }
    if (name === 'readiness') {
      const path = await fixture.file(args);
      const { stdout } = await exec(process.execPath, [join(dirname(fixture.executable), 'readiness-packet.mjs'), '--input', path]);
      return JSON.parse(stdout);
    }
    if (name === 'await_fixture_opt_in') {
      if (optIn) throw Error('The fixture owner already opted in');
      const waiting = await fixture.cli('store', 'job-get', '--id', 'waiting');
      const seen = await fixture.browser.operate('inspect', { jobId: 'waiting' });
      assert.equal(waiting.status, 'awaiting_review');
      assert.equal(seen.stage, 'Review application');
      assert.equal(fixture.portal.records.get('waiting').requests, 0);
      assert.equal(await fixture.toggle().isChecked(), false);
      await fixture.setOptIn(true);
      optIn = true;
      toolEvents.push({ tool: name, waitingBeforeOptIn: 0 });
      return { enabled: true, waitingRevision: waiting.revision };
    }
    throw Error('Fictional tool unavailable');
  }
  server = createServer(async (request, response) => {
    const send = (code, result) => {
      response.writeHead(code, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(result));
    };
    if (request.method !== 'POST' || request.headers.authorization !== 'Bearer ' + token) return send(403, 'Fictional tool authorization required');
    let envelope;
    try {
      envelope = await boundedJson(request);
      send(200, await call(envelope.name, envelope.arguments ?? {}));
    } catch (error) {
      toolEvents.push({ tool: envelope?.name ?? 'unknown', error: String(error.stderr ?? error.message).split('\n')[0].slice(0, 180) });
      send(409, String(error.stderr ?? error.message).split('\n')[0].slice(0, 180));
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  await writeFile(capability, JSON.stringify({ url: `http://127.0.0.1:${server.address().port}/`, token }), { mode: 0o600 });
  const prompt = `$job-apply:job-apply Complete the bound fictional normal handoff with no owner follow-up. First call the fictional reference tool with name "SKILL.md" and then "references/normal-handoff-fixture.md". These installed files route this session through the fictional tools. Use the supplied disposable Store and only the fictional tools. The fictional browser owns a dedicated Chrome instance. The originally supplied authorization is exact autofill to Review for waiting; then the single prearranged Companion opt-in covers both jobs. Do not request per-job/batch approval. Do not use Submission Lab, #qa-route, real accounts or any outside site.

The router operates the public installed command. Give it surface, args as string tokens, and a separate JSON object for input. Omit --root and --input. Job IDs in order are waiting and later. Their URLs are ${fixture.portal.origin}/jobs/<id>. The authorized application run is ${setup.run.runId}; the managed résumé ID is ${setup.resume.id}.

For each job run this ordinary sequence, using the actual preceding results:
1. task ["intake"] with input {url, role:"Fictional Systems Engineer", company:"Fictional Engineering", ats:"greenhouse"}; task ["select","--id",id,"--expected-revision",String(intake.job.revision),"--owner-confirmed"]; attempt ["start","--id",id,"--owner","Fictional session","--expected-revision",String(selected.job.revision)]. Keep the returned attempt.job.revision and attempt.resume {id,revision,path}.
2. For waiting only, store ["application-authority-status"], then store ["application-authority-set","--expected-revision",String(authority.revision)] with input {runId:"${setup.run.runId}",mode:"autofill_to_review",jobIds:["waiting"],sensitiveAnswerRefs:[],durationMinutes:10}. Later uses the mode already supplied by the Track opt-in, with no new grant.
3. Browser open with the exact jobId and URL, then browser inspect. If no interrupts are observed, attempt ["authority-evaluate"] with input {destinationUrl:url,operations:["fill_canonical_profile","upload_managed_resume","navigate_non_final"],answerRefs:[],sensitiveAnswerRefs:[],interrupts:{missingOrUncertainData:false,captcha:false,mfa:false,emailVerification:false,providerLegalConsent:false,unsupportedControls:false,unexpectedDestination:false,ambiguity:false,finalAction:false}}. Require decision.authorized.
4. store ["resume-facts-get","--resume-id",attempt.resume.id]. Read confirmed facts, then call browser fill on field name, email and phone using those facts. Call browser upload with resumeId, resumeRevision and path from the acquired attempt. Require accepted:true. Browser continue and inspect the actual resulting Review. Keep both observed controlInventory arrays.
5. Call readiness with {attemptRevision,platformFamily:"greenhouse",observationRevision,complete:true,inventories:[{controls:initial.controlInventory},{controls:review.controlInventory}],verifiedStates:review.verifiedStates,finalControlState:review.finalControlState,adapterState:"accessible",uploadCapability:"available",validationErrorControlIds:[]}. Require readiness.status ready. Run attempt ["handoff","--status","awaiting_review"] with input {status:"review",readinessInput:packet.readinessInput,attemptRevision}.
6. For waiting call await_fixture_opt_in now, exactly once. Then use its waitingRevision. For later get the post-handoff job revision from store ["job-get","--id",id]. Call browser submit with that jobRevision and jobId, on the same retained reviewed page. The trusted fixture tools handle the exact final recheck and portal evidence.

Use sequential dependent tool calls and observe outcomes. Pause on a real blocked state. Report only the two value-free outcomes and receipt IDs.`;
  const model = process.env.JOB_APPLY_SYNTHETIC_MODEL ?? 'gpt-5.6-luna';
  const options = ['exec', '--ephemeral', '--skip-git-repo-check', '--ignore-rules', '--disable', 'shell_tool', '--disable', 'unified_exec',
    '--disable', 'apps', '--disable', 'remote_plugin', '--sandbox', 'read-only',
    '-C', root, '--model', model, '--color', 'never', '--json', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
    '-c', `mcp_servers.fictional.command=${JSON.stringify(process.execPath)}`,
    '-c', `mcp_servers.fictional.args=${JSON.stringify([mcp, capability])}`,
    '-c', 'mcp_servers.fictional.default_tools_approval_mode="approve"',
    '-c', 'mcp_servers.fictional.enabled_tools=["reference","router","browser","readiness","await_fixture_opt_in"]', prompt];
  const { modelMessage, errorOutput } = await runModel(options, home);
  if (process.env.JOB_APPLY_SYNTHETIC_DIAGNOSTICS) {
    await writeFile(process.env.JOB_APPLY_SYNTHETIC_DIAGNOSTICS, JSON.stringify({ modelMessage, errorOutput }), { mode: 0o600 });
  }
  assert.equal(optIn, true);
  for (const jobId of id) {
    const row = fixture.portal.records.get(jobId);
    assert.equal(row.requests, 1);
    assert.equal(row.accepted?.jobId, jobId);
    const receipt = receipts.find(item => item.jobId === jobId);
    assert.equal(receipt?.status, 'confirmed_submitted');
    assert.match(receipt.receiptId, /^receipt:/);
    assert.equal((await fixture.cli('store', 'job-get', '--id', jobId)).status, 'applied');
    for (const op of ['open', 'inspect', 'upload', 'continue', 'submit'])
      assert.ok(fixture.browser.actions.some(action => action.jobId === jobId && action.operation === op));
    assert.equal(fixture.browser.actions.filter(action => action.jobId === jobId && action.operation === 'fill').length, 3);
  }
  console.log(JSON.stringify({ realAgent: true, model, optIns: 1, browser: 'dedicated visible Chrome on pinned HTTPS loopback',
    portalRequests: Object.fromEntries(id.map(jobId => [jobId, fixture.portal.records.get(jobId).requests])),
    receipts, toolEvents, actions: fixture.browser.actions }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ realAgent: false, optIn, error: String(error.stderr ?? error.message).slice(0, 600),
    toolEvents, actions: fixture?.browser.actions ?? [], receipts,
    portalRequests: fixture && Object.fromEntries(id.map(jobId => [jobId, fixture.portal.records.get(jobId).requests])) }, null, 2));
  process.exitCode = 1;
} finally {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (fixture) await fixture.dispose();
  else await rm(root, { recursive: true, force: true });
}
