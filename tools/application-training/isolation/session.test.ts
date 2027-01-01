import assert from 'node:assert/strict';
import childProcess, { type ChildProcessWithoutNullStreams } from 'node:child_process';
import { resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { runSession } from './session.js';

const binary = '/toy directory/bridge';
const spawn = childProcess.spawn;

function toy(t: TestContext, script: string) {
  const launches: unknown[][] = [];
  const workers: ChildProcessWithoutNullStreams[] = [];
  const closed: ChildProcessWithoutNullStreams[] = [];
  t.mock.method(childProcess, 'spawn', (...args: unknown[]) => {
    launches.push(args);
    const child = spawn(process.execPath, ['-e', script], { cwd: '/', env: {}, stdio: 'pipe' });
    workers.push(child);
    child.on('close', () => closed.push(child));
    return child;
  });
  return { launches, workers, closed };
}

test('each packet runs in a fresh sandbox and reaches the worker only as UTF-8 through EOF', async t => {
  const { launches, workers, closed } = toy(t, `
    let json = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => json += chunk);
    process.stdin.on('end', () => {
      const value = JSON.parse(json);
      if (json !== JSON.stringify({ choice: value.choice, marker: '🧭' })) process.exit(1);
      process.stdout.write(value.choice + '\\n');
    });
  `);
  for (const choice of ['first', 'second', 'neither', 'pass', 'blocked']) {
    assert.equal(await runSession(binary, JSON.stringify({ choice, marker: '🧭' })), choice);
  }
  assert.equal(launches.length, 5);
  for (const launch of launches) {
    assert.deepEqual(launch, ['/usr/bin/sandbox-exec', [
      '-D', 'BIN=' + binary, '-D', 'BINROOT=/toy directory', '-f',
      resolve('tools/application-training/isolation/session.sb'), binary,
    ], { cwd: '/', env: {}, stdio: 'pipe', shell: false }]);
  }
  assert.equal(new Set(workers).size, 5);
  assert.deepEqual(closed, workers);
});

test('rejects non-object or oversized text, custom serializers and pre-abort before spawning', async t => {
  const { launches } = toy(t, '');
  let invoked = false;
  const object = { toJSON: () => { invoked = true; return {}; } };
  for (const packet of [null, undefined, [], 'first', '[]', object, '{"marker":"' + '🧭'.repeat(16_384) + '"}']) {
    assert.equal(await runSession(binary, packet as string), 'blocked');
  }
  assert.equal(invoked, false);
  assert.equal(await runSession(binary, '{}', { signal: AbortSignal.abort() }), 'blocked');
  assert.equal(await runSession(binary, '{}', { timeoutMs: Infinity }), 'blocked');
  assert.equal(launches.length, 0);
});

test('only one exact token with LF, clean stderr and a successful exit can pass', async t => {
  const { closed } = toy(t, `
    let json = '';
    process.stdin.on('data', chunk => json += chunk);
    process.stdin.on('end', () => {
      const { out, err, code } = JSON.parse(json);
      if (err) process.stderr.write(err);
      process.stdout.write(out);
      process.exitCode = code ?? 0;
    });
  `);
  const cases = [
    { out: '' }, { out: 'first' }, { out: 'first\r\n' }, { out: 'FIRST\n' },
    { out: 'pass\n\n' }, { out: ' pass\n' }, { out: 'first\nsecond\n' },
    { out: 'first\n', err: '\0' }, { out: 'pass\n', code: 2 },
  ];
  for (const packet of cases) assert.equal(await runSession(binary, JSON.stringify(packet)), 'blocked');
  assert.equal(closed.length, cases.length);
});

test('synchronous and asynchronous launch errors return only blocked', async t => {
  const mock = t.mock.method(childProcess, 'spawn', () => { throw new Error('toy detail'); });
  assert.equal(await runSession(binary, '{}'), 'blocked');
  mock.mock.restore();
  t.mock.method(childProcess, 'spawn', () => spawn('/dev/null/missing-worker'));
  assert.equal(await runSession(binary, '{}'), 'blocked');
});

test('timeout, abort, excess output and stream failures stop the child and wait for close', async t => {
  const { workers, closed } = toy(t, 'setInterval(() => {}, 10_000)');
  for (const action of ['timeout', 'abort', 'extra', 'noise', 'stdin', 'stdout', 'stderr'] as const) {
    const controller = new AbortController();
    controller.signal.addEventListener('abort', event => event.stopImmediatePropagation());
    const result = runSession(binary, '{}', {
      signal: controller.signal, timeoutMs: action === 'timeout' ? 25 : 5_000,
    });
    const child = workers.at(-1)!;
    if (action === 'abort') controller.abort();
    else if (action === 'extra') {
      child.stdout.emit('data', Buffer.from('neither\n'));
      assert.equal(child.killed, false);
      child.stdout.emit('data', Buffer.from('x'));
    } else if (action === 'noise') child.stderr.emit('data', Buffer.from([0]));
    else if (action !== 'timeout') child[action].emit('error', new Error('toy detail'));
    if (action !== 'timeout') assert.equal(child.killed, true);
    assert.equal(await result, 'blocked');
    assert.equal(closed.at(-1), child);
    assert.equal(child.signalCode, 'SIGKILL');
  }
});
