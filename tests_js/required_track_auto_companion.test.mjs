import test from 'node:test';
import { withRequiredCompanion } from './workspace_next_browser_support.mjs';
import { trackAutoCompanionBrowser } from './workspace_track_auto_browser_support.mjs';

// Packaged macOS runs can take longer than the source-browser run across all
// replay lifecycles. The smoke runner leaves time beyond this limit for teardown.
const timeout = process.env.JOB_WORKSPACE_TEST_ROOT ? 420_000 : 240_000;
test('fictional Track Auto-submit browser journeys', { timeout }, async t => {
  await withRequiredCompanion(async root => {
    t.diagnostic(JSON.stringify(await trackAutoCompanionBrowser(root)));
  });
});
