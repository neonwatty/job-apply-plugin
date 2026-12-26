import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAccountRealm } from '../runtime/contracts/workspace/account-realm.js';
import { cp, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLegacyMigration } from './legacy_store_migration_support.mjs';

test('TypeScript migrates the captured historical Python Store and preserves rollback bytes', async t => {
  const work = await realpath(await mkdtemp(join(tmpdir(), 'legacy-store-regression-')));
  t.after(() => rm(work, { recursive: true, force: true }));
  const plugin = await realpath(fileURLToPath(new URL('../', import.meta.url)));
  t.diagnostic(JSON.stringify(await verifyLegacyMigration(join(plugin, 'test/fixtures/python-store-v1.1.0/store'), work, plugin)));
});


test('populated employer accounts survive migration, grant edits, stale conflicts and rollback', async t => {
  const work = await realpath(await mkdtemp(join(tmpdir(), 'grant-migration-')));
  t.after(() => rm(work, { recursive: true, force: true }));
  const plugin = await realpath(fileURLToPath(new URL('../', import.meta.url)));
  const source = join(work, 'augmented');
  // Preserve the pinned historical fixture. Account metadata came in a later release.
  await cp(join(plugin, 'test/fixtures/python-store-v1.1.0/store'), source, { recursive: true });
  const accounts = {};
  const stamp = '2026-08-01T12:00:00Z';
  for (const url of ['https://example.wd1.myworkdayjobs.com', 'https://my.greenhouse.io/']) {
    const realm = resolveAccountRealm(url);
    assert.equal(realm.status, 'resolved');
    const { realmRef, descriptor, descriptorVersion, adapterId, flowKind, credentialRequired } = realm;
    accounts[realmRef] = {
      realmRef, descriptor, descriptorVersion, adapterId, flowKind, credentialRequired,
      signupEmailOverride: 'migration@example.invalid', revision: 7, createdAt: stamp, updatedAt: stamp,
      providerId: null, credentialRef: null, credentialVersion: null,
      lifecycleState: credentialRequired ? 'discovered' : 'active',
    };
  }
  await writeFile(join(source, 'employer-accounts.json'), JSON.stringify({
    schemaVersion: 1, accounts, metadata: { createdAt: stamp, updatedAt: stamp },
  }));
  await verifyLegacyMigration(source, work, plugin, async (call, root, before) => {
    const projected = await call(['employer-account-list']);
    assert.equal(projected.length, 2);
    assert.ok(projected.every(item => item.revision === 7 && item.signupEmailOverrideConfigured));
    const inspect = () => call(['profile-inspect']);
    const initial = await inspect();
    const patch = async (revision, applicationPreferences) => {
      const input = join(work, 'permissions.json');
      await writeFile(input, JSON.stringify({ applicationPreferences }), { mode: 0o600 });
      return call(['profile-patch', '--source', 'user', '--expected-revision', String(revision), '--input', input]);
    };
    const check = async () => {
      assert.deepEqual(await call(['employer-account-list']), projected);
      for (const [name, bytes] of Object.entries(before)) {
        if (name !== 'profile.json') assert.deepEqual(await readFile(join(root, name)), bytes, name);
        assert.deepEqual(await readFile(join(root + '.python-rollback', name)), bytes, name);
      }
    };
    const grants = {
      requireManualSignIn: false, approvedGoogleAccounts: ['owner@example.invalid'],
      allowGoogleSignIn: true, shareGoogleProfile: true, createJobAccounts: true, allowGmailCodes: true,
    };
    const saved = await patch(initial.revision, grants);
    assert.deepEqual(saved.profile, { ...initial.profile, applicationPreferences: grants });
    for (const key of Object.keys(grants)) {
      assert.equal(saved.factProvenance['/applicationPreferences/' + key].source, 'user');
    }
    await check();
    await assert.rejects(patch(initial.revision, { allowGoogleSignIn: false }), /profile revision conflict/);
    assert.deepEqual(await inspect(), saved);
    await check();
    await patch(saved.revision, { allowGmailCodes: false });
    assert.deepEqual((await inspect()).profile, {
      ...initial.profile, applicationPreferences: { ...grants, allowGmailCodes: false },
    });
    await check();
  });
});
