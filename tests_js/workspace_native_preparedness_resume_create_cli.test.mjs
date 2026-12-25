import assert from 'node:assert/strict';
import test from 'node:test';
import { parse, serialize } from '../runtime/contracts/workspace/values.js';
import { PreparednessService } from '../runtime/workspace-core/profile-preparedness.js';
import { runNativeStoreStateCommand } from '../runtime/cli/native-store-state.js';

const value = input => parse(JSON.stringify(input));
const plain = input => JSON.parse(serialize(input));

test('preparedness returns ordered value-free setup, coverage, and review health', async () => {
  const repository = { preparednessSnapshot: async () => ({
    profile: value({ firstName: 'Private', lastName: ' ', email: 'private@example.invalid', skills: ['Private skill'] }),
    provenance: value({ '/firstName': { source: 'user', updatedAt: 'x' } }),
    resumes: [{ id: 'resume-private', default: true, deletedAt: null, storageKind: 'managed', digest: 'secret-digest' }],
    observeResume: async () => ({ exists: true, digest: 'secret-digest' }),
    requests: [{ status: 'failed', resumeId: 'resume-private', requestId: 'request-1', failureReason: 'interrupted' }],
    proposals: [{ status: 'pending', resumeId: 'resume-private', id: 'proposal-1', pendingPaths: ['/firstName'] }],
  }) };
  const result = plain(await new PreparednessService(repository).get());
  assert.deepEqual(result.essentialSetup.map(item => [item.id, item.state]), [
    ['first_name', 'present'], ['last_name', 'blocked'], ['email', 'present'], ['default_resume', 'present'],
  ]);
  assert.equal(result.commonCoverage.find(item => item.id === 'skills').state, 'present');
  assert.deepEqual(result.reviewHealth.map(item => item.reasonCode), [
    'extraction_failed', 'human_protected_facts_retained', 'unresolved_conflicts',
  ]);
  assert.doesNotMatch(JSON.stringify(result), /private@example|secret-digest|Private skill/);
});

test('preparedness protects both ancestors and descendants of human provenance', async () => {
  const repository = { preparednessSnapshot: async () => ({
    profile: value({}), provenance: value({ '/workHistory/0/company': { source: 'user', updatedAt: 'x' } }),
    resumes: [], observeResume: async () => ({ exists: false, digest: null }), requests: [],
    proposals: [{ status: 'pending', resumeId: 'resume', id: 'proposal', pendingPaths: ['/workHistory'] }],
  }) };
  const result = plain(await new PreparednessService(repository).get());
  assert.ok(result.reviewHealth.some(item => item.reasonCode === 'human_protected_facts_retained'));
});

test('resume-create preserves the source filename and removes the embedded path before import', async () => {
  let imported;
  const repository = {
    historyTransaction: async () => { throw new Error('unused'); },
    sessionTransaction: async () => { throw new Error('unused'); },
    preparednessSnapshot: async () => { throw new Error('unused'); },
    resumeImport: async (metadata, filename, content, preserveFilename) => {
      imported = { metadata: plain(metadata), filename, content: content.toString(), preserveFilename };
      return value({ id: 'resume-1' });
    },
  };
  const context = {
    repository,
    readInput: async () => value({ id: 'resume-1', label: 'Resume', path: '/private/My Resume.pdf' }),
    readResumePath: async path => { assert.equal(path, '/private/My Resume.pdf'); return Buffer.from('pdf'); },
  };
  assert.deepEqual(plain(await runNativeStoreStateCommand('resume-create', ['--input', '-'], context)), { id: 'resume-1' });
  assert.deepEqual(imported, {
    metadata: { id: 'resume-1', label: 'Resume' }, filename: 'My Resume.pdf', content: 'pdf', preserveFilename: true,
  });
});

test('original-name upload staging keeps the exact verified managed content and rejects stale or unsafe copies', async t => {
  const { mkdtemp, readFile, writeFile, rm, stat, symlink } = await import('node:fs/promises');
  const { basename, dirname, join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { createHash } = await import('node:crypto');
  const { runUploadGuard } = await import('../apps/companion/resume-upload-guard.mjs');
  const root = await mkdtemp(join(tmpdir(), 'guard-test-'));
  t.after(() => rm(root, { recursive:true, force:true }));
  const path = join(root, 'resume-id.pdf'), bytes = Buffer.from('%PDF-1.4\nfixture');
  await writeFile(path, bytes, { mode:0o600 });
  const resolved = { id:'resume-id', revision:2, path };
  const record = { ...resolved, storageKind:'managed', managedFile:basename(path), originalFilename:'My Résumé.PDF',
    digest:createHash('sha256').update(bytes).digest('hex') };
  const args = ['--id', resolved.id, '--expected-revision', '2', '--candidate-path', path];
  const stage = (change = {}, latest = resolved) => {
    let reads = 0;
    return runUploadGuard(['--original-name', ...args], async (_, command) =>
      command === 'resume-get' ? { ...record, ...change } : (++reads === 1 ? resolved : latest));
  };
  assert.equal((await runUploadGuard(args, async () => resolved)).path, path);
  const first = await stage(), second = await stage();
  for (const copy of [first, second]) {
    assert.notEqual(dirname(copy.path), root);
    t.after(() => rm(dirname(copy.path), { recursive:true, force:true }));
    assert.equal(basename(copy.path), record.originalFilename);
    assert.deepEqual(await readFile(copy.path), bytes);
    if (process.platform !== 'win32') {
      assert.equal((await stat(copy.path)).mode & 0o077, 0);
      assert.equal((await stat(dirname(copy.path))).mode & 0o077, 0);
    }
  }
  assert.notEqual(first.path, second.path);
  for (const originalFilename of ['.browser-upload.abCD123_.pdf', '../escape.pdf', 'a\\b.pdf', 'a.exe', 'a:b.pdf', 'nul.pdf', 'a\n.pdf', '']) {
    await assert.rejects(stage({ originalFilename }), /original_name_unavailable/);
  }
  await assert.rejects(stage({ revision:3 }), /original_name_unavailable/);
  await assert.rejects(stage({ digest:'0'.repeat(64) }), /file_unavailable/);
  await assert.rejects(stage({}, { ...resolved, revision:3 }), /path_mismatch/);
  await assert.rejects(runUploadGuard(['--original-name', ...args.slice(0, -1), first.path], async () => resolved), /path_mismatch/);
  if (process.platform !== 'win32') {
    await rm(path);
    await symlink(first.path, path);
    await assert.rejects(stage(), /file_unavailable/);
  }
});

test('Companion filename preservation rejects unusable basenames before storing a resume', async () => {
  const { safeUploadName } = await import('../runtime/contracts/workspace/resume-content.js');
  assert.equal(safeUploadName('CV?.pdf'), false);
  assert.equal(safeUploadName('.browser-upload.abc12345.txt'), false);
  assert.equal(safeUploadName('CV (December).pdf'), true);
});
