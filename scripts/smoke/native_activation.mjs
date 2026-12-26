#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const [installedArgument, smokeArgument, claudeRoot] = process.argv.slice(2);
if (!installedArgument || !smokeArgument) throw new Error('usage: native_activation.mjs /installed/plugin /smoke/root');
const installed = await realpath(resolve(installedArgument));
const smokeRoot = await realpath(resolve(smokeArgument));
const work = await mkdtemp(join(smokeRoot, 'installed-native-'));
const store = join(work, 'store');
const legacyProfile = join(work, 'absent-legacy-profile.json');
const emptyPath = await mkdtemp(join(work, 'empty-path-'));
const nativeEnv = { ...process.env, PATH: emptyPath };
const supervisorPath = join(installed, 'apps/companion/supervise.mjs');

async function startSupervisor() {
  const child = spawn(process.execPath, [supervisorPath, '--plugin-root', installed, '--root', store, '--legacy-profile', legacyProfile], {
    cwd: installed, env: nativeEnv, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '', errors = '';
  child.stderr.on('data', bytes => { errors += bytes.toString('utf8'); });
  const line = await new Promise((resolveLine, rejectLine) => {
    const timer = setTimeout(() => rejectLine(new Error(`installed supervisor startup timed out: ${errors}`)), 20_000);
    const finish = (error, value) => { clearTimeout(timer); child.stdout.off('data', onData); child.off('exit', onExit); error ? rejectLine(error) : resolveLine(value); };
    const onExit = code => finish(new Error(`installed supervisor exited before readiness (${code}): ${errors}`));
    const onData = bytes => {
      output += bytes.toString('utf8');
      const newline = output.indexOf('\n');
      if (newline >= 0) finish(null, output.slice(0, newline));
    };
    child.stdout.on('data', onData); child.once('exit', onExit);
  }).catch(async error => {
    await stopSupervisor({ child });
    throw error;
  });
  return { child, line };
}

async function stopSupervisor(running) {
  if (running.child.exitCode !== null || running.child.signalCode !== null) return;
  const exited = new Promise(resolveExit => running.child.once('exit', resolveExit));
  running.child.kill('SIGTERM');
  const timer = setTimeout(() => running.child.kill('SIGKILL'), 10_000);
  try { await exited; } finally { clearTimeout(timer); }
}

async function request(running, method, path, value) {
  const startup = JSON.parse(running.line), origin = startup.origin;
  const token = new URLSearchParams(new URL(startup.url).hash.slice(1)).get('token');
  const body = value === undefined ? undefined : JSON.stringify(value);
  const response = await fetch(origin + path, { method, body, headers: {
    Authorization: `Bearer ${token}`,
    ...(body === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json' }),
  }, signal: AbortSignal.timeout(5000) });
  const type = response.headers.get('content-type') ?? '';
  return { status: response.status, body: type.includes('application/json') ? await response.json() : await response.text() };
}

async function installedCommand(root, surface, ...args) {
  const result = await execute(process.execPath, [join(root, 'apps/companion/command.mjs'), surface, '--root', store, ...args],
    { cwd: root, env: nativeEnv, timeout: 20_000 });
  return JSON.parse(result.stdout);
}
const cli = (...args) => installedCommand(installed, ...args);

async function writeInput(name, value) {
  const path = join(work, name + '.json');
  await writeFile(path, JSON.stringify(value), { mode: 0o600 });
  return path;
}

try {
  if ((await readdir(emptyPath)).length) throw new Error('Native runtime PATH must be empty');
  const input = await writeInput('job', { id: 'native-only-job', url: 'https://example.invalid/native', role: 'Native Engineer', company: 'Synthetic' });
  const job = await cli('store', '--legacy-profile', legacyProfile, 'job-create', '--input', input);
  const resumePath = join(work, 'resume.txt');
  await writeFile(resumePath, 'Synthetic native engineer', { mode: 0o600 });
  const resume = await cli('store', 'resume-import', '--input', await writeInput('resume', { label: 'Synthetic' }), '--path', resumePath);
  const draft = await cli('store', 'resume-facts-draft', '--resume-id', resume.id, '--expected-resume-revision', String(resume.revision),
    '--input', await writeInput('facts', { skills: ['TypeScript'] }));
  const confirmed = await cli('store', 'resume-facts-confirm', '--resume-id', resume.id,
    '--expected-fact-revision', String(draft.revision), '--expected-content-revision', draft.contentRevision);
  await cli('store', 'application-run-start', '--resume-id', resume.id, '--expected-resume-revision', String(resume.revision),
    '--expected-fact-revision', String(confirmed.revision), '--owner-confirmed', '--input', await writeInput('queue', { jobIds: [job.id] }));
  const initialProfile = await cli('store', 'profile-inspect');
  const preferences = { requireManualSignIn:false, approvedGoogleAccounts:['fixture@example.invalid'],
    allowGoogleSignIn:true, shareGoogleProfile:true, createJobAccounts:true, allowGmailCodes:true };
  const saved = await cli('store','profile-patch','--input',await writeInput('permissions',{applicationPreferences:preferences}),
    '--expected-revision',String(initialProfile.revision),'--source','user');
  const signIn = await cli('store','application-sign-in-status','--id',job.id,'--expected-revision',String(job.revision));
  if (!signIn.allowExistingGoogleSignIn || !signIn.allowSignup || !signIn.allowGmailCodes
      || signIn.profileRevision !== saved.revision || JSON.stringify(signIn).includes('@')) {
    throw new Error('installed sign-in policy failed to read owner permissions privately');
  }
  const account = preferences.approvedGoogleAccounts[0];
  const signedIn = { session: 'signed_in', intendedAccount: account, account };
  const verify = async (name, observed, host) => {
    const input = await writeInput(name, {
      stage: 'readiness', profileRevision: saved.revision, host, browser: 'chrome',
      browserProfile: 'matched', site: new URL(job.url).origin, risk: 'none', returnVerified: true,
      postingVerified: true, postingUrl: job.url, draftVerified: true,
      ...observed,
    });
    const result = await installedCommand(host === 'claude' ? claudeRoot : installed,
      'store', 'application-sign-in-check', '--id', job.id,
      '--expected-revision', String(job.revision), '--input', input);
    if (JSON.stringify(result).includes('@')) throw new Error('installed readiness exposed an address');
    return result;
  };
  for (const host of claudeRoot ? ['codex', 'claude'] : ['codex']) {
    const wrong = await verify('silent-selection', { ...signedIn, account: 'other@example.invalid' }, host);
    const unknown = await verify('unknown-profile', { ...signedIn, browserProfile: 'unknown' }, host);
    const corrected = await verify('owner-corrected', signedIn, host);
    if (wrong.action !== 'park' || wrong.reason !== 'identity' || unknown.reason !== 'profile'
        || corrected.action !== 'ready' || corrected.browser !== 'chrome' || corrected.browserProfile !== 'matched') {
      throw new Error('installed browser recovery failed for ' + host);
    }
    for (const browserProfile of ['unknown', 'wrong', undefined, 'invalid']) {
      const blocked = await verify('accountless-profile', { session: 'accountless', browserProfile }, host);
      if (blocked.action !== 'park' || blocked.reason !== 'profile') {
        throw new Error('installed accountless form accepted profile ' + browserProfile + ' for ' + host);
      }
    }
    const ready = await verify('accountless-matched', { session: 'accountless' }, host);
    if (ready.action !== 'ready' || ready.browser !== 'chrome' || ready.browserProfile !== 'matched') {
      throw new Error('installed accountless form failed with a matched profile for ' + host);
    }
    console.log('Verified installed browser recovery for ' + host);
  }
  const selected = await cli('task', 'select', '--id', job.id, '--expected-revision', String(job.revision), '--owner-confirmed');
  const acquired = await cli('attempt', 'start', '--id', job.id, '--owner', 'synthetic', '--expected-revision', String(selected.job.revision));
  if (acquired.event !== 'acquired') throw new Error('installed broker did not acquire the synthetic job');
  const answer = { key: 'work-authorization', fieldClass: 'authorization', state: 'confirmed', sensitivity: 'high',
    question: 'Are you authorized to work in the US?', scope: { country: 'US' }, value: 'Yes' };
  const storedAnswer = await cli('store', 'answer-put', '--input', await writeInput('answer', answer), '--remember-sensitive');
  const permission = (decision, revision) => cli('store', 'answer-guided-use', '--key', answer.key, '--expected-id', storedAnswer.guidedUseId,
    '--decision', decision, '--expected-revision', String(revision), '--owner-confirmed');
  const granted = await permission('allow', 1);
  const evaluate = async operation => cli('attempt', 'authority-evaluate', '--input', await writeInput('field', {
    destinationUrl: job.url, answerRefs: [], sensitiveAnswerRefs: [answer.key], operations: [operation],
    guidedUse: { guidedUseId: granted.guidedUseId, fieldClass: answer.fieldClass, question: answer.question, sensitivity: 'high', scope: answer.scope,
      attemptRevision: acquired.attempt.job.revision, answerRevision: granted.revision, formApproved: true },
    interrupts: { missingOrUncertainData: false, captcha: false, mfa: false, emailVerification: false,
      providerLegalConsent: false, unsupportedControls: false, unexpectedDestination: false, ambiguity: false,
      finalAction: operation === 'submit' },
  }));
  const decision = (await evaluate('fill_confirmed_answer')).decision;
  if (!decision.authorized || decision.mode !== 'guided' || JSON.stringify([granted, decision]).includes('Yes')
      || (await evaluate('submit')).decision.authorized !== false) throw Error('Installed Guided permission failed');
  await permission('revoke', granted.revision);
  if ((await evaluate('fill_confirmed_answer')).decision.authorized !== false) throw Error('Revoked answer authorized');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const running = await startSupervisor();
    try {
      const page = await request(running, 'GET', '/');
      if (page.status !== 200 || !/<html[\s>]/i.test(page.body)) throw new Error('installed Companion did not serve HTML');
      const boot = await request(running, 'GET', '/api/boot');
      if (boot.status !== 200 || boot.body.mode !== 'native-store-clone') throw new Error('installed native Store did not activate');
      const settings = await request(running, 'GET', '/api/profile');
      if (settings.status !== 200 || settings.body.revision !== saved.revision
        || Object.entries(preferences).some(([key,value]) =>
          JSON.stringify(settings.body.profile.applicationPreferences[key]) !== JSON.stringify(value)
          || settings.body.factProvenance['/applicationPreferences/' + key]?.source !== 'user')) {
        throw new Error('installed authentication preferences did not survive Companion restart');
      }
      const jobs = await request(running, 'GET', '/api/jobs');
      const ids = jobs.body.jobs?.map(job => job.id) ?? jobs.body.map?.(job => job.id) ?? [];
      if (jobs.status !== 200 || !ids.includes('native-only-job')) throw new Error('installed native mutation did not survive restart');
      if (attempt === 0) {
        if ((await cli('submission', 'status')).enabled !== false) {
          throw new Error('installed submission preference did not default to off');
        }
        const lab = await request(running, 'GET', '/api/submission-lab');
        if (lab.status !== 200 || lab.body.approvalEnabled !== false || lab.body.jobs?.length !== 3 || lab.body.session !== null) {
          throw new Error('installed Companion did not open an isolated submission lab');
        }
        const started = await request(running, 'POST', '/api/submission-lab/start', {
          jobIds: ['greenhouse-demo'],
        });
        const destination = started.body.runs?.[0]?.url;
        if (started.status !== 200 || !/^http:\/\/127\.0\.0\.1:\d+$/.test(destination)) throw new Error('installed test form was unavailable');
        const renderer = await fetch(destination + '/lab.js', { redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (!renderer.ok || !(await renderer.text()).includes('Load fictional answers and résumé')) {
          throw new Error('installed test form renderer was unavailable');
        }
        if ((await request(running, 'POST', '/api/submission-lab/end', {})).status !== 200) {
          throw new Error('installed Companion did not retire the isolated test form');
        }
      }
      if ((await cli('attempt', 'heartbeat')).event !== 'heartbeat') throw new Error('Companion interrupted the active broker');
    } finally { await stopSupervisor(running); }
  }
  const handoff = await cli('attempt', 'handoff', '--status', 'needs_info', '--input', await writeInput('handoff', { status: 'active' }));
  if (handoff.event !== 'handed_off') throw new Error('installed broker could not hand off after Companion restart');
  const forbidden = [];
  async function inspect(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await inspect(join(directory, entry.name), relative);
      else if (entry.name.endsWith('.py') || entry.name.endsWith('.pyc') || entry.name.endsWith('.pyo')) forbidden.push(relative);
    }
  }
  await inspect(installed);
  if (forbidden.length) throw new Error(`installed artifact contains Python files: ${forbidden.join(', ')}`);
  process.stdout.write('Installed Python-free native CLI, Companion startup, mutation, restart, and artifact scan passed\n');
} finally {
  const pid = Number(await readFile(join(store, '.job-apply-attempt.pid'), 'utf8').catch(() => ''));
  if (Number.isSafeInteger(pid) && pid > 1 && pid !== process.pid) {
    try { process.kill(pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  await rm(work, { recursive: true, force: true });
}
