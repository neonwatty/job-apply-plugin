import test from 'node:test';
import { withRequiredCompanion } from './workspace_next_browser_support.mjs';
import { trackAutoCompanionBrowser } from './workspace_track_auto_browser_support.mjs';

test('fictional Track Auto-submit browser journeys', { timeout: 240_000 }, async t => {
  await withRequiredCompanion(async root => {
    t.diagnostic(JSON.stringify(await trackAutoCompanionBrowser(root)));
  });
});
