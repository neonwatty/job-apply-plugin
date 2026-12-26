import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['runtime/**', '**/.next/**', '**/node_modules/**', '.worktrees/**']),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended],
    rules: {
      'no-unused-vars': ['error', { caughtErrors: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_$' }],
      'no-debugger': 'warn',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ['workspace/**/*.js', 'site/**/*.js', 'qa/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // These Node drivers also serialize callbacks for execution inside Chromium.
    files: [
      'apps/companion/design-preview/*.mjs', 'qa/unified_task_spine_*.mjs',
      'tests_js/*browser*.mjs', 'tests_js/*_phase*.mjs', 'tests_js/normal_handoff_form_observation.mjs',
      'tests_js/workspace_challenge_recovery.test.mjs',
      'tests_js/{recorder_capture_*,unified_task_spine_oracle,workspace,workspace_activity,workspace_answers,workspace_facts,workspace_normal_handoff}.test.mjs',
      'tests_js/{recorder_test,renderer_test,workspace_next_ux,workspace_track_auto_failure}_support.mjs',
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [ts.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'none' }],
      '@typescript-eslint/no-unused-expressions': ['error', { allowTernary: true }],
    },
  },
  {
    files: ['apps/companion/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/use-memo': 'error',
      'react-hooks/set-state-in-render': 'error',
    },
  },
  {
    // Input validation and compatibility parsers explicitly match control bytes.
    files: [
      'src/cli/task-protocol.ts',
      'src/contracts/workspace/account-realm.ts',
      'src/contracts/workspace/answer-merge.ts',
      'src/contracts/workspace/answers.ts',
      'src/contracts/workspace/automation.ts',
      'src/contracts/workspace/claim-session-pending.ts',
      'src/contracts/workspace/claims.ts',
      'src/contracts/workspace/cover-letters.ts',
      'src/contracts/workspace/fact-groups.ts',
      'src/contracts/workspace/job-tracks.ts',
      'src/contracts/workspace/job-url.ts',
      'src/contracts/workspace/legacy-job-report.ts',
      'src/contracts/workspace/review-restart.ts',
      'src/final-action-policy/model.ts',
      'src/workspace-core/screening-sources.ts',
      'tests_js/final_action_docs.test.mjs',
      'tools/migration/check.mjs',
      'tools/migration/evidence-io.mjs',
      'tools/migration/packages.mjs',
      'tools/migration/prerequisite-receipts.mjs',
    ],
    rules: { 'no-control-regex': 'off' },
  },
  {
    // These cleanup routines intentionally surface close, rollback or teardown errors.
    files: [
      'scripts/smoke/native_activation.mjs',
      'src/cli/attempt-broker.ts',
      'src/package/data-copy.ts',
      'src/store/atomic-write-json.ts',
      'src/store/exclusive-file-lock.ts',
      'src/store/jsonl-history.ts',
      'src/store/native-policy-tree.ts',
      'src/store/private-filesystem.ts',
      'tests_js/graph_environment_support.mjs',
      'tools/migration/local-mac-required-cells.mjs',
    ],
    rules: { 'no-unsafe-finally': 'off' },
  },
  {
    // These boundaries sanitize errors, add diagnostics, or aggregate multiple causes.
    files: [
      'apps/companion/components/Automation.tsx',
      'apps/companion/supervise.mjs',
      'src/store/process-owned-writer.ts',
      'src/store/windows-store.ts',
      'tests_js/workspace_native_browser_support.mjs',
      'tests_js/workspace_native_extractions_browser_support.mjs',
      'tools/local-agent-acceptance.mjs',
      'tools/test-runner/matrix.mjs',
      'tools/validate-agent-workflows.mjs',
    ],
    rules: { 'preserve-caught-error': 'off' },
  },
  {
    // These tests deliberately construct sparse inputs to exercise serialization.
    files: [
      'tests_js/workspace_activity_helpers_ts.test.mjs',
      'tests_js/workspace_answer_helpers_reference.test.mjs',
      'tests_js/workspace_answer_helpers_ts.test.mjs',
      'tests_js/workspace_helpers.test.mjs',
      'tests_js/workspace_helpers_browser_ts.test.mjs',
      'tests_js/workspace_trash_view_ts.test.mjs',
    ],
    rules: { 'no-sparse-arrays': 'off' },
  },
]);
