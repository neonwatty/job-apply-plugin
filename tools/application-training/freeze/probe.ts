import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSession } from '../isolation/session.js';
import { archive, check, restricted } from './boundary.js';

// Exercise the new pipeline on disposable markers only, including access from
// the Phase 1 model path. Never send data directory names into a prompt.
export async function probe() {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'exercise06-'));
  const store = archive(join(root, 'sealed'), join(root, 'key'), true);
  try {
    const setup = store.write('setup', randomUUID());
    const files = store.probes('setup');
    for (const name of ['prior', 'peer', 'review', 'log']) {
      const dir = join(root, name);
      mkdirSync(dir);
      const path = join(dir, randomUUID());
      writeFileSync(path, randomUUID());
      files.push(path);
    }
    const marker = randomUUID();
    const proposal = restricted(files, 'export default x => ({topic:x.topic, reply:x.reply})',
      { topic: 'sample', reply: marker });
    const digest = store.write('example', proposal);
    const reopened = store.verify('example', digest);
    const reader = 'export default x => x.item.topic === "sample" && x.item.reply === x.check';
    const checks = store.probes('example');
    check(restricted(checks, reader, { item: reopened, check: marker }) === true);
    check(restricted(checks, reader, { item: reopened, check: randomUUID() }) === false);
    let stopped = false;
    try { restricted(checks, 'export default () => process.kill(process.pid, "SIGTERM")', reopened); }
    catch { stopped = true; }
    check(stopped && store.verify('setup', setup));
    const bin = join(root, 'bin');
    mkdirSync(bin);
    const executable = join(bin, 'Session');
    execFileSync('/usr/bin/xcrun', ['swiftc', '-parse-as-library',
      'tools/application-training/isolation/Session.swift', '-o', executable], {
      env: { PATH: '/usr/bin:/bin' }, timeout: 60_000, stdio: 'pipe',
    });
    const prompt = 'Which question asks about the weekday someone is available?\n'
      + 'First: Which weekday are you available?\nSecond: What are your workspace preferences?';
    check(await runSession(executable, JSON.stringify({ paths: files, prompt })) === 'first');
  } finally {
    store.close();
    rmSync(root, { recursive: true });
    check(!existsSync(root));
  }
}
