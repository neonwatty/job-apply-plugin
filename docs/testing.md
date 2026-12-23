# Testing the TypeScript release

For install, upgrade, and recovery guidance, see the
[TypeScript transition guide](typescript-transition.md).

The production plugin and required validation use Node.js 22 or newer. Required
checks do not discover, install, or execute CPython. Supported packaged targets
are macOS arm64 and Linux x64; Windows reference tests do not establish native
Windows support. The shipped C/Swift adapters retain their platform checks.

Run `npm ci` at the repository root. Install Chromium with
`npx playwright install chromium` for unit, browser, Greenhouse, Lever and
installed-package checks. The unit suite launches Chromium for workspace
helpers. Linux CI launches the downloaded headless browser and checks that
it paints text. Missing libraries or a blank text probe trigger one Playwright
system dependency install and a mandatory second probe. Other errors fail
immediately. Selected release commits predating the probe use the full
dependency installer. Fast, native CLI, macOS adapter and macOS source
checks run without a browser.

## Required tiers

```text
npm run test:fast
npm run test:affected -- --base origin/main
npm run test:full
npm run test:platform
npm run test:release
```

- Fast runs TypeScript/Companion checking, reproducible-build tests, source-size
  policy, workflow auditing, matrix integrity, and runner tests.
- Affected selects required suites for committed and local changes. Ownership is
  deliberately conservative during this cutover: unknown/global changes select
  the full deterministic tier. It never selects Python reference suites.
- Full runs the recurring native unit, Store/CLI, browser, and applicable native
  platform checks. The reference-test inventory explicitly classifies remaining
  historical tests; new test files cannot silently escape classification.
- Platform runs applicable native adapter and activation checks. Other platforms
  are recorded as skipped, not certified as supported.
- Release runs production dependency auditing (blocking high/critical advisories),
  link checks, and the Node package harness, including source-only
  Companion build from a real source-marketplace cache, isolated Codex/Claude
  source and assembled-fixture installation, cache replacement, native
  CLI/browser journeys, critical-byte parity, and restart durability.

PR and release package jobs install exact Codex and Claude Code versions and
verify both commands on PATH. Update the pins together in
`.github/workflows/validate.yml` and `.github/workflows/release.yml`.
Keep installation independent of the selected release checkout so older
commits can still be validated. Check the version output and
installed-package tests on both Linux and macOS before merging.

Both package jobs have a 50-minute limit. Setup can take up to 20 minutes,
plus one minute to validate an explicit release SHA. The release step has
25 minutes, including the package harness's 23-minute limit. Even after
the longest setup, four minutes remain for the optional historical verifier
checkout, receipt verification, upload and cleanup. Check the first failed
step in Actions if the receipt reports an incomplete setup or execution.

Nightly Validation runs the full tier on Linux and macOS. Each platform runs
the fast suites serially in one job and each remaining applicable suite on a
separate runner. This keeps the native browser build and ATS simulators from
competing for resources. Use the workflow's manual dispatch to reproduce a run
and download the receipt for a specific platform and suite.

### CI receipts

Each validation, nightly and release test job verifies its receipt before
upload. Compare `headSha` with the checkout GitHub tested. For pull requests
this is usually the synthetic merge commit. Release Validation can check out
an explicit candidate instead. When a historical release predates the verifier,
the workflow fills a null SHA from the verified checkout.

The verifier writes a separate copy under `RUNNER_TEMP/verified-receipts`.
Only this copy is eligible for JSON upload. The verifier keeps approved
fields and failure categories, checks selection metadata against Git and
the matrix, and preserves valid partial browser timings on failure. Raw
receipts stay in the checkout. If verification cannot start, no raw JSON
is uploaded.

Missing evidence fails the job. The Linux policy job also requires a nonempty
migration log. If setup or execution stops before writing a receipt, the
verifier records a failure category and the checkout SHA when it can still run.
If the runner itself stops, inspect the Actions steps for the last completed
operation. Failed tests keep their suite timings.

### Reading browser failures

Validation and Nightly separate Companion and handoff on Linux and macOS.
`node-native-companion` shares one isolated build between the two Companion test
files. `node-native-handoff` runs ordinary handoff, installed Track routing,
recorder and screening tests. Handoff still assembles its own package.

Validation and nightly native matrix jobs have a 38-minute limit. Checkout,
Node setup and npm ci have seven minutes combined. Chromium jobs allow two
minutes for download and nine minutes for the Linux probe and optional
installation. Each job runs one test step with a 17-minute limit, including
any build. The test process still has a 15-minute limit. Even with the
longest setup, three minutes remain for receipt verification, upload and
runner cleanup.

Open the job summary for suite and browser test timings in milliseconds.
Download the native, nightly or package JSON receipt to inspect
`timings[].browserTests`. Each completed test has a file identifier, source
line, status and duration. Use the identifier with the `.test.mjs` suffix
under `tests_js/` at the tested commit. A failed test can distinguish a
timeout, assertion, Job Tracks state request with no response, or other test
error. A killed process may leave only earlier completed tests. Check the
suite result for setup failures, output limits and process timeouts.

Required browser suites must report a passing result for every expected case,
including nested tests. Skips, TODOs, duplicate locations and missing results
fail validation. Keep declarations on distinct lines and update the per-file
counts in `tools/ci/browser-evidence.mjs` when adding or removing cases.
Explicit release candidates that predate browser timings retain their original
suite-level checks.

Other required Node test suites must report at least one passing case,
zero failures, no TODOs and no unexpected skips. The runner checks platform
exclusions by file and test name in `tools/ci/node-evidence.mjs`. For example,
the macOS arm64 lease tests may skip on Linux and the Linux filename test
may skip on macOS. Receipts store counts and approved exclusion codes under
`timings[].nodeTests`. Cached deep checks and CI both require this evidence.

The reporter omits test titles, exception text, request details and page
contents. Only the JSON receipt is uploaded for these jobs. No screenshots,
traces or browser profiles are collected. For a local run with the same
reporting, run the jobs separately.

```sh
node tools/ci/run-native-browser.mjs /tmp/native.json
node tools/ci/run-suite.mjs node-native-handoff /tmp/handoff.json
```

The production Companion regressions exercise Jobs-to-Answers navigation, resume
metadata refresh races, explicit fact conflict/discard handling, invalid numeric
drafts, and exact numeric preservation through native Store writes. They use
fictional disposable Stores and headless Chromium. `npm run audit:dependencies`
can also run the release dependency check directly; it needs npm registry access.

The developer recorder uses Node and a small native filesystem helper on macOS
and Linux. Running recorder checks needs a C compiler and Node development
headers, which are also used by the native Store checks. The recorder browser
tests use isolated Chromium and synthetic pages.

Run `npm run test:qa-screening` for the native LinkedIn replay. It exercises
validation, resume upload, manual review, and cleanup with a synthetic form.

Track Auto-submit tests use two fictional Greenhouse fixtures, the Submission
Lab and the ordinary handoff bound to a disposable Store. The affected native
browser suite checks their shared verification hold, Companion restart, and
independent loopback portal request counts after a lost confirmation response.
For Lab attachment, scope, review, and receipt checks without building
Companion, run `node --test tests_js/track_auto_fixture.test.mjs`.

Run `node --test tests_js/workspace_greenhouse_simulator.test.mjs` for the
multistep ordinary Greenhouse simulator. The installed router exercises manual
approval and selected-Track Auto-submit with conditional answers, accepted
résumés, approval invalidation, revocation, and restart after lost confirmation.
The loopback server counts final requests and accepted applications separately.
For a retained existing-Chrome run, append `--multistep` to
`node tools/local-normal-handoff-existing-chrome.mjs <private-binding-path>`.
Use one new task tab for the fictional loopback application. Manual agent
submission is exercised through the pinned HTTPS browser suite.

Run `node --test tests_js/workspace_lever_simulator.test.mjs` for the ordinary
Lever workflow. The native suite builds Companion once before the two timed
journeys. Each journey copies the standalone build into a fresh plugin and
creates its own Store, browser and portal. Release checks use the installed
plugin supplied by the package harness. The tests reuse the fictional Lever
profile, résumé PDF, and controls
from the bundled replay, including the location selector and source radio group.
It checks both approval paths, portal counts, and the shared automatic hold
across Store reopen and exact confirmation. For a fictional retained Chrome
session, use `--lever` with the same local launcher and one new task tab.

Pass `--receipt /absolute/path/result.json` for a value-free suite receipt and
`--concurrency N` to bound parallelism. Receipts report failed checks as failed.

Required runners install a Node subprocess guard and PATH shims that reject
Python/uv execution. An accidental interpreter dependency fails rather than
silently skipping a test. Source-policy and package tooling are Node programs.
The guard preserves Node's callback and promisified child-process contracts.

## One-time historical Python Store migration acceptance

Before releasing the TypeScript transition, run:

```text
npm run test:migration-once
```

Run it from a clean checkout of the exact candidate and retain its final JSON
receipt. Use the manual workflow for both supported platform cells; required CI
never dispatches it automatically.

This explicit command needs Python and Git history. It extracts the actual
v1.1.0 implementation at `07f18ee3c8854df74746492c7a4728fcdf302ff5`, creates
fictional profile, answers, history and session records through that release,
then invokes the candidate's public TypeScript router. It checks original-file
bytes in the active Store and retained backup, native writes across independent
CLI restarts, and explicit rollback. Only after native writers exit does it
verify that the historical release can read the restored Store.

The manual-only **Historical Python Store Migration** workflow runs this check
on Linux and macOS and retains its JSON receipt. It has no PR, push, or scheduled
trigger and is not part of PR gate. Record acceptance against the final release
candidate; an earlier dirty-checkout receipt does not certify a later commit.

`test/fixtures/python-store-v1.1.0` is fictional state captured from that pinned
implementation. Recurring required migration regression tests read it directly
with TypeScript, without running Python. `--capture-fixture` explicitly regenerates
it during historical acceptance; review fixture changes as contract changes.
The historical release did not have the later managed-resume/job Store features;
those remain covered by current native Store and Companion suites.

## Migration inventory audit before main

The Validate Plugin policy job runs this audit and attaches its report to the
policy artifact. To check locally, use a clean checkout with full Git history:

```text
npm run check:migration
```

This Node audit checks current source/surface bindings, reviewed inventory hashes,
and the frozen historical boundary. Current requirements bind to exact test
names in the required Node matrix. The audit checks the frozen requirements at
their original snapshot. The CLI help tests compare against the
command and option inventory captured in `test/fixtures/native-cli-help/options.json`
from its pinned pre-change Git revision. The audit rejects unknown bindings.
A passing inventory receipt does not accept every historical DAG task or replace
behavioral tests and the separate one-time Store migration check. Dirty checkouts
are rejected; a disposable staged snapshot can be used for local diagnosis.

## Archived reference testing

The previous reference matrix and commands are available at
[`2906b63f`](https://github.com/neonwatty/job-apply-plugin/tree/2906b63fee587fad6e89043af890d06f3f3b6152).
To reproduce historical comparisons, use a separate checkout.

```sh
git worktree add --detach ../job-apply-reference 2906b63fee587fad6e89043af890d06f3f3b6152
cd ../job-apply-reference
npm ci
npm run test:reference
```

Use the archived checkout's CPython versions and Chromium prerequisites for its
browser suites. It also retains the old browser, task-spine, and resume onboarding
commands. Historical runs provide comparison evidence for that revision.
The one-time Store migration check above verifies the current plugin's upgrade path.

The frozen CPython parser-profile check and Python package smoke are archived
at the [pre-cleanup commit](https://github.com/neonwatty/job-apply-plugin/tree/2c7f787d6aecad845d57b5990755aef1bd4eca7a).
Required tests use their captured parser vectors and the Node package smoke.
The former CPython 3.13 atomic-write oracle timeout is outside required CI;
a demonstrated TypeScript persistence defect remains a release issue.

The retired macOS Workday helper and its dedicated tests are available at the
[pre-retirement commit](https://github.com/neonwatty/job-apply-plugin/tree/1572b244f9e5e103c4022a73ef3109a9909bf642).
The required macOS checks use the shipped Oracle helper source list.

## Companion development

Use `npm run companion:build`, then
`npm run companion:start -- --root /absolute/path/to/private/test-store`.
For development, use `npm run companion:dev -- --root /absolute/path/to/private/test-store`.
The root must be private and owned; its canonical owned parent may allow group
or other read/search permissions, but may not allow group/other writes. The
launcher preserves the parent's permissions. Use disposable Stores for testing.

Raw source-marketplace caches may retain historical reference files. The release
harness verifies native runtime trees separately from its reduced artifact
fixture; it does not claim that a marketplace host strips every Python file.
An interrupted static-asset copy lacks a completed build receipt and is retried
under the build lock on the next launch.

A source-only marketplace installation uses npm and registry access to assemble
Companion on first launch. Later launches reuse the standalone build. Runtime
and packaging checks do not authorize visible account tests on the owner's
browser. Live-browser/native account observations retain separate explicit opt-in.

## CI and local hooks

Validate Plugin runs the full tier on Linux and macOS. The Linux policy job
and a separate macOS job each run the fast checks. Native jobs cover the
remaining suites, with Windows running its own lock and lifecycle checks.
The fast tier compares workflow assignments and commands with the test matrix,
including both installed-package jobs. PR gate requires all selected jobs to succeed. Release
Validation also checks installed packages on Linux and macOS. Nightly runs the
same native full tier. Repository rulesets must separately require PR gate;
a workflow's existence alone does not enforce merge protection.

Pull requests targeting main or staging and pushes to those branches run
the policy job independently of local hook installation. Reproduce its
history and code checks in a clean, full checkout of the tested commit.

```sh
node tools/local-checks/private-path.mjs
npm ci
npm run lint
npm run lint:workflows
npm run knip
npm run knip:production
npm run check:size -- --base origin/main
npm run check:migration
npm run test:fast -- --concurrency 1
```

Use the actual target SHA for size comparisons on a PR and the previous
branch tip for a push. A file deleted at the tip can still be present in
earlier commits. If history validation fails, inspect the reported commit
and rebuild the branch from a clean base with only the intended changes.
If private material reached a remote, notify the repository owner promptly.
Check the first failing step in Validate Plugin, fix the cause and verify
the current revision. A missing, skipped, cancelled or failed required job
blocks PR gate. A successful local run cannot satisfy a missing hosted job.

## Native Git hooks

Use a full-history checkout. For an existing shallow clone run
`git fetch --unshallow origin`. Fetch the intended base before checking
a new branch. After installing dependencies, run these in each worktree.

```sh
npm run hooks:install
git config --show-origin --get core.hooksPath
npm run hooks:doctor
npm run verify:commit
```

The installer sets `core.hooksPath` to `.githooks` in worktree config. Git
resolves it from the current checkout, including after a move. Repeating the
install is safe. If Git copied a previous absolute setting from another
registered worktree, the installer can repair it when the two tracked hooks
match and the original hooks are unmodified. It stops for custom hook
directories or active default hooks. Preserve those hooks and integrate
the two scripts with your existing setup. For older moved checkouts, inspect
`git config --worktree --get core.hooksPath`. Only if it still names this
checkout's previous absolute `.githooks` directory, remove the stale setting
with `git config --worktree --unset core.hooksPath` and repeat installation.

`npm run hooks:doctor` checks the current worktree without installing hooks,
changing Git configuration or running suites. It checks Node, the effective
worktree hook path, executable hook files against HEAD, history, comparison
base, installed package versions and lint, Knip and TypeScript executables.
It loads Knip to check that the platform parser and resolver are available.
Setup problems return a nonzero exit code.

With no tracked changes, the doctor also previews receipt reuse for HEAD on a
first push. For an existing remote branch pass its previous commit with
`npm run hooks:doctor -- --base <commit>`. Add `--release` for a tag.
Fetch the intended base first. A missing or outdated receipt is advisory
and prints the deep command when needed. The doctor skips the preview with
tracked changes or index flags that can hide them, including skip-worktree
and assume-unchanged. Pre-push always checks the actual outgoing commit and
base, and rejects missing, expired or incomplete evidence when required.

Pre-commit checks whitespace and runs lint and the fast suites against a
temporary checkout of the Git index. Lint covers staged source files and
runs in full for configuration or dependency changes. Check
`git diff --cached` for partially staged repairs. The hook never stages edits.
If the index changes during validation, review it and retry.

Pre-push checks each nondeleted ref at its actual commit, using the old
remote commit or, on first push, the merge base with the configured target.
Check `git config --show-origin --get localChecks.baseRef` for overrides.
Without a setting it defaults to `origin/main`. For an intentional staging
target use `git config --worktree localChecks.baseRef origin/staging` and
`npm run test:affected -- --base origin/staging`. To switch back, run
`git config --worktree localChecks.baseRef origin/main` and verify the
effective value again. This takes precedence over inherited settings.

Commit, push and deep checks run their suites with the same CPython guard
as CI. A hidden interpreter dependency fails validation. The temporary guard
directory is removed after execution and does not invalidate an otherwise
matching deep receipt. Historical comparisons remain separate.

Every push needs full lint, workflow lint, both Knip scans, fast checks and affected
coverage. Run `npm run verify:push` to preview checks for a new branch.
If the hook requests broader checks, run the printed `npm run verify:deep`
command with the exact head and base, including `--release` when shown.
Retry the push from the same worktree and environment. A matching passing
receipt lasts up to 24 hours. Changes to commits, base, dependencies, policy,
selected checks or environment require fresh evidence. Fetch missing remote
objects and run `npm ci` in a checkout matching the target lockfile.
Historical consumer analysis cannot add Python suites to required checks.

Production code lives under `src/`, checked-in output under `runtime/`, and the
React app under `apps/companion/`. Python trees are historical reference code.
Preserve exact revisions, selective writes, user provenance, browser drafts,
managed-resume identity, consent, and human-only final submission.

## Core workflow evidence audit

Core workflow auditing validates registry consistency and schema validity; it
does not prove live agent or ATS behavior. The live-agent command
`npm run test:agent-local` remains explicit, consumes model capacity, and runs
only against fictional local data. Each of its three trials installs the plugin into a fresh temporary Codex home
and invokes the installed `$job-apply:job-apply` skill. The agent uses the installed public router to
select the exact fictional Ready job, start its detached attempt, grant bounded
review-only authority, and finish at final review with zero final actions. Current live ATS evidence remains the narrow
Pinterest Greenhouse observation; broader current-form coverage is unverified.

## Linting

Use Node 22.18 or a newer supported Node 22 release for the developer tools.
Run `npm run lint:workflows` after `npm ci` to check all GitHub Actions
workflows. Pre-push, deep checks and the CI policy job use the pinned
`@kjanat/actionlint` fork for native support of `queue: max` in stable
promotion. Install optional dependencies for the platform binary.
`npm run hooks:doctor` verifies its version. The command uses the local
package directly and disables external ShellCheck and Pyflakes integrations
so results do not depend on tools installed on the host.

Run `npm ci` and `npm run lint` from a full checkout. The policy job runs the
same command with zero allowed warnings. The lint inventory includes every
Git-tracked JS, MJS, TS and TSX file outside generated runtime output. Stage
new files before checking them. The runtime build check verifies compiled
copies against their TypeScript sources. Archived JavaScript reference tests
are linted as source without executing Python.

The flat configuration applies the ESLint recommended rules and the TypeScript
recommended rules for typed files. Companion also checks hook ordering, memo
return values and state updates during rendering. Node scripts and browser
assets have distinct globals. Playwright drivers that serialize browser
callbacks need both sets. The configuration lists the files that intentionally
match control bytes, test sparse arrays, translate errors or propagate cleanup
failures. Keep exceptions specific to the behavior they protect.

## Inspecting unused code

Run `npm run knip` and `npm run knip:production` from the root after
`npm ci`. Append `-- --reporter json` for individual locations. Both commands
return Knip's exit status. The CI policy requires both scans to exit zero
on pull requests and main. Review
unused files for lost call sites, exports for external or indirect consumers
and types for public contracts. Production drops test consumers and can also
report an entire file in place of individual unused exports.

Maintain the two workspaces in `knip.json` when adding entry points.
A trailing `!` includes a pattern in production.

- Plugin maintainers own the nine CLI launchers and the packaged workspace
  and QA renderer. Both HTML pages load their respective app.js scripts.
  The renderer imports lab.js and dynamically loads track-auto.js. The
  workspace also serves a helper bridge under a different URL (see below).
  The root TypeScript project's src/runtime mapping resolves emitted JS imports
  to their sources. Scan the sources once and run `npm run build:check` for
  generated parity. The separate site scripts are loaded from static HTML.
- The [legacy JSON parser](migration/python-json-points-port.md) exposes both
  the parse function and its public error class for callers using `instanceof`.
- Store maintainers retain the independently imported
  [validation](wave-one-foundation-receipt.md),
  [atomic write](migration/persistence-and-artifacts-port.md),
  [JSONL history](migration/jsonl-port.md) and
  [point persistence](migration/python-point-persistence-port.md) interfaces.
  These modules include compatibility operations outside the ordinary CLI
  graph. The runtime build test checks their exact named exports so adding
  an entry cannot silently expose more functions.
- Native adapter maintainers own the private macOS
  [Oracle session factory, authority and service](native-automation-fixture.md).
  These process-local interfaces remain separate from public server and CLI
  routes. The service module retains both the provider-injected synthetic
  contract and the separately guarded native implementation. The build test
  verifies their export lists without opening a session.
- Companion maintainers own the Next routes discovered by Knip, the command
  and launch scripts, and the readiness, resume and Workday helper commands
  invoked from skill references. Keep the supervisor and standalone packager
  as production entries even when standard mode finds their npm scripts.
  The supervisor is launched directly by `companion:start` and also imported
  by the launcher. The build test covers its exports. Source installation
  runs `companion:build` from `ensure-standalone.mjs`.
- Test and tooling maintainers own the standard-only roots. These include
  Node tests, the handoff server, smoke subprocesses, workflow fixture commands,
  CI and hook scripts, developer tools and Companion design previews.
  Package scripts supply additional roots. Historical tests are scanned
  statically and stay outside required execution where the matrix says so.
- The exact negative project patterns ending in `!` remove development-only
  roots from the production scan. The standard scan still checks them.
  Build maintainers own the foundation sentinel. Release maintainers own
  artifact comparison, copy and timestamp utilities used by the package
  harness and reference tests. Store maintainers own the legacy object,
  path, stat, resume observation, digest and read adapters exercised by
  migration tests. The workspace helper tests own the old automation request
  builder. Review these paths when changing callers. They remain subject to
  TypeScript checks and generated runtime parity.
- Workspace browser tests serve the original helpers under
  `/workspace/lib/helpers.js` and the hybrid bridge under `/lib/helpers.js`.
  The hybrid server maps both the relative and absolute helpers-original.js
  URLs to the original file. Keep the exact aliases aligned with
  `tests_js/workspace_hybrid_assets_support.mjs`.
- The workflow validator resolves `@neonwatty/agent-workflows` by constructing
  the runner path in `tools/validate-agent-workflows.mjs`. Recheck that exact
  dependency exception when changing the runner. Local acceptance uses Codex,
  Windows tests use icacls.exe and historical tools and tests reference uv,
  python3.12 and python3.14. These external commands are outside npm.
