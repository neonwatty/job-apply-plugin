# Job Tracks implementation and test plan

**Base** `origin/main` at `740b3acc42bec55c3ab32fe9ca48f5633e17730c`.

A Job Track is a named configuration for finding and preparing jobs from the shared queue. An owner can run Principal Engineering and Consulting on separate weekday schedules, give them different search criteria and resume choices, and manage both from the existing Companion. A workspace-wide setting controls approval before scheduled preparation.

## Product decisions

- Each track has a name, selected search overrides, an optional resume from the shared library, and independent search and preparation schedules. The schedule can be off for either stage. Use one workspace time zone. Keep inheritance to a single step from an unset track field to its workspace default. The Companion shows the effective value and where it comes from.
- Owners can work with an agent to edit and save a resume for a track through the existing managed-resume intake and confirmation flow. Keep resume authoring in the agent workflow. The track references a reusable library entry, and each attempt binds the managed content and confirmed fact revisions actually used. Facts and common answers stay pooled. Where an existing job reference identifies the origin of a question, show its track as provenance.
- The queue remains the Jobs list. Each job has at most one track. An exact duplicate found by another track is a silent skip. The first successful save wins, even if the earlier record is unassigned, applied, or has since moved to Trash and its identity is still known. The second discovery leaves the first record, its assignment, and its history intact. Use verified listing or requisition identity for cross-posts. Similar company and title alone are insufficient.
- Scheduled search saves clear matches. An uncertain match that warrants owner review is saved with a visible reason, when there is enough verified identity to save it. Keep it ineligible until the owner resolves it. Discovery uses the search settings and can add jobs with preparation off.
- **Require approval** is the default workspace mode. Clear matches enter the queue and wait for approval. **Automatically prepare clear matches** makes them eligible immediately. Evaluate the current setting at selection and acquisition so switching back to approval covers work still waiting. A deliberate approval remains tied to the exact job and track. This setting authorizes eligibility for preparation. Every scheduled attempt stops at Review or Needs Attention, including in a workspace where Submit after approval is enabled.
- Each preparation run takes the highest-priority eligible job for its own track, oldest saved first on ties. Existing job status and the global claim govern whether an attempt can start. Use one start per due preparation slot for the first release. An unsupported or blocked job remains visible with its reason and leaves other eligible work selectable. Scheduling is opt-in and the existing untracked workflow remains available.

## 1. Prove the scheduling and application route

The base has interactive search with confirmed queue intake, the native application run and broker, and production Companion. It preserves collection-preview files for compatibility. The recurring search and preparation broker referenced in the design discussion is on the local preview branch `codex/job-search-autopilot` at `164be9ec`, with related collection work on `codex/job-signals-store` at `1b3eb109`. Treat these as reference implementations. The preview evidence records a real search wake and a separately scoped application continuation. It does not establish a green scheduled search-to-Review journey on this base.

On the base, 24 focused native Store checks passed across job upsert, application preflight, and authority. The approved Ashby fixture reached Review with a synthetic resume upload and zero final-action activations through the native replay CLI and headless Chromium. The archived Python renderer test timed out on this checkout. Use the approved fixture through the native replay CLI, following the current Chromium test pattern. [Ashby fixture](../../../qa/fixtures/ashby-application-2026-08-v1/fixture.json) · [Native replay browser test](../../../tests_js/renderer_linkedin_screening.test.mjs) · [Test matrix](../../../config/test-matrix.json)

Trace from the installed plugin command router through the existing Store transaction, application input binding, claim and Review handoff. Compare the preview's host registration, bounded child dispatch, and recovery with these interfaces. Reuse the smallest compatible path for one host wake to dispatch independent due work. Keep each run named and bound to its exact track and stage. Prove the chosen scheduled authority can start a normal attempt with current inputs and a Review-only grant. Target Ashby first, using its existing replay scenario. [Store compatibility](../../../src/store/native-collection-compatibility.ts) · [Application run service](../../../src/workspace-core/application-runs.ts) · [Application authority](../../../src/workspace-core/application-authority.ts) · [Workflow map](../../../skills/answer-memory/references/workflow-map.md)

**Done when**

- A short decision record identifies the exact reusable preview pieces or the small adapter to write, the production router and host capabilities required, and the first supported provider.
- A disposable spike shows a scheduler request reaching the installed router and an authorized Review-only attempt reaching its canonical handoff with a released claim. Record simulated host dispatch and actual scheduler-trigger evidence separately. If a supported installed host cannot dispatch or acquire with Review-only authority, identify the earliest failing boundary before expanding implementation.
- The record names an isolated path for the full test below, including how a fixture destination is recognized by the harness. Production commands continue to apply their ordinary destination and authority checks.

## 2. Add tracks to the Store and expose the shared queue

Add a revisioned track record and an optional track reference on the canonical job. Put track reads, settings resolution, and job assignment behind the native Store interfaces consumed by the CLI and Companion. Keep the set of supported overrides explicit. Cover titles, sources, location or remote preferences, employment type, and compensation where the workflow supports them. Compare annual salary and hourly rates only against matching observed pay units. Start with named tracks and ordinary create/edit/pause or disable. Keep disabled track history accessible.

Use the existing identity lookup and Store transaction for a discovery-only create or skip decision. Review current upsert behavior for updates before reusing it in scheduled discovery. Keep eligibility evidence on or linked to the one canonical job, using existing status and revision checks where they express the distinction. Avoid a second queue or copied applicant data. [Jobs service](../../../src/workspace-core/jobs.ts) · [Job contract](../../../src/contracts/workspace/jobs.ts) · [Job HTTP interface](../../../src/workspace-core/jobs-http.ts) · [Search intake](../../../skills/job-search/references/queue.md)

**Done when**

- On an existing Store, old jobs are readable and function as untracked. A selective track edit leaves unrelated preferences, facts, answers, resumes, and application history intact. Opening a Store with collection-preview data follows the existing compatibility contract.
- Both the public CLI and HTTP path show the same effective settings and queue membership. Invalid references, invalid pay units, and stale edits return clear errors. A recorded track resume that becomes unavailable is surfaced explicitly for preparation. It cannot silently switch to the workspace default.
- Native integration tests race two separate processes for one verified identity and observe one insert. The losing process makes no job or history write. Repeat discovery of an existing or applied job is a no-op. Different verified requisitions with the same title and company remain separate.
- Applicant facts and reusable answers remain shared. Confirmed resume facts still bind to the selected resume content. Existing guided search and application flows still pass on a fixture with no tracks.

## 3. Run scoped discovery on its own cadence

Thread the track ID through the existing search skill and its public Store reads. Resolve effective settings at run start, include the track and governing revisions with the result, and recheck them at intake. Use the supported owner-configured sources and the existing source coverage reporting. Keep interactive search on its current owner-confirmed path. Scheduled intake uses the track's explicit criteria to distinguish a clear match from an uncertain one. Keep a short run result showing imported totals, source gaps, and next due time. Duplicate matches require no owner action.

Run the two stages from one host wake where supported. Store weekday, local time, and a durable due-slot identity for each track and stage. Process due work in due-time order when the host has room. A repeat wake may reconcile an accepted child, and must not dispatch it again. Limit missed runs to one catch-up per stage on the next eligible day. Choose and test one DST policy, using the preview's first occurrence at a fold and next valid minute at a gap where compatible. [Search skill](../../../skills/job-search/SKILL.md)

**Done when**

- The fake-clock scenario fires each stage only on its own schedule and gives each due dispatch the exact matching track and stage. Weekends, time-zone changes, duplicate wakes, downtime, disabled stages, and restarts have asserted outcomes.
- An overlapping search result saves only through the first successful intake. A dropped acknowledgement after intake is safe to replay. A track edit or disable before intake prevents a stale result from creating a job.
- The search-only run produces clear and uncertain cases with the correct queue state and no application claim. A partial source failure is distinguishable from zero results and does not prevent preparation of earlier queued work when the host is available.

## 4. Drain each track through the normal Review path

Add the global approval choice to the existing settings path. Use the normal job preflight and current application inputs before creating the native attempt. When preparation is due, check track ownership, status, approval mode, eligibility, supported destination, checked resume and confirmed facts, and the shared claim under the Store's authority boundary. Keep the initial run bounded to the one selected job. For an occupied claim, defer that due slot while it is still eligible. Persist enough dispatch and outcome evidence to reconcile a restart or uncertain host acknowledgement before another start. [Application skill intake](../../../skills/job-apply/references/intake.md) · [Application automation](../../../skills/job-apply/references/application-automation.md)

**Done when**

- With approval required, neither a wake nor an overlapping request starts an unapproved job. An explicit valid approval allows preparation on the next eligible wake. With automatic preparation selected, a clear match proceeds and an uncertain one waits for resolution. Switching back to approval before acquisition fences pending unapproved work.
- Tests prove track scope, real queue ordering, shared-claim contention, one actual start per slot, stale job or settings revisions, missing facts, missing or changed resume contents, explicit pause, interrupt and restart recovery. A failed preflight identifies the blocker, and a busy or ambiguous attempt has a distinct state.
- At Review, the broker has released the claim and the job activity identifies the correct track and managed resume version. An unsupported portal, stale input, or lost browser handoff produces a visible outcome with the correct reason. The final-action tripwire sees zero attempts, even with the separate Submit after approval setting enabled.

## 5. Add the Companion controls and test the real UI

Use the existing Jobs and Automation surfaces. Add an All Tracks view and track filter, show the track on job detail, and keep Needs Attention shared with the originating track visible where known. Put track settings and the one workspace-wide approval setting on Automation. Show the selected or inherited resume, effective search values, and each stage's last result and next scheduled time. Use the current resume library to add or choose a reusable resume. Distinguish a saved cadence, a registered host, and an observed wake. Companion persists configuration through the existing router. The plugin host runs the sessions. [Jobs](../../../apps/companion/components/Jobs.tsx) · [Automation](../../../apps/companion/components/Automation.tsx) · [Needs Attention](../../../apps/companion/components/NeedsAttention.tsx)

Both production Companion browser tests passed on the base, including CLI and Store visibility, stale-draft preservation, review handoff, and narrow-layout coverage. [Production Companion browser tests](../../../tests_js/required_companion.test.mjs)

**Done when**

- Production Chromium tests create both tracks through Companion, set distinct search and preparation times, select a library resume, switch approval modes, and filter Jobs and Needs Attention. The tests inspect the committed Store and exercise a plugin-side edit that the app reflects after refresh.
- At desktop and narrow mobile widths, the user can see inherited and explicit settings, approve queued work, and distinguish missing setup from a failed run. Keyboard operation and focus work for the track selector, edits, and approval.
- Stale edits preserve browser drafts and show current values on refresh. Empty states and unsupported-provider reasons are visible. An untracked workflow remains usable through the same UI.

## 6. Run installed end-to-end acceptance and release checks

Use disposable private Stores and the repository's production Companion browser and installed-plugin harnesses. Create fixture data through public commands or the existing fixture runner, then drive the owner-facing actions through Companion and the plugin. Use any fake clock or dispatcher only in test setup. [Testing tiers](../../testing.md) · [Installed package tests](../../../tests_js/installed_artifacts_ts.test.mjs) · [Production Companion browser tests](../../../tests_js/required_companion.test.mjs)

### Simulation setup

- Seed one fictional applicant with a reusable confirmed work-authorization answer, a default resume, and a managed consulting resume with different identifiable content and current confirmed facts. Use Principal Engineering with a USD 200,000 annual floor and weekday search at 08:00 and preparation at 11:00. Use Consulting with a USD 120 hourly floor and weekday search at 10:00 and preparation at 09:00. Run the main journey on a Monday in America/Phoenix with a consulting job queued from the previous workday. Use a DST-observing zone in the separate clock tests.
- Return deterministic observations through the search harness. Include a clear job per track, one identical verified requisition returned to both profiles, one already-applied job, one same-title different requisition, one missing required compensation fact, and one known pay-unit mismatch. Seed additional clear jobs for testing a mode change with pending work and a known unsupported destination.
- Use different job identities with the same approved account-free Ashby replay form and an armed final-action tripwire. The Ashby form covers resume upload and Review. Exercise shared-answer reuse and linked-job provenance in a separate case through the existing answer path so the approved Ashby form stays intact.
- Use production React Companion, a second CLI process for races, a controllable clock for cadence and DST, and a deterministic host double for dropped acknowledgements or child failure. Exercise the installed package with a synthetic wake, a disposable Store, and the Ashby replay. Record scheduler delivery and visible draft retention separately when a deployment verifies them on its chosen host.

### End-to-end scenarios

| Scenario | Required evidence |
| --- | --- |
| Create tracks and start both searches | Companion-saved configuration reaches the installed search path. Each run sees the correct criteria. Jobs arrive only in the matching track. |
| Discover an overlap and repeat the search after restart | One original job, same track and revision, zero action requests for duplicates. Applied history remains intact. A distinct requisition survives. |
| Approval required, then approve in Companion | Initial preparation wake produces zero starts. Exact owner approval is visible after refresh. The next eligible wake reaches Review with the correct resume and releases its claim. |
| Automatic mode, then switch back | Clear work reaches Review without a per-job approval. Ambiguous work waits. Returning to approval before acquisition prevents a waiting unapproved job from starting. |
| Drain an older backlog while search is off or partial | The due preparation task takes its own next eligible job. Companion distinguishes the search gap from the preparation outcome. |
| Two tracks due with one global claim | An overlapping start is deferred. The next eligible wake can proceed, with no duplicate attempt or cross-track selection. |
| Blocked and interrupted attempts | Missing resume or facts and unsupported portals show the correct blocker. Replay or restart reconciles a lost acknowledgement before any further work. No duplicate claim or Review event. |
| Inspect Review through Companion and the browser fixture | The fixture shows the application at Review. Companion shows the correct job and resume revision after refresh. The canonical handoff releases its claim, and the tripwire records zero final-action activations. |
| Reuse a common answer across tracks | The plugin can resolve one confirmed library record from both job contexts. Companion shows linked origin where available and the library still has one answer. |
| Open an older Store and use current workflows | Untracked search and guided preparation still work. Shared facts, resumes, answers, applied records and unrelated settings remain intact. |

**Done when**

- The deterministic scenarios pass with a real Store, the public plugin entry, production Companion and the fixture provider. Run both approval modes through the installed production paths. The installed package matrix verifies both Codex and Claude routing and Companion handoff on supported package targets. Report scheduled execution only for a host on which it was actually exercised.
- Deployment-specific scheduler and visible-browser checks are optional for this release. If a host is tested, use the synthetic scenario and an isolated visible browser, record the exact observed capabilities, and remove the temporary schedule, Store, and owned processes. Obtain the repository's explicit opt-in before any disruptive visible-browser check.
- Keep receipts for the candidate and package identity, platform and host, redacted Store outcomes, and final-action tripwire. Record failures and skips explicitly. Capture desktop and mobile Companion evidence from fixture data only.
- Add new tests to the existing matrix. Regenerate checked-in runtime from TypeScript. Run the following gates on the exact candidate and retain receipts. Run the repository's read-only branch review before creating a PR, then resolve valid findings and rerun affected checks. [Repository guidance](../../../AGENTS.md)

```sh
npm run build:runtime
npm run typecheck
npm run companion:typecheck
npm run build:check
npm run check:size
npm run check:test-matrix
npm run test:affected -- --base origin/staging
npm run test:full
npm run test:platform
npm run test:release
```

Compare the affected suite selection against the intended PR base when it differs from `origin/staging` and run any additional suites it selects. Include `npm run check:migration` from the clean candidate when changing covered Store or CLI contracts. Use the release and CI platform receipts for macOS arm64 and Linux x64. A failing baseline is still a failing gate, with the clean-base reproduction attached.

## Release definition of done

An owner can create Principal Engineering and Consulting in Companion, share applicant facts and answers, choose a reusable resume for each track, and set independent weekday search and preparation cadences. A search wake saves a job once across tracks. A preparation wake can drain its own backlog under either workspace approval choice and stops at Review with the correct resume. The same behavior survives restart, both installed plugin artifacts pass their supported package checks, and the synthetic application fixture proves the canonical Review handoff with zero final-action activations. Adding another track requires configuration only.

## Implementation evidence

The implementation uses one wake through the existing plugin router, the native Jobs transaction for track settings and queue intake, and the existing detached attempt broker for preparation. The preview contributed the wall-clock fold and gap policy. The scheduled reservation binds one job, the current approval policy, and the managed resume and confirmed fact revisions through Review.

Two real Codex scheduler wakes exercised an assembled plugin against a disposable Store on November 28, 2026. The 19:53:14 UTC wake saved one synthetic opening. The 19:54:19 UTC wake used the scheduled broker and headless Ashby replay to reach `awaiting_review`, release the claim, and record zero final-action activations. The temporary automation and Store were removed.

A separate joined test created a track and approved an opening in the production Companion at 390 pixels. The installed router prepared the opening in the same Store. Companion showed Ready for your review and the exact managed resume revision after refresh. The coordinator held no claim, and the replay recorded zero final-action activations.

The local affected and full tiers each passed all 12 suite gates. The affected comparison against `origin/main` and `origin/staging` selected the same suites. The full run on macOS skipped one Linux-specific filename test. The release tier passed all three gates, including Codex and Claude package installation and packaged Companion browser checks. The macOS platform tier and clean-snapshot migration inventory audit also passed.

Two subsequent scheduled turns at 22:11 and 22:12 UTC tested access to the in-app Codex Browser from a disposable local project automation. The first could check the computer-use surface but had no Browser tab controls. The retry requested the documented Browser integration and recorded `browser_unavailable` before opening the fixture or starting preparation. The test automation, loopback fixture server, and disposable Store were removed.

A local scheduled turn attached to the disposable canary chat also ran at 23:46 UTC. It reported that the Browser integration and tab handoff were unavailable. This capability check opened no tabs and acquired no job. Its temporary schedule was deleted.

On November 29 at 00:11 UTC, a standalone local scheduled turn explicitly requested the Chrome integration. Chrome was running on the Mac, and the native-host registration check passed. The scheduled turn still exposed no Chrome browser tool or tab handoff control. It opened no tab and acquired no job. The temporary schedule was deleted.

A later interactive diagnostic used the Mac’s bundled Codex app server and a structured Chrome attachment. This separate client reached the Chrome tool, which returned `native pipe closed before response` during setup. A chat launched directly through the desktop app subsequently connected to Chrome. Its interactive fixture check opened the blank Ashby replay in a dedicated tab, verified the three required controls, and closed the tab.

At 00:52 UTC a scheduled turn in that Chrome-enabled desktop chat connected to Chrome and selected the approved synthetic Job Tracks preparation. The installed router’s detached broker start then timed out with `attempt_unavailable`, before opening a scheduled application tab. The same broker invocation acquired and released the disposable claim in a separate host diagnostic. A disposable Unix socket probe succeeded on the host and returned `EPERM` inside both the desktop chat and its 00:58 UTC scheduled turn. Both temporary schedules and fixture Stores were removed. Browser access is established for this chat configuration. The scheduled execution context needs a supported path to the local broker before the full preparation and post-turn retention check can run.

At 13:47 UTC a dedicated Codex test chat accepted an owner-approved, temporary workspace permission profile with one exact broker socket allowlisted. The interactive probe bound and connected to that socket and got `EPERM` for a neighboring socket. At 13:49 UTC the desktop scheduler resumed the same chat and assigned the configured `danger-full-access` default in place of the scoped profile. The scheduled turn stopped before running the probe. The test schedule and fixture were removed and the chat was archived. The user’s permission defaults were unchanged.

## Follow-up cover letters

Let a track select a reusable cover letter from a shared managed library. The same letter can serve several tracks. A track can inherit the workspace default, select a specific saved letter, or explicitly choose no letter. Companion should show the effective letter and its source beside the resume choice.

An agent can help draft or revise a letter for a track. The owner reviews and saves the version before it becomes the default for future attempts. A preparation attempt records the exact version it used. If the employer requires a letter and the selected version is missing or the control is unsupported, route the job to Needs Attention. Final submission stays with the owner.

Test that an inherited default updates future attempts, a track override stays independent, and a changed or missing file cannot silently substitute a different letter. Use a fictional form that requires a cover letter to verify that Companion and application Review identify the same version.
