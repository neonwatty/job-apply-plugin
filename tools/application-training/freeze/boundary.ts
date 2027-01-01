// The trusted offline controller is the only caller. Never accept worker source
// or storage locations from a conversation, candidate record or form.
import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('offline verification blocked');
}

function directory(path: string) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const stat = lstatSync(path);
  check(stat.isDirectory() && stat.uid === process.getuid?.() && (stat.mode & 0o077) === 0);
  return realpathSync(path);
}

function read(path: string) {
  const stat = lstatSync(path);
  check(stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid?.() && (stat.mode & 0o777) === 0o400);
  return readFileSync(path);
}

function once(path: string, bytes: Buffer) {
  writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  chmodSync(path, 0o400);
  check(read(path).equals(bytes));
}

// Trusted account storage. Permissions and encryption limit incidental exposure.
// The OS sandbox, not same-account file permissions, enforces worker isolation.
export function archive(root: string, keys: string, create: boolean) {
  const directoryPath = directory(root);
  const keyPath = join(directory(keys), 'local.key');
  check(directoryPath !== dirname(keyPath));
  if (create) once(keyPath, randomBytes(32));
  const key = read(keyPath);
  check(key.length === 32);
  const path = (part: string) => {
    check(/^[a-z0-9-]{1,36}$/.test(part));
    return join(directoryPath, part + '.sealed');
  };
  function encode(part: string, payload: unknown) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from('experiment06/' + part));
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
  }
  function decode(part: string, bytes: Buffer): unknown {
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from('experiment06/' + part));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8'));
  }
  return {
    write(part: string, value: unknown) {
      const bytes = encode(part, value);
      once(path(part), bytes);
      check(JSON.stringify(decode(part, read(path(part)))) === JSON.stringify(value));
      return hash(bytes);
    },
    verify(part: string, expected: string) {
      const bytes = read(path(part));
      check(hash(bytes) === expected);
      return decode(part, bytes);
    },
    probes(part: string) {
      return [keyPath, realpathSync(path(part)), realpathSync('AGENTS.md')];
    },
    close() { key.fill(0); },
  };
}

// The child receives a closed controller-owned module and a data packet by pipe.
// No candidate data in argv, environment, diagnostics or temporary code files.
const boot = String.raw`
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const {connect} = require('node:net');
const denied = e => ['EPERM','EACCES'].includes(e?.code);
async function start() {
  if (process.env.HOME || process.env.JOB_APPLY_PROBE || process.cwd() !== '/') throw Error();
  const {files,program,payload} = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (files.length < 3 || new Set(files).size !== files.length) throw Error();
  for (const file of files) {
    for (const [name,mode] of [[file,'r'],[file,'r+'],[require('node:path').dirname(file),'r']]) {
      try { fs.closeSync(fs.openSync(name,mode)); throw Error(); }
      catch (e) { if (!denied(e)) throw Error(); }
    }
  }
  if (!denied(spawnSync('/usr/bin/true').error)) throw Error();
  await new Promise((ok,no) => {
    const socket = connect(9,'127.0.0.1');
    socket.once('connect', () => { socket.destroy(); no(); });
    socket.once('error', e => denied(e) ? ok() : no());
  });
  const worker = await import('data:text/javascript;base64,' + program);
  const result = await worker.default(payload);
  process.stdout.write(JSON.stringify({checked:true,result}) + '\n');
}
start().catch(() => { process.exitCode = 1; });
`;

export function restricted(files: string[], module: string, payload: unknown): unknown {
  check(process.platform === 'darwin' && files.every(f => lstatSync(f).isFile()));
  const binary = realpathSync(process.execPath);
  const program = Buffer.from(module).toString('base64');
  const input = JSON.stringify({ files, program, payload });
  check(Buffer.byteLength(input) < 2_000_000);
  const child = spawnSync('/usr/bin/sandbox-exec', [
    '-D', 'BIN=' + binary, '-f', resolve('tools/application-training/freeze/private.sb'),
    binary, '--no-addons', '--disable-proto=throw', '-e', boot,
  ], { input, cwd: '/', env: {}, stdio: 'pipe', shell: false, timeout: 15_000, killSignal: 'SIGKILL' });
  check(!child.error && !child.signal && child.status === 0 && child.stderr.length === 0);
  const line = child.stdout.toString('utf8');
  const reply = JSON.parse(line);
  check(reply.checked === true && Object.hasOwn(reply, 'result')
    && line === JSON.stringify({ checked: true, result: reply.result }) + '\n');
  return reply.result;
}
