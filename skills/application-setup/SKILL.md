---
name: application-setup
description: Set or review Job Apply browser and application defaults, screening sources, and task model preferences.
allowed-tools: Read, Write, Bash, mcp__claude-in-chrome__*
---

# Application Setup

Set up or selectively update the owner's durable application-flow and agent model preferences. Read
[answer-memory](../answer-memory/SKILL.md) first for plugin resolution, Store
initialization, private temporary inputs, and exact-revision handling, then read
[setup questions](references/setup-questions.md).

Inspect the current canonical profile before asking questions with
`node "<plugin-root>/apps/companion/command.mjs" store profile-inspect`. If the owner asks to
view setup, report the saved choices without starting a questionnaire. If the owner
already specified one or more changes, apply those changes and ask only for missing
choices needed to complete the requested setup. Accept partial setup and never erase
an unrelated saved choice.

During initial setup or on a request to reduce interruptions, offer the optional
[recurring application decisions](references/setup-questions.md#recurring-application-decisions)
in the same batch. When the owner lists topics to set up, ask only about missing or
conflicting choices in that list. Naming a topic alone does not request a change.
Omit settled choices from the questions, including requests to confirm or keep them.
Skip unrelated single-setting edits.

During initial setup or when asked about screening sources, ask the owner which
additional sources may help answer factual questions. Suggest LinkedIn and offer
the résumé alone. Follow [screening source setup](../job-apply/references/screening-sources.md#set-up-sources-with-the-owner)
to read the selected sources for the owner and save them privately. A request to
change only a browser, mode, or model choice does not start source setup. Use
`task screening-sources-status` for a read-only request about saved sources.

For standard preferences, save only the changed keys beneath `applicationPreferences` or `agentModelPreferences`
with `profile-patch`, the inspected revision, and source `user`. Read
[agent model preferences](../answer-memory/references/agent-model-preferences.md)
before changing model IDs or Codex reasoning effort. Confirm the stored choices from a fresh
inspection. Browser, pacing and model preferences guide future agent behavior. They never grant fill,
sensitive-answer, login, account, remember, or final-submission authority.

`preferredAutomationMode` chooses which mode the application agent should offer. It
is not a live grant. Guided needs no durable authority; Autofill to Review and
Campaign to Review still require the owner to approve the exact current job scope,
expiration, and sensitive-answer references under
[application automation](../job-apply/references/application-automation.md).

**Require manual sign-in** defaults to on. On explicit owner request, set only `applicationPreferences.requireManualSignIn` to the requested boolean through the same exact-revision user patch. Verify the value and leaf provenance on readback. Off permits [Guided Google sign-in](../job-apply/references/account-readiness.md#guided-google-sign-in) under the saved permissions. For Authentication, selectively patch only explicitly approved leaves under `applicationPreferences` with user provenance and the current revision. Use `approvedGoogleAccounts` (array of exact addresses), `allowGoogleSignIn`, `shareGoogleProfile`, `createJobAccounts` and the separate opt-in `allowGmailCodes`. Read back each value and source privately. Preserve other accounts. Never infer grants from contact details.

`applicationPreferences.allowCaptcha` is off by default. On explicit owner request patch only that boolean with user provenance and verify the [application CAPTCHA conditions](../job-apply/references/browser.md#application-captchas). It applies to visible application challenges only, independently of sending permission.

`applicationPreferences.submitAfterApproval` is one owner-saved boolean for the
whole Store. Missing means off. When the user explicitly asks to change it, save
only that key through an exact-revision user patch. When on, each final action
still requires [exact review approval](../job-apply/references/submit-after-approval.md).
