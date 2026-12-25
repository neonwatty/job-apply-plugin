# Application automation modes

Read this reference after canonical intake and before browser work. The canonical
application-authority record owns the live mode. The owner may activate it through
the agent or Companion, but never infer a higher mode from a saved setup preference,
a queued job, vague wording, or an earlier conversation.

## Choose and activate a mode through the agent

Use an explicit mode choice in the current request; otherwise read
`profile.applicationPreferences.preferredAutomationMode`. The preference determines
which mode to offer and is not authorization. If it is absent or invalid, offer
Guided.

Before activating Autofill to Review or Campaign to Review, show the owner the mode,
exact jobs, duration, exact sensitive-answer references (or none), and the statement
that every application stops at final review. Require explicit approval of that
summary in the current conversation. Do not treat “go ahead,” setup completion, or a
past approval as sufficient.

After approval, read `store application-authority-status` for its current revision.
Put only this closed request in a private temporary file:

```json
{
  "mode": "autofill_to_review",
  "runId": "current-run-id",
  "jobIds": ["exact-current-job-id"],
  "sensitiveAnswerRefs": [],
  "durationMinutes": 120
}
```

Run:

```bash
node "<plugin-root>/apps/companion/command.mjs" store application-authority-set \
  --input <private-file> --expected-revision <revision>
```

Remove the file immediately and report the returned mode, job count, and expiration without private values. A
revision conflict requires a fresh status read and owner review; never silently retry.
Choosing Guided requires no grant. If a higher mode is already active, an explicit
request to return to Guided uses `application-authority-revoke
--expected-revision <revision>`. Replacing or expanding a higher-mode grant always
requires a new summary and approval.

## Three modes

- **Guided** is the default. Follow the post-readiness, one-use consent flow in [browser.md](browser.md). Confirm uncertain and sensitive answers as that workflow requires.
- **Autofill to Review** is one exact-job grant. It may fill canonical resume facts, upload the run's managed resume, enter currently confirmed answers, repair a cleared field once, and navigate clearly non-final controls. It is consumed only by a successful durable `awaiting_review` handoff.
- **Campaign to Review** is a bounded, sequential grant over the exact jobs shown in the active application run. It performs the same operations one claim at a time. Pause, stop, expiry, revocation, run drift, or canonical-data drift ends unattended work immediately.

All filling modes stop at final review. Final actions require the separate [Submit after approval](submit-after-approval.md) workflow. Login, passwords, account creation, MFA, email verification, provider legal consent, missing or uncertain data, unsupported controls, an unexpected destination, and ambiguity always interrupt unattended automation. A consent interrupt returns to Guided for the live-form approval and control action in [reusable consent intents](consent-intents.md); the timed grant does not authorize that action.

## Action-time evaluation

Read `store application-authority-status` before starting work. Guided uses the normal consent flow. In either higher mode, do not treat the status projection alone as permission to type. After the attempt broker is started, and before each coherent action group or changed page, put exactly this value-free packet in a private temporary file:

```json
{
  "destinationUrl": "https://the-current-visible-origin.example/path",
  "operations": ["fill_canonical_profile", "upload_managed_resume", "fill_confirmed_answer", "navigate_non_final"],
  "answerRefs": [],
  "sensitiveAnswerRefs": [],
  "interrupts": {
    "missingOrUncertainData": false,
    "captcha": false,
    "mfa": false,
    "emailVerification": false,
    "providerLegalConsent": false,
    "unsupportedControls": false,
    "unexpectedDestination": false,
    "ambiguity": false,
    "finalAction": false
  }
}
```

Run `node "<plugin-root>/apps/companion/command.mjs" attempt [--root <resolved-root>] authority-evaluate --input <private-file>`, then remove the file immediately. The broker privately adds the bound canonical job and live claim. Never add a job ID, claim token, applicant value, answer value, path, filename, tab ID, or browser state to this packet.

For a standalone visible application CAPTCHA, first check [owner permission](browser.md#application-captchas). Request only `["solve_captcha"]` with `captcha: true`, all other interrupts false and both answer arrays empty. Keep any actual additional interrupt set and stop. A challenge grant authorizes only that challenge. Recheck the draft and request a fresh evaluation for filling.

Proceed only when the response says `authorized: true`, the returned mode is the expected higher mode, and the operations exactly cover the intended group. A denial or interrupt reverts that action surface to Guided; do not retry it against unseen state. Final-action evaluation must always set `finalAction: true`, must be denied, and must be followed by the visible manual-review handoff—not by activating the control.

Only include a non-sensitive `answerRef` after the current canonical lookup confirms it. Include a sensitive reference in `sensitiveAnswerRefs` only when the active grant names that exact answer revision. A newly supplied or revised sensitive answer requires a new owner grant.

## Campaign driver

Campaign is a local sequential driver, not background submission and not parallel browser work:

1. Read `store application-authority-progress`. Continue only while its mode is `campaign_to_review` and status is `active`.
2. Use only `nextJob`, re-run canonical selection/preflight, and start one broker claim. Never keep two claims or pass a scoped grant as a worker prompt. A delegated worker must acquire that exact job through the broker and evaluate action-time authority itself under [worker delegation](worker-delegation.md).
3. Re-evaluate authority before each action group. Fill and verify through final review, then use the ordinary durable `awaiting_review` handoff. Never activate the final control.
4. On an interrupt, save one value-free `needs_info` handoff and release the claim. Continue to another Ready job only after progress still reports the campaign active. Never wait for the owner while holding a claim.
5. Between jobs, and after every handoff, read progress again. Pause leaves queued work untouched; stop or Guided ends the loop. When no Ready job remains, report counts at review, needing attention, or unavailable and stop.

Campaign ordering is the active run's exact queue order. It does not search for jobs, add jobs, choose another resume, revise facts, create accounts, or submit applications.
