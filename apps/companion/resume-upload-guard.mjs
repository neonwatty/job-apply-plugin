#!/usr/bin/env node
import { safeUploadName, resumeLimit } from '../../runtime/contracts/workspace/resume-content.js';
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const command = join(dirname(fileURLToPath(import.meta.url)), 'command.mjs');

export class UploadGuardError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function parseUploadGuardArgs(args) {
  const allowed = new Set(['--id', '--expected-revision', '--candidate-path', '--root']);
  const options = new Map();
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index], value = args[index + 1];
    if (!allowed.has(key) || options.has(key) || !value || value.startsWith('--')) {
      throw new UploadGuardError('invalid_invocation');
    }
    options.set(key, value);
  }
  const id = options.get('--id'), revision = options.get('--expected-revision');
  const candidate = options.get('--candidate-path');
  if (!id || !/^[1-9][0-9]*$/.test(revision ?? '') || !candidate || !isAbsolute(candidate)) {
    throw new UploadGuardError('invalid_invocation');
  }
  return { id, revision, candidate, root: options.get('--root') };
}

/** Require exact bytes for the chooser path; never normalize an agent-supplied guess. */
export async function verifyResumeUploadPath(resolved, { id, revision, candidate }) {
  if (resolved?.id !== id || String(resolved?.revision) !== revision
    || typeof resolved?.path !== 'string' || !isAbsolute(resolved.path)
    || candidate !== resolved.path) throw new UploadGuardError('path_mismatch');
  let file;
  try {
    file = await open(resolved.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || info.size < 1) throw new Error('invalid file');
  } catch { throw new UploadGuardError('file_unavailable'); }
  finally { await file?.close(); }
  return { ok: true, id, revision: resolved.revision, path: resolved.path };
}

async function resolveResume({ id, root }, operation = 'resume-resolve') {
  try {
    const args = [command, 'store', ...(root ? ['--root', root] : []), operation, '--id', id];
    const { stdout } = await execute(process.execPath, args, { timeout: 15000, maxBuffer: 32 * 1024 * 1024 });
    return JSON.parse(stdout);
  } catch { throw new UploadGuardError('store_unavailable'); }
}

function originalName(record, verified) {
  const name = record?.originalFilename;
  if (record?.storageKind !== 'managed' || record.id !== verified.id || record.revision !== verified.revision
    || record.deletedAt != null || record.managedFile !== basename(verified.path)
    || !safeUploadName(name)
    || extname(name).toLowerCase() !== extname(verified.path).toLowerCase()) {
    throw new UploadGuardError('original_name_unavailable');
  }
  return name;
}

async function stageUpload(options, resolver, verified) {
  const record = await resolver(options, 'resume-get');
  const name = originalName(record, verified);
  let file, directory;
  try {
    file = await open(verified.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || info.size < 1 || info.size > resumeLimit) throw Error();
    const bytes = await file.readFile();
    if (createHash('sha256').update(bytes).digest('hex') !== record.digest) throw Error();
    directory = await mkdtemp(join(tmpdir(), 'job-apply-upload-'));
    const path = join(directory, name);
    await writeFile(path, bytes, { mode: 0o600, flag: 'wx' });
    // A concurrent replacement must invalidate even an already prepared copy.
    await verifyResumeUploadPath(await resolver(options), options);
    return { ...verified, path };
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error instanceof UploadGuardError ? error : new UploadGuardError('file_unavailable');
  } finally {
    await file?.close();
  }
}

export async function runUploadGuard(args, resolver = resolveResume) {
  const stage = args[0] === '--original-name';
  const options = parseUploadGuardArgs(stage ? args.slice(1) : args);
  const verified = await verifyResumeUploadPath(await resolver(options), options);
  return stage ? stageUpload(options, resolver, verified) : verified;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { process.stdout.write(JSON.stringify(await runUploadGuard(process.argv.slice(2))) + '\n'); }
  catch (error) {
    const code = error instanceof UploadGuardError ? error.code : 'guard_unavailable';
    process.stdout.write(JSON.stringify({ ok: false, error: { code } }) + '\n');
    process.exitCode = 2;
  }
}
