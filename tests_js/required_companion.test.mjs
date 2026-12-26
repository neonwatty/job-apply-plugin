import test from 'node:test';
import { withRequiredCompanion } from './workspace_next_browser_support.mjs';
import { companionRegressionsBrowser } from './companion_regressions_browser_support.mjs';
import { overviewHandoffBrowser } from './workspace_native_claims_browser_support.mjs';
import { nativeJobsBrowser } from './workspace_native_browser_support.mjs';
import { nextSecurity } from './workspace_next_security_support.mjs';
import { nextEditor } from './workspace_next_editor_support.mjs';

test('native Companion transport rejects unsafe requests and preserves editor contracts', async () => {
  await nextSecurity({ referenceParity: false });
  await nextEditor();
});

test('production TypeScript Companion shares canonical data, revisions, drafts, workflows and guarded Trash', { timeout: 240_000 }, async t => {
  await withRequiredCompanion(async root => {
    t.diagnostic(JSON.stringify(await overviewHandoffBrowser(root)));
    t.diagnostic(JSON.stringify(await nativeJobsBrowser(root)));
    t.diagnostic(JSON.stringify(await companionRegressionsBrowser(root)));
  });
});

test('a manual challenge preserves the draft and campaign advances to Review after Companion restarts', { timeout: 120_000 }, async t => {
  const { verifyManualQueue } = await import('./workspace_manual_queue_support.mjs');
  await withRequiredCompanion(async root => {
    t.diagnostic(JSON.stringify(await verifyManualQueue(root)));
  });
});
