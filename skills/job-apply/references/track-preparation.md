# Scheduled Job Track preparation

Use this route only for `action: preparation` from the installed Store's `track-wake`, and keep its exact Store root. Read [browser and consent](browser.md), [Ashby](ashby.md), and the [filling and handoff procedure](application.md). The scheduled route supports an exact account-free Ashby destination.

Start the existing broker once. Use `run.jobId`, `run.jobRevision`, and `run.id` from the wake:

```bash
node "<plugin-root>/apps/companion/command.mjs" attempt --root "<store-root>" start \
  --id "<job-id>" --expected-revision "<job-revision>" --owner "Scheduled Job Track" --track-run "<track-run-id>"
```

Wait for the confirmed acquisition. If denied, stop and report the Store state. The broker selects the managed resume and binds the current confirmed fact revision. Use only the returned job and managed file and the corresponding canonical resume facts. Do not start a separate application run, activate a normal timed grant, switch to Guided, or acquire another job from this wake.

Open the exact Ashby destination in the supported visible browser. Before every coherent action group and after page or consent changes, use the value-free [authority-evaluate packet](application-automation.md#action-time-evaluation), keeping `sensitiveAnswerRefs` empty. Proceed only on an exact operation grant with `authorized: true` and `mode: autofill_to_review`. Answer lookup and confirmable fact sources are the same as for guided work. A missing or uncertain fact, unavailable upload, [CAPTCHA without a grant](browser.md#application-captchas), consent control, login, unverified destination, or stale authority requires a value-free Needs Attention handoff. Keep the existing draft available for the owner where the browser confirms it can be retained.

When the employer presents an unambiguous cover letter text field, use the approved `attempt.coverLetter.text` from acquisition. Request `paste_cover_letter` with the same action-time packet and proceed only on a grant for that operation. Paste the text as saved and verify the field value against it, including line breaks. Identify the field as `cover-letter` in live readiness observations and mark it complete only after verifying that exact approved text. Keep letter text out of packets and reports. For a required field with no approved letter, a denied grant, or an upload-only or unsupported control, hand off to Needs Attention with `cover_letter` in the value-free `handoffChecklist` and the appropriate browser blocker. Leave an optional field blank when approval or a supported text control is unavailable.

At observed final review, use the ordinary `attempt handoff --status awaiting_review` with current-attempt readiness. The broker releases the claim and records the track outcome. Preserve the same visible application tab using the supported handoff control. Final submission belongs to the owner for this run, even when the workspace has Submit after approval enabled. Report a browser-retention failure separately from the canonical Review outcome.
