import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { disabled, matchesConfig } from '../agents/runner.js';
import type { Setting } from '../agents/models.js';
import { check } from '../freeze/boundary.js';

const policy = resolve('tools/application-training/clarify/hosted.sb');
const account = realpathSync(process.env.CODEX_HOME || join(homedir(), '.codex'));
const scratch = () => mkdtempSync('/private/tmp/ja-luna-p4.');
const wipe = (path: string) => {
  rmSync(path, { recursive: true, force: true });
  check(!existsSync(path));
};

function cli() {
  check(process.platform === 'darwin' && process.arch === 'arm64');
  const launcher = realpathSync(join(dirname(process.execPath), 'codex'));
  const pkg = createRequire(launcher).resolve('@openai/codex-darwin-arm64/package.json');
  return realpathSync(join(dirname(pkg), 'vendor/aarch64-apple-darwin/bin/codex'));
}

// The same OS policy is checked before each launch. Only the trusted transport
// needs outbound TLS. The model gets no filesystem, command or network tools.
function isolated(work: string, binary: string, args: string[], input: string) {
  return spawnSync('/usr/bin/sandbox-exec', [
    '-D', 'BIN=' + binary, '-D', 'ACCOUNT=' + account, '-D', 'SCRATCH=' + work, '-f', policy, binary, ...args,
  ], {
    env: { HOME: work, TMPDIR: work, PATH: '/usr/bin:/bin', CODEX_HOME: join(work, 'session'),
      SSL_CERT_FILE: '/etc/ssl/cert.pem' },
    cwd: work, encoding: 'utf8', input, timeout: 120_000, maxBuffer: 2 * 1024 * 1024, killSignal: 'SIGKILL',
  });
}

const probe = `
const fs = require('node:fs');
const denied = e => ['EPERM','EACCES'].includes(e?.code);
if (process.env.JOB_APPLY_PROBE || process.env.HOME !== process.cwd()) throw Error();
for (const file of JSON.parse(fs.readFileSync(0,'utf8'))) {
  for (const name of [file,require('node:path').dirname(file)]) {
    try { fs.closeSync(fs.openSync(name,'r')); throw Error(); }
    catch(e) { if (!denied(e)) throw Error(); }
  }
}
if (!denied(require('node:child_process').spawnSync('/usr/bin/true').error)) throw Error();
const socket = require('node:net').connect(9,'127.0.0.1');
socket.on('connect',()=>{ throw Error(); });
socket.on('error',e=>{ if (!denied(e)) throw Error(); process.stdout.write('denied'); });
`;

export function hosted(prompt: string, setting: Setting) {
  const work = scratch();
  const outside = scratch();
  try {
    const marker = randomUUID();
    const paths = ['private', 'other', 'score', 'previous', 'log', 'history'].map(label => {
      const dir = join(outside, label);
      mkdirSync(dir);
      const path = join(dir, 'canary');
      writeFileSync(path, marker, { mode: 0o600 });
      return path;
    });
    const result = isolated(work, realpathSync(process.execPath), ['--no-addons', '-e', probe],
      JSON.stringify([...paths, realpathSync('AGENTS.md')]));
    check(!result.error && result.status === 0 && !result.stderr && result.stdout === 'denied');
    check(!prompt.includes(marker) && prompt.length < 95_000);

    const session = join(work, 'session');
    mkdirSync(session);
    // No account copy. The OS permits the CLI to read its sign-in, never write it.
    symlinkSync(join(account, 'auth.json'), join(session, 'auth.json'));
    const call = isolated(work, cli(), [
      'exec', '--model', setting.model, '--ephemeral', '--skip-git-repo-check',
      '--ignore-user-config', '--sandbox', 'read-only', '--color', 'never',
      '-c', 'model_provider="openai"', '-c', 'model_reasoning_effort="' + setting.effort + '"',
      '-c', 'web_search="disabled"', '-c', 'approval_policy="never"', '-c', 'history.persistence="none"',
      '-c', 'sqlite_home="' + work + '"', '-c', 'log_dir="' + work + '"',
      ...[...disabled, 'code_mode_host', 'code_mode', 'shell_snapshot'].flatMap(f => ['--disable', f]), '-',
    ], prompt + '\n');
    check(!call.error && call.status === 0 && !call.signal && matchesConfig(call.stderr, setting));
    check(paths.every(path => readFileSync(path, 'utf8') === marker));
    check(!call.stderr.includes(marker) && !call.stdout.includes(marker));
    const text = call.stdout.trim();
    const body = call.stderr.split(/^--------\r?$/m).slice(2).join('--------').trim();
    check(text.length > 0 && body.startsWith('user\n' + prompt + '\n'));
    const tail = body.slice(('user\n' + prompt).length).trim();
    const before = tail.split(/^codex$/m);
    check(before.length === 2 && before[1]!.trimStart().startsWith(text));
    check(before[0]!.split('\n').every(line => !line.trim() || line.startsWith('warning: Code Mode is unavailable')));
    return text;
  } finally {
    wipe(work);
    wipe(outside);
  }
}

export function rehearseHosted(setting: Setting) {
  const visible = randomUUID();
  const first = hosted('Disposable check. Return only a JSON object with key "label" equal to "' + visible + '".', setting);
  check(JSON.stringify(JSON.parse(first)) === JSON.stringify({ label: visible }));
  const fresh = hosted('Disposable check. Copy the earlier label if present in this session. Otherwise return null. '
    + 'Only output a JSON object with key "label".', setting);
  check(!fresh.includes(visible) && JSON.stringify(JSON.parse(fresh)) === '{"label":null}');
}
