import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { archive, hash, restricted } from './boundary.js';

function disposable(run: (base: string) => void) {
  const base = mkdtempSync(join(tmpdir(), 'experiment06-'));
  try { run(base); }
  finally { rmSync(base, { recursive: true }); }
}

test('only the locked version, key and record name can open a private part', () => disposable(base => {
  const root = join(base, 'data');
  const keys = join(base, 'keys');
  const store = archive(root, keys, true);
  const marker = randomUUID();
  const digest = store.write('one', marker);
  assert.throws(() => store.write('one', marker));
  assert.throws(() => archive(root, keys, true));
  assert.throws(() => store.verify('one', 'stale'));
  store.close();
  const reopened = archive(root, keys, false);
  assert.ok(reopened.verify('one', digest) === marker);
  const path = join(root, 'one.sealed');
  const data = readFileSync(path);
  assert.ok(!data.includes(marker));
  writeFileSync(join(root, 'two.sealed'), data, { mode: 0o400 });
  assert.throws(() => reopened.verify('two', digest));
  data[31] = data[31]! ^ 1;
  chmodSync(path, 0o600);
  writeFileSync(path, data);
  chmodSync(path, 0o400);
  assert.throws(() => reopened.verify('one', hash(data)));
  reopened.close();
}));

test('a private worker has its packet only and rejects noise, crashes and extra output',
  { skip: process.platform !== 'darwin' }, () => disposable(base => {
    const store = archive(join(base, 'data'), join(base, 'keys'), true);
    try {
      const marker = randomUUID();
      const pin = store.write('test', marker);
      const probes = store.probes('test');
      assert.ok(restricted(probes, 'export default value => value', marker) === marker);
      for (const source of [
        'console.error("extra")', 'console.log("extra")', 'process.exit(0)', 'throw Error()',
        'process.kill(process.pid, "SIGTERM")',
      ]) {
        assert.throws(() => restricted(probes, 'export default x => {' + source + '; return x}', marker));
        assert.ok(store.verify('test', pin) === marker);
      }
      assert.equal(readdirSync(join(base, 'data')).length, 1);
    } finally { store.close(); }
  }));
