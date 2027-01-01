import childProcess from 'node:child_process';
import { addAbortListener } from 'node:events';
import { dirname, isAbsolute, resolve } from 'node:path';

const choices = ['first', 'second', 'neither', 'pass', 'blocked'] as const;
type Result = (typeof choices)[number];
type Options = { signal?: AbortSignal; timeoutMs?: number };
const maxInputBytes = 64 * 1024;
const maxOutputBytes = Math.max(...choices.map(word => word.length + 1));

export async function runSession(binary: string, input: string, options: Options = {}): Promise<Result> {
  try {
    const { signal, timeoutMs = 30_000 } = options;
    if (!isAbsolute(binary) || signal?.aborted) return 'blocked';
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) return 'blocked';

    // The trusted host encodes each data-only packet. Never invoke caller-provided serializers.
    if (typeof input !== 'string' || !input.startsWith('{') || Buffer.byteLength(input) > maxInputBytes) {
      return 'blocked';
    }

    const profile = resolve('tools/application-training/isolation/session.sb');
    const child = childProcess.spawn('/usr/bin/sandbox-exec', [
      '-D', 'BIN=' + binary, '-D', 'BINROOT=' + dirname(binary), '-f', profile, binary,
    ], { cwd: '/', env: {}, stdio: 'pipe', shell: false });

    return await new Promise<Result>(finish => {
      let failed = false;
      let output = Buffer.alloc(0);
      let cancellation: ReturnType<typeof addAbortListener> | undefined;
      function fail() {
        if (failed) return;
        failed = true;
        child.kill('SIGKILL');
        child.stdin.destroy();
        child.stdout.destroy();
        child.stderr.destroy();
      }

      const timer = setTimeout(fail, timeoutMs);
      child.on('error', fail);
      child.stdin.on('error', fail);
      child.stdout.on('error', fail);
      child.stderr.on('error', fail);
      child.stderr.on('data', fail);
      child.stdout.on('data', (bytes: Buffer) => {
        if (output.length + bytes.length > maxOutputBytes) return fail();
        output = Buffer.concat([output, bytes]);
      });

      child.once('close', code => {
        clearTimeout(timer);
        cancellation?.[Symbol.dispose]();
        if (failed || code !== 0 || !child.stdin.writableFinished) return finish('blocked');
        finish(choices.find(word => output.equals(Buffer.from(word + '\n'))) ?? 'blocked');
      });

      try {
        if (signal) cancellation = addAbortListener(signal, fail);
        if (signal?.aborted) return fail();
        child.stdin.end(input, 'utf8');
      } catch {
        fail();
      }
    });
  } catch {
    return 'blocked';
  }
}
