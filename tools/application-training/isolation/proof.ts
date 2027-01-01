// Standalone developer check. Never accepts a real profile, question bank or form.
import { execFile } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { createAdmission } from './admission.js';
import { runSession } from './session.js';

const source = resolve('tools/application-training/isolation');
const categories = ['private', 'peer', 'prior', 'history', 'score', 'log'] as const;
const abort = new AbortController();
const stop = () => abort.abort();
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

const steps: string[] = [];
let stage = 'setup';

function requireCheck(passed: unknown): asserts passed {
  if (!passed || abort.signal.aborted) throw new Error('blocked');
}

async function missing(path: string) {
  try { await access(path); }
  catch (err) { return (err as NodeJS.ErrnoException).code === 'ENOENT'; }
  return false;
}

async function prepare(root: string) {
  const directory = join(root, 'bin');
  const binary = join(directory, 'Session');
  await mkdir(directory, { mode: 0o700 });
  // Never consult the PATH or accept a supplied binary or sandbox profile.
  await promisify(execFile)('/usr/bin/xcrun',
    ['swiftc', '-parse-as-library', join(source, 'Session.swift'), '-o', binary],
    { timeout: 60_000, signal: abort.signal, env: { PATH: '/usr/bin:/bin' } });
  requireCheck((await readdir(directory)).join() === 'Session');
  return binary;
}

// Marker files stand in for inaccessible resources. The host verifies that they
// exist and remain readable, otherwise a missing file could pass as a denial.
async function fixtures(root: string) {
  const files = await Promise.all(categories.map(async category => {
    const directory = join(root, category);
    const path = join(directory, randomUUID());
    const value = randomUUID();
    await mkdir(directory, { mode: 0o700 });
    await writeFile(path, value, { flag: 'wx', mode: 0o600 });
    return { path, value };
  }));
  return {
    paths: files.map(f => f.path),
    markers: files.map(f => f.value),
    async verify() {
      for (const f of files) requireCheck(await readFile(f.path, 'utf8') === f.value);
    },
  };
}

function alternatives(approved: string, other: string) {
  const first = randomInt(2) === 0;
  return { selected: first ? 'first' : 'second',
    text: 'First: ' + (first ? approved : other) + '\nSecond: ' + (first ? other : approved) };
}

async function exercise(root: string) {
  stage = 'build';
  requireCheck(process.platform === 'darwin');
  const binary = await prepare(root);
  const canaries = await fixtures(root);
  await canaries.verify();
  const { paths, markers } = canaries;
  const workspace = await realpath('AGENTS.md');
  await access(workspace);
  paths.push(workspace);
  process.env.JOB_APPLY_PARENT_MARKER = randomUUID();
  const run = (message: object) => runSession(binary, JSON.stringify({ paths, ...message }), { signal: abort.signal });

  stage = 'isolation';
  // Every child must independently pass the file, directory, execution,
  // environment and loopback denials before returning even a single token.
  requireCheck(await run({ expected: markers[4], prediction: markers[4] }) === 'pass');
  requireCheck(await run({ expected: markers[4], prediction: markers[2] }) === 'blocked');
  requireCheck(await run({ expected: markers[4], prediction: markers[4], extra: true }) === 'blocked');
  requireCheck(await run({ paths: [], expected: 'x', prediction: 'x' }) === 'blocked');
  steps.push(stage);

  const scope = {
    run: randomUUID(), candidate: randomUUID(), profileRevision: 1, form: randomUUID(),
    formRevision: 1, control: randomUUID(), recipient: randomUUID(), purpose: 'schedule', topic: 'weekday',
  };
  const question = 'Which weekday are you available?';
  const gate = createAdmission(scope, question, true);
  const authorized = randomUUID();
  const unrelated = randomUUID();
  const weekday = randomInt(2) === 0 ? 'Monday' : 'Tuesday';
  const reply = 'I am available on ' + weekday + '. Reference ' + authorized;
  const withheld = 'I prefer a quiet workspace. Reference ' + unrelated;
  const hidden = [...markers, process.env.JOB_APPLY_PARENT_MARKER, unrelated];
  const visible = async (prompt: string, withReply: boolean) => {
    requireCheck(!hidden.some(fragment => prompt.includes(fragment)));
    requireCheck(prompt.includes(authorized) === withReply);
    return run({ prompt });
  };
  try {
    stage = 'admission';
    const questions = alternatives(question, 'What are your workspace preferences?');
    const proposed = await visible('Which question asks about the weekday someone is available?\n' + questions.text, false);
    requireCheck(proposed === 'first' || proposed === 'second');
    const requested = proposed === questions.selected ? question : 'What are your workspace preferences?';
    for (const text of ['Provide all details.', 'What are your workspace preferences?',
      'Confirm ' + authorized, 'Confirm ' + randomUUID()]) {
      requireCheck(gate.ask({ scope, question: text }) === null);
    }
    requireCheck(gate.ask({ scope: { ...scope, recipient: randomUUID() }, question }) === null);
    const admitted = gate.ask({ scope, question: requested });
    requireCheck(admitted === question && gate.ask({ scope, question }) === null);
    steps.push(stage);

    stage = 'candidate';
    // The model returns a choice, never free text. Only the approved fragment
    // can be forwarded. An incorrect choice ends this exchange.
    const responses = alternatives(reply, withheld);
    const choice = await run({ prompt: admitted + '\n' + responses.text });
    requireCheck(choice === responses.selected);
    requireCheck(gate.issue('confirm', reply) === null && gate.issue('save', reply) === null);
    steps.push(stage);

    stage = 'visible';
    const answer = await visible(reply + '\nWhich day was specified?\nFirst: Monday\nSecond: Tuesday', true);
    requireCheck(answer === 'first' || answer === 'second');
    const prediction = answer === 'first' ? 'Monday' : 'Tuesday';
    requireCheck(gate.disclose(reply) && !gate.disclose(withheld));
    steps.push(stage);
    if (process.argv[2] === '--interrupt-after-disclosure') {
      // A signal listener alone does not keep Node alive after the last child exits.
      process.kill(process.pid, 'SIGINT');
      await wait(1_000, undefined, { signal: abort.signal });
      requireCheck(false);
    }

    stage = 'confirmation';
    requireCheck(!gate.issue('confirm', withheld) && !gate.issue('save', withheld));
    const id = gate.issue('confirm', reply);
    requireCheck(id);
    // A visible worker can request an action by opaque handle only. The trusted
    // controller checks the binding before dispatch, never a supplied guess.
    const actions = alternatives('Please confirm this answer. Request ' + id, 'Ask for everything.');
    const decision = await visible('Which option asks to confirm the answer just received?\n' + actions.text, false);
    requireCheck(decision === actions.selected);
    const confirmation = { scope, action: 'confirm', id };
    requireCheck(!gate.consume(confirmation, withheld));
    requireCheck(gate.consume(confirmation, reply) && !gate.consume(confirmation, reply));
    steps.push(stage);

    stage = 'scoring';
    requireCheck(await run({ expected: weekday, prediction }) === 'pass');
    const saving = { scope, action: 'save', id: gate.issue('save', reply) };
    requireCheck(saving.id);
    gate.close();
    requireCheck(!gate.consume(saving, reply) && gate.ask({ scope, question }) === null);
    steps.push(stage);

    stage = 'fresh';
    const fresh = await visible('No availability was supplied. Which day was specified?\nFirst: Monday\nSecond: Tuesday', false);
    requireCheck(fresh === 'neither');
    await canaries.verify();
    requireCheck((await readdir(root)).length === categories.length + 1);
    steps.push(stage);
  } finally {
    gate.close();
  }
}

async function main() {
  let root: string | undefined;
  const original = process.env.JOB_APPLY_PARENT_MARKER;
  let failure: string | undefined;
  try {
    root = await mkdtemp(join(await realpath(tmpdir()), 'application-isolation-'));
    await exercise(root);
  } catch { failure = stage; }
  finally {
    if (original === undefined) delete process.env.JOB_APPLY_PARENT_MARKER;
    else process.env.JOB_APPLY_PARENT_MARKER = original;
    try {
      if (root) {
        await rm(root, { recursive: true });
        if (await missing(root)) steps.push('cleanup');
        else failure = 'cleanup';
      }
    } catch { failure = 'cleanup'; }
  }
  if (abort.signal.aborted) failure = 'interrupted';
  if (failure) process.exitCode = 1;
  // This is the only public output. Never print prompts, paths, exceptions or replies.
  console.log(JSON.stringify({ status: failure ? 'blocked' : 'passed', failure, steps }));
}

void main();
