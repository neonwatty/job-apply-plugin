import test from 'node:test';
import { withRequiredCompanion } from './workspace_next_browser_support.mjs';
import { trackAutoCompanionBrowser } from './workspace_track_auto_browser_support.mjs';

// Both builds run the same 14 sequential journeys, including full restarts.
// Keep one minute for teardown under the smoke runner's eight-minute deadline.
test('fictional Track Auto-submit browser journeys', { timeout: 420_000 }, async t => {
  await withRequiredCompanion(async root => {
    t.diagnostic(JSON.stringify(await trackAutoCompanionBrowser(root)));
  });
});
