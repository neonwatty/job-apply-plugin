# Testing the TypeScript release

For install, upgrade, and recovery guidance, see the
[TypeScript transition guide](typescript-transition.md).

The production plugin and required validation use Node.js 22 or newer. Required
checks do not discover, install, or execute CPython. Supported packaged targets
are macOS arm64 and Linux x64; Windows reference tests do not establish native
Windows support. The shipped C/Swift adapters retain their platform checks.

Run `npm ci` at the repository root. Install Chromium for browser checks with
`npx playwright install chromium` (CI uses `--with-deps`).

## Required tiers

```text
npm run test:fast
npm run test:affected -- --base origin/staging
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
Lever workflow. It reuses the fictional Lever profile, résumé PDF, and controls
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

Validate Plugin runs policy, classification, native unit/CLI/browser shards,
macOS source/adapter checks, and installed-package checks for both supported
platform targets. PR gate requires all selected jobs to succeed. Release
Validation also checks installed packages on Linux and macOS. Nightly runs the
same native full tier. Repository rulesets must separately require PR gate;
a workflow's existence alone does not enforce merge protection.

Install local hooks with `npm run hooks:install`. Hooks use the native required
matrix and Node environment identity; Python is not a local prerequisite.
Historical consumer-graph evidence remains available for reference maintenance,
but it cannot add Python tests to the required plan.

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

## Installed Job Apply verification and recovery in Google Chrome

This opt-in check needs a signed-in Codex CLI, Node.js 22+, repository dependencies,
OpenSSL and installed Google Chrome stable. It uses model calls and a new output directory.

```sh
npm run build:check
node tools/greenhouse-recovery-agent.mjs /tmp/job-apply-recovery-results
```

The runner installs the checkout into a temporary Codex home, verifies the package bytes
and links that installation's Job Apply skill into an isolated project. Three ephemeral
Codex turns choose the actions for 13 fictional Greenhouse forms. Each starts at Review
with an accepted synthetic résumé and has a separate Store and simulated owner.

The installed adapter launches headless Google Chrome for this check. Each case checks
the browser brand and secure context. The form, upload, final request and response use
loopback HTTPS with a per-run certificate. The fixture server has no role in the retry
or receipt decision. Chrome's actual requests and the server's POSTs and acceptances
are counted separately. The agent sees masked screenshots and control state.

Open `matrix.md` in the results directory for the case list, masked evidence, traces and
agent reports. `chrome.json` records browser versions and installed adapter hashes. A
correct hold counts as a pass when the agent cannot verify submission.

To run the additional browser boundary checks using Google Chrome instead of the
standard CI Chromium install, use

```sh
JOB_APPLY_TEST_CHROME=1 node --test --test-name-pattern='Chrome binds' tests_js/workspace_greenhouse_simulator.test.mjs
```

## Using the installed managed Chrome integration

The browser owner imports `launchSubmissionChrome` and `openChromeSubmission` from
`runtime/cli/chrome-submission.js`. The host supplies Playwright's Chromium driver.
The launcher selects the Google Chrome channel and defaults to visible mode. Create
one binding before navigating to the posting, after consent for this browser. An
existing owner tab cannot safely acquire these guarantees halfway through a run.

```js
const browser = await launchSubmissionChrome(chromium);
const tab = await openChromeSubmission(browser, storeRoot, binding);
await tab.page.goto(binding.posting);
// Complete the authorized fill and Store handoff on this same tab.
const item = await tab.fingerprint(jobRevision);
// Run the normal private preview and approval workflow with { jobs: [item] }.
const result = await tab.submit(approvalId);
```

The application owner supplies a trusted `ChromePosting` binding with the canonical
posting, employer, job ID, exact same-origin action and upload URLs, managed résumé
SHA-256, visible upload acceptance text and receipt selector. Keep private handles,
answers, approval IDs and file details out of the model transcript. The integration
owns its context and request routes for its lifetime. Do not add other routes.

For a verified validation block with remaining corrections, use `tab.correct(answers)`
with a private Map of every affected field ID to an authorized answer. Recheck the
form, hand off again and obtain a fresh preview and approval before another attempt.
For a matching receipt use `tab.verify()` to check the response and visible outcome.
Keep unresolved tabs available for owner review. Close the binding only after the
user no longer needs it.

The supported contract is a single-document native form with stable IDs, one accepted
file, text inputs or single selects, and a synchronous same-origin fetch during the
native submit event. The browser validates a JSON body containing `fields` and the
`upload` reference from the verified upload response. A successful response must
return a new opaque identifier shown on the posting's `/confirmation` page alongside
the employer-specific thank-you heading. Correction is limited to editable text fields.
Other layouts, iframe widgets, XHR, redirects, asynchronous submission protocols and
unknown outcomes require review. The Chrome runs do not establish live ATS compatibility.
