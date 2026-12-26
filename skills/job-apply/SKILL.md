---
name: job-apply
description: Fill a selected job application, submit it after exact approval when enabled, or extract resume facts.
allowed-tools: Read, Write, Bash, mcp__claude-in-chrome__*, mcp__plugin_playwright_playwright__*
---

# Job Application Assistant

Complete the requested application through verified Review, then follow the owner's submission mode. Record the precise blocker and next action when one exists. Resume extraction ends at owner fact review.

## Route the request

For a normal fictional Track handoff explicitly provided by the bound fixture host, start with [the fictional normal handoff](references/normal-handoff-fixture.md). That route defines the Store, browser, consent, and final-action boundaries for this session.

First read [answer-memory](../answer-memory/SKILL.md) to resolve the plugin and Store routing for `node "<plugin-root>/apps/companion/command.mjs" store`. Never access persistent applicant files directly.
For first use or a cross-skill handoff, read the shared [workflow map](../answer-memory/references/workflow-map.md).

- An approved loopback URL with `#qa-route=<run-id>.<64-lowercase-hex-token>` requires [QA replay routing](../answer-memory/references/qa-replay.md) **before init or any other Store call**. Keep the isolated root throughout; never fall back to the real Store.
- An exact preparation reservation from Job Tracks uses [scheduled Job Track preparation](references/track-preparation.md). Complete that route through Review or Needs Attention.
- Resume setup, a local resume path, facts, onboarding, or an exact extraction request: read [extraction](references/extraction.md). Never scan for extraction requests during every job application. Support import and explicit owner fact review through the Store CLI with Companion closed.
- Application setup, or a request to add or refresh screening sources such as LinkedIn: use [application-setup](../application-setup/SKILL.md). In general onboarding, also offer this optional setup after résumé fact review.
- Explicit legacy applicant-wide profile setup: read [profile setup](references/profile-setup.md). Ordinary applications use the chosen resume's confirmed facts.
- Ordinary application: after Store initialization, read [canonical intake](references/intake.md), [early account check](references/account-readiness.md), [application automation](references/application-automation.md), then [filling and handoff](references/application.md). Start or reuse an application run whose managed resume and confirmed facts are authorized by the current exact-job request or an explicit choice under the intake rules. A supplied URL is ingested before browser work and added to that run's queue. Check account requirements before filling or, in Guided mode, acquiring the job.
- For a separate filling agent, read [one application task or worker](references/worker-delegation.md) before launch. In Codex desktop, use an owner-requested top-level local task for browser-bound filling with a selected model and reasoning effort. The filling agent follows the ordinary route above and does not delegate again. Model settings do not choose a job or authorize filling.
- Account or sign-in readiness: use [account-setup](../account-setup/SKILL.md) to classify the exact URL and configure only redacted metadata. For ordinary applications, follow the [Guided sign-in check](references/account-readiness.md#guided-google-sign-in) before handing off.
- Exact request to send an existing verified review or reply to its approval preview. Preserve the same handoff and visible tab and follow [Submit after approval](references/submit-after-approval.md).
- Expired attempt reset, blocked job, or request to resume filling a reviewed job: read [recovery](references/recovery.md). Preserve the job, session, managed resume, and displayed revisions. An expired claim requires a separate owner-approved reset before normal selection.

Before interacting with a form, read [browser and consent](references/browser.md). It defines post-readiness consent, observed field verification, bounded recovery, and visible manual handoff. Advance through clearly non-final Next, Continue, Save, or Review steps; stop before any final submission action. A Review navigation control is not itself proof that the application reached final review.
For consent or acknowledgment questions, also read [reusable consent intents](references/consent-intents.md).

Load `profile.applicationPreferences` from the same `profile-inspect` used for
canonical profile state. Apply an explicit browser or pacing choice in the current
request for this application; otherwise follow the saved supported preferences in
[browser and consent](references/browser.md). Missing setup never blocks an
application—the host's safe default behavior remains available.

Apply an explicit application-mode choice in the current request; otherwise use
`profile.applicationPreferences.preferredAutomationMode` to decide which mode to
offer. The saved preference is never authority. Guided remains the safe fallback,
and either higher mode requires a fresh exact-scope approval through
[application automation](references/application-automation.md).

Read only the matching platform notes when needed: [LinkedIn](references/linkedin-easy-apply.md), [Greenhouse](references/greenhouse.md), [Ashby](references/ashby.md), [Lever](references/lever.md), [Rippling](references/rippling.md), or [Workday](references/workday.md). Use [field mapping](references/field-mapping.md) for unfamiliar labels; observed controls and confirmed applicant facts take precedence over examples.

## Essential boundaries and completion

Guided is the default; Autofill to Review and Campaign to Review are bounded filling grants defined in [application automation](references/application-automation.md). Each filling mode stops at Review. For the separate global setting and exact final approval, follow [Submit after approval](references/submit-after-approval.md). A current request for manual review, user-only submission, or preparation only takes precedence. Use an existing signed-in session. For queue preparation, leave authentication and CAPTCHAs to the owner. Preserve blocked drafts and [continue the approved queue](references/application-automation.md#campaign-driver). For single applications, new sign-ins default to manual. Only the [Guided Google sign-in](references/account-readiness.md#guided-google-sign-in) exception may proceed when the owner turns off Require manual sign-in. Signup and job-site Gmail codes need separate saved grants. Passwords, MFA and identity checks stay with the owner. For a standalone CAPTCHA on a single application, check the [owner permission](references/browser.md#application-captchas) at action time. A saved consent answer is a proposed choice; act on a consent control only under [reusable consent intents](references/consent-intents.md) after live-form approval.

Obtain the bounded post-readiness consent before entering applicant data. Reuse matching authorization within that pass; do not ask again for unchanged scope, destination, and purpose. Keep sensitive current-use consent separate from permission to remember.

Never echo raw applicant values in chat or diagnostics. Use field names, counts, and states. Keep claim tokens, resume paths, candidate values, and browser state out of reports and durable sessions.

An ordinary application is handed off only after observed required controls, accepted upload, and the Store-recomputed current-attempt readiness report permit `awaiting_review`. Save `needs_info` and release the claim before waiting for missing input. If a known answer cannot be entered, report **Browser action required**, preserve the visible draft, and do not ask the owner to provide that answer again. Report success only after the helper confirms the durable handoff.
