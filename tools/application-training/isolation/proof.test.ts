import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Opt in explicitly. A missing compiler, unavailable model or bad policy must
// fail a requested test. The portable control tests run without this machine.
const skip = process.env.JOB_APPLY_ISOLATION_TEST !== '1';
const proof = fileURLToPath(new URL('./proof.js', import.meta.url));
const delivered = ['isolation', 'admission', 'candidate', 'visible'];

async function verify(interrupt: boolean) {
  const scratch = await mkdtemp(join(tmpdir(), 'check-isolation-'));
  try {
    const args = interrupt ? [proof, '--interrupt-after-disclosure'] : [proof];
    const worker = spawn(process.execPath, args, {
      env: { TMPDIR: scratch }, stdio: 'pipe', shell: false, timeout: 240_000,
    });
    const receipt = interrupt
      ? { status: 'blocked', failure: 'interrupted', steps: [...delivered, 'cleanup'] }
      : { status: 'passed', steps: [...delivered, 'confirmation', 'scoring', 'fresh', 'cleanup'] };
    const expected = Buffer.from(JSON.stringify(receipt) + '\n');
    let offset = 0;
    let unexpected = false;
    worker.stdin.end();
    worker.stderr.on('data', () => { unexpected = true; });
    worker.stdout.on('data', (data: Buffer) => {
      if (!expected.subarray(offset, offset + data.length).equals(data)) unexpected = true;
      offset += data.length;
    });
    const code = await new Promise<number | null>((done, reject) => {
      worker.once('error', reject);
      worker.once('close', done);
    });
    // Compare exact bytes without echoing any unexpected content in a test failure.
    assert.equal((await readdir(scratch)).length, 0, 'leftover scratch artifacts');
    assert.equal(code, interrupt ? 1 : 0);
    assert.ok(!unexpected && offset === expected.length, 'unexpected public output');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

test('a full exchange emits only its fixed receipt and removes all fixtures', { skip }, () => verify(false));
test('an interrupt after delivery emits no result or values and still cleans up', { skip }, () => verify(true));
