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

Verify the intended browser profile even on public forms. In Guided mode, run the [profile check](account-readiness.md#browser-and-profile-check) before selection. In Autofill and Campaign, including scheduled preparation, use the [visible browser checks](browser.md#browser-routing) on the active attempt before entering any data. If the profile is wrong or unknown, keep the draft open, set `ambiguity: true` and hand off the claim as `needs_info`. Use the `browser_handoff` blocker `browser-state-uncertain`. Keep all outstanding steps. Include `sign_in_profile` once if there is room. If the checklist already has 32 steps, keep those 32 and report the profile issue privately to the owner. Never submit a longer checklist. Confirm the claim is released before continuing the queue.

All filling modes stop at final review. Final actions require the separate [Submit after approval](submit-after-approval.md) workflow. Login, passwords, account creation, MFA, email verification, provider legal consent, missing or uncertain data, unsupported controls, an unexpected destination, and ambiguity always interrupt unattended automation. A consent interrupt returns to Guided for the live-form approval and control action in [reusable consent intents](consent-intents.md); the timed grant does not authorize that action.

## Action-time evaluation

During preflight and before each action group, distinguish a later consent choice from a current gate. When independent entry clearly requires no assent, evaluate just that authorized group and leave the choice untouched. If entry itself means agreement, requires a prior decision or has an unclear effect, stop before sharing data. Use the applicable consent or ambiguity interrupt. Never omit an observed interrupt or retry a denial with a flag removed. See [consent timing](consent-intents.md#when-to-stop).

Read `store application-authority-status` before starting work. Guided uses the normal consent flow. In either higher mode, do not treat the status projection alone as permission to type. After the attempt broker is started, and before each coherent action group or changed page, put a value-free packet in a private temporary file. Request only the operations needed for this group. For a group without a saved answer omit `fill_confirmed_answer` as shown here.

```json
{
  "destinationUrl": "https://the-current-visible-origin.example/path",
  "operations": ["fill_canonical_profile", "upload_managed_resume", "navigate_non_final"],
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

In Campaign or scheduled preparation, hand off any challenge to the owner. For a standalone visible application CAPTCHA during single-job Autofill, first check [owner permission](browser.md#application-captchas). Request only `["solve_captcha"]` with `captcha: true`, all other interrupts false and both answer arrays empty. Keep any actual additional interrupt set and stop. A challenge grant authorizes only that challenge. Recheck the draft and request a fresh evaluation for filling.

For those two evaluations, add `challenge` with `state` (`present` at the interruption, `cleared` on the first ordinary fill after confirmed clearance), `draftIntact: true` and `authorityRevision` from the original authorization. Check the exact posting, original tab, text, managed attachment and outstanding questions before each evaluation. Do not substitute a newer revision. If the challenge expired, the outcome is uncertain, another gate remains or any check fails, preserve the draft and hand off. Never replay the action.

After an attempt hands off a manual challenge, wait for the owner to resolve the gate and explicitly choose that job again. In Autofill or Campaign, repeat the same checks and include `cleared` with the current authorization revision for that newly selected attempt. This permits a fresh decision about ordinary filling only. If only Review remains, send the clearance check with `operations: []` and empty answer lists. This authorizes no browser action. Verify readiness and keep the final action manual. Scheduled work must leave the job parked. A pre-acquisition reminder in Notes has no attempt to clear. Repeat the [browser and profile check](account-readiness.md#browser-and-profile-check) and ordinary preflight for that job.

Proceed only when the response says `authorized: true`, the returned mode is the expected higher mode, and the operations exactly cover the intended group. A denial or interrupt reverts that action surface to Guided; do not retry it against unseen state. Final-action evaluation must always set `finalAction: true`, must be denied, and must be followed by the visible manual-review handoff—not by activating the control.

Only include a non-sensitive `answerRef` after the current canonical lookup confirms it. Include a sensitive reference in `sensitiveAnswerRefs` only when the active grant names that exact answer revision. A newly supplied or revised sensitive answer requires a new owner grant.

For a `captcha` denial, check the submitted interrupt flags and the earlier `task activity` for a required CAPTCHA handoff, blocker or `captcha` / `sign_in_captcha` step. A pending challenge can stop a new attempt even when no challenge is visible. Report the unresolved prior step separately from a newly visible challenge. If neither explains the denial, report uncertainty and park. A new window or missing widget never establishes owner resolution or draft continuity.

## Campaign answer check

For an approved HubSpot careers posting at `https://careers.hubspot.com/en/jobs/<number>/<slug>/`, the same page may append exactly `#grnhse_app`. Report the actual visible address including the anchor. Verify the [embedded form identity](greenhouse.md) and recipient separately. The anchor grants no authority for another page, a standalone frame URL or challenge clearance. Never replace a different destination with the approved URL.

In Campaign use the approved posting URL. The same Ashby posting may use its /application page. For a posting at https://careers.kula.ai/<employer>/<number>-<slug>, the Application tab may append exactly /apply/ to that URL. Verify the visible employer, title and posting before each group. A different posting on the same site is an unexpected destination. If a redirect cannot be verified, keep the draft and hand off.

For each saved answer in Campaign, use `fill_confirmed_answer` with exactly one current reference in the appropriate array. Add this `campaignUse` object to the private evaluation packet, replacing the example with the complete visible question, independently observed scope, field class, sensitivity and the current answer revision. Do not include the answer. Remove the packet after evaluation.

```json
{
  "question": "Are you legally authorized to work in the US?",
  "scope": {"country": "US"},
  "fieldClass": "authorization",
  "sensitivity": "high",
  "answerRevision": 1
}
```

Use semantic lookup to locate candidates. Check exact wording first. When an employer asks whether it must sponsor an immigration case now or in future, check the approved US sponsorship reference even if semantic ranking is uncertain. Only the broker can approve a wording equivalent. Never guess between conflicting answers. Keep US-or-Canada eligibility distinct from US-only eligibility. Use the actual work country for sponsorship and include any employer restriction. Require the complete work permit or quantified travel question when those conditions appear. Never reduce “one week per quarter” to occasional travel.

On `campaign_answer_mismatch`, missing authority or ambiguity, preserve the draft and hand off. Never omit the reference to try again. For a cleared challenge recheck with empty operations first, then evaluate each answer separately. Only after authorization reveal that same revision privately, check option polarity, fill, and read back the visible result. Never copy question text into the session or activity log.

## Campaign driver

Use only an existing verified site session or a form that needs no account. Leave login, account creation, verification, MFA and CAPTCHAs to the owner, regardless of saved single-job permissions. Never start a sign-in flow, access a mailbox or solve a challenge for a queue. In a Guided batch before acquisition, [park the unclaimed row](account-readiness.md#park-and-continue) and continue with the next independently approved job. After acquisition use the handoff below. Never change modes to work around an interrupt.

Campaign runs one job at a time in the current session. For this mode defer all owner questions to the end of the pass, including questions that would prompt immediately in Guided. Check availability before entering data. Report an unavailable posting without choosing a replacement. Keep optional unresolved items for Review where allowed.

1. Read `store application-authority-progress`. Continue only while its mode is `campaign_to_review` and status is `active`.
2. Use only `nextJob`, re-run canonical selection/preflight, and start one broker claim. Never keep two claims or pass a scoped grant as a worker prompt. A delegated worker must acquire that exact job through the broker and evaluate action-time authority itself under [worker delegation](worker-delegation.md).
3. Verify the browser profile on this attempt, even for accountless forms. Re-evaluate authority before each action group. Fill and verify through final review, then use the ordinary durable `awaiting_review` handoff. Never activate the final control.
4. On an interrupt, keep the tab, text and attachments intact. Save one [value-free checklist](application.md#durable-to-do-checklist-for-a-needs-attention-handoff) with the `needs_info` handoff. Preserve pending fields and existing steps. For login use a blocker with type `browser_handoff` and code `login-required`. Other manual codes include `account-creation-required`, `mfa-required`, `email-verification-required` and `captcha-required`. Confirm the row now needs attention and the claim is released. On conflict or interruption, reconcile the saved status and claim before any further action. Never wait for the owner while holding a claim.
5. After each handoff or restart, read progress again. Continue immediately with the next Ready job only while the approved campaign is active. Never retry a blocked job until the owner resolves it and chooses to resume. Pause leaves queued work untouched; stop or Guided ends the loop. When no Ready job remains, report counts at review, needing attention, or unavailable and stop.

### One exception review per pass

Use progress counts and existing handoff checklists. If no decisions remain, report results without prompting. Otherwise send one private summary listing drafts at Review, jobs needing attention and unavailable jobs. Show the affected jobs and one action for each open decision. Include optional questions deferred to Review. Group checkboxes by logical question. Combine identical questions only if meaning, acceptable choices, country, timing, sensitivity and permission scope all match. Keep employer-specific answers, new legal decisions, disclosures and manual challenges separate.

Use only the decisions explicitly answered for the named jobs. For example, if two jobs share a travel question and one also needs privacy consent, an answer to travel leaves consent pending. Never treat a partial reply as permission to save answers, resume all jobs or submit. Keep other drafts parked. On explicit reselection verify the draft, current authority and changed answers before continuing. Renew expired or stale grants. Do not continue a paused or revoked campaign.

Campaign ordering is the active run's exact queue order. It does not search for jobs, add jobs, choose another resume, revise facts, create accounts, or submit applications.

## Reusable Guided answers

For an owner-approved Guided application through Review, check [Answer Memory](../../answer-memory/references/answers.md#reusable-guided-permission) before prompting for US work authorization or current or future sponsorship. Only a confirmed, retained, high-sensitivity yes/no answer with exactly US scope and `guidedUseAllowed: true` is eligible. Verify this posting is in the US, the exact employer, live control, full question, options and any nearby qualifications. Stop on uncertainty, a different meaning, a combined question, legal declaration or additional condition. This permission cannot approve a form, remember data, consent, start a scheduled run or submit.

Use the [action-time evaluation](#action-time-evaluation) packet and command above for **one** field. Keep the exact visible destination and all observed interrupt flags. Set `operations` to just `["fill_confirmed_answer"]`, leave `answerRefs` empty and supply just the current key in `sensitiveAnswerRefs`. Add the following field, using the actual current answer and attempt revisions, field class (`authorization` or `sponsorship`) and complete visible question. Only set `formApproved` after verifying separate current-form approval.

```json
"guidedUse": {
  "guidedUseId": "<current guidedUseId>",
  "answerRevision": 2,
  "attemptRevision": 3,
  "scope": {"country": "US"},
  "fieldClass": "authorization",
  "sensitivity": "high",
  "formApproved": true,
  "question": "Are you authorized to work in the US?"
}
```

Require the broker decision to return `authorized: true`, mode `guided`, reasonCode `guided_answer_authorized` and only the requested operation. Privately reveal the same revision, recheck immediately before each action and verify the observed choice afterward. A match needs no additional question to the owner. On denial, change or stale state stop using the grant. Resolve the cause, use separate field-specific approval when appropriate or preserve the draft and hand off Needs info. Never write a value to evidence or the session.
