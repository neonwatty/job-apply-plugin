import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { directory } from '../validation.js';
import { demo } from './demo.js';
import { roles, settings } from './models.js';
import { checkPublic, run } from './runner.js';

const luna = { model: 'gpt-6-luna', effort: 'medium' } as const;
function banner(model: string, effort: string) {
  return ['OpenAI Codex', '--------', 'model: ' + model, 'provider: openai',
    'approval: never', 'sandbox: read-only', 'reasoning effort: ' + effort, '--------', 'user'].join('\n');
}

test('preview defaults to Luna and makes no calls', async t => {
  const mock = t.mock.method(childProcess, 'spawnSync', () => assert.fail('unexpected CLI call'));
  assert.deepEqual(await run([]), { mode: 'preview', agents: { matcher: luna, clarifier: luna, selector: luna } });
  assert.equal(mock.mock.callCount(), 0);
});

test('per-role settings override shared settings in either order', () => {
  for (const role of roles) {
    const flag = '--' + role + '-model';
    for (const args of [[flag, 'custom-1', '--model', 'shared'], ['--model', 'shared', flag, 'custom-1']]) {
      const { agents } = settings([...args, '--effort', 'high']);
      for (const key of roles) {
        assert.deepEqual(agents[key], { model: key === role ? 'custom-1' : 'shared', effort: 'high' });
      }
    }
  }
});

test('invalid or duplicate settings and external inputs are rejected', () => {
  for (const args of [
    ['--check-public', '--check-menus'],
    ['--model', ''], ['--model', 'a', '--model=b'], ['--model', 'a b'], ['--selector-model=../a'],
    ['--clarifier-model', '-v'], ['--effort', 'bad'], ['--input', 'other'], ['file'], ['--check-public=1'],
  ]) assert.throws(() => settings(args));
});

test('each role receives its chosen model and fixed example in a fresh directory', async t => {
  const workdirs = new Set<string>();
  const question = 'Will you need US employment sponsorship from Demo in the future?';
  const replies = [
    readFileSync(directory + 'decisions.example.json', 'utf8'),
    JSON.stringify({ form_id: 'demo-form', form_revision: 1, profile_id: 'demo-profile',
      profile_revision: 1, control_id: 'sponsorship', question }),
    '{"selection":"second"}',
  ];
  t.mock.method(childProcess, 'spawnSync', (cmd: string, args: string[], opts: { cwd: string; input: string }) => {
    const i = workdirs.size;
    const role = roles[i]!;
    const model = role + '-id';
    assert.equal(cmd, 'codex');
    assert.deepEqual(args.slice(0, 3), ['exec', '--model', model]);
    assert.ok(args.includes('model_reasoning_effort="low"'));
    assert.ok(args.includes('--ignore-user-config') && args.includes('--ephemeral'));
    assert.equal(opts.input, demo(role).prompt);
    assert.ok(existsSync(opts.cwd));
    workdirs.add(opts.cwd);
    return { status: 0, stdout: replies[i], stderr: banner(model, 'low') };
  });
  const report = await run(['--check-public', '--effort', 'low',
    ...roles.flatMap(role => ['--' + role + '-model', role + '-id'])]);
  assert.equal(report.passed, true);
  const clarification = report.checks?.[1];
  assert.ok(clarification && 'question' in clarification);
  assert.equal(clarification.question, question);
  assert.equal(workdirs.size, roles.length);
  for (const cwd of workdirs) assert.equal(existsSync(cwd), false);
});

test('the public menu check uses only the matcher and reports every failed case', async t => {
  const prompts: string[] = [];
  t.mock.method(childProcess, 'spawnSync', (_cmd: string, args: string[], opts: { input: string }) => {
    prompts.push(opts.input);
    assert.equal(args[2], 'chosen');
    return { status: 0, stdout: 'bad', stderr: banner('chosen', 'medium') };
  });
  const report = await run(['--check-menus', '--matcher-model', 'chosen']);
  assert.equal(report.passed, false);
  assert.deepEqual(prompts, [demo('matcher').prompt, demo('matcher', 'complete').prompt,
    demo('matcher', 'visible').prompt, demo('matcher', 'unmapped').prompt]);
  assert.deepEqual(report.checks?.map(row => row.menu), ['sampled', 'complete', 'visible', 'unmapped']);
});

test('no fallback on execution failure, wrong configuration or invalid answer', async t => {
  const header = banner(luna.model, luna.effort);
  const wrong = banner('different', luna.effort);
  const good = { status: 0, stdout: '{"selection":"second"}', stderr: header };
  const failures = [
    { ...good, status: 1 }, { ...good, error: new Error('timeout') }, { ...good, stderr: '' },
    { ...good, stderr: wrong + '\n' + header }, { ...good, stderr: banner(luna.model, 'high') },
    { ...good, stderr: header.replace('openai', 'other') }, { ...good, stdout: 'unvalidated text' },
  ];
  const calls = t.mock.method(childProcess, 'spawnSync', () => failures.shift());
  const count = failures.length;
  for (let i = 0; i < count; i++) {
    const result = await checkPublic('selector', luna);
    assert.deepEqual(result, { status: i < 2 ? 'execution_failed' :
      i === count - 1 ? 'invalid_output' : 'configuration_unverified' });
  }
  assert.equal(calls.mock.callCount(), count);
});
