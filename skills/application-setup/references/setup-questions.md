# Setup questions

Use the owner's current message as answers wherever possible. Otherwise ask the
remaining questions together in one concise batch and explain the choices in plain
language.

## Questions and stored values

**Require manual sign-in** (`requireManualSignIn`) defaults to on. Turn it off only at the owner's request to activate approved Authentication choices for Guided applications. Record allowed accounts, Google sign-in, basic profile sharing, job-site creation and Gmail verification separately. Leave unchanged during unrelated setup.

The optional **Allow agent to complete CAPTCHAs** switch (`allowCaptcha`) requires an explicit owner choice. Leave it off by default. Passwords, MFA and identity checks stay with the owner.

1. **Preferred browser (Codex only)** — `preferredBrowser`
   - `codex_browser`: the visible browser built into Codex
   - `chrome`: the owner's visible Chrome session
   - In Claude Code, Chrome is the only supported choice. Save `chrome` without
     presenting an unavailable Codex choice.
2. **Unavailable-browser behavior** — `browserFallback`
   - `ask`: pause and ask before switching browser surfaces
   - `other_supported`: use the other currently supported Codex surface when safe
3. **Page transitions** — `progressionMode`
   - `standard`: after action-time consent, advance through controls that are clearly
     non-final, such as Next, Continue, Save, or Review
   - `guided`: pause for the owner before each page transition
4. **Preferred application mode** — `preferredAutomationMode`
   - `guided`: confirm application actions as the form progresses
   - `autofill_to_review`: offer one exact-job grant to fill a prepared application
     through final review
   - `campaign_to_review`: offer one bounded grant to process selected prepared jobs
     sequentially through final review
5. **Optional screening sources** — “Besides your résumé, which sources may Job
   Apply use to answer factual screening questions? I can read your LinkedIn
   profile in your browser, or use a portfolio, blog, GitHub profile, or career
   document you select.” Explain that the résumé and LinkedIn are the primary
   career-history sources. Other sources add project evidence. Allow any
   supported combination, including résumé only.
   Follow [screening source setup](../../job-apply/references/screening-sources.md#set-up-sources-with-the-owner)
   after the owner chooses. Source choices do not affect basic setup completion.
6. **Optional task models and Codex reasoning effort** — `agentModelPreferences`
   - `codex.search` and `codex.application` propose models for owner-requested,
     top-level local Codex tasks for Job Search and one exact-job Job Apply run.
     `claudeCode.search` selects source research workers and
     `claudeCode.application` selects one exact-job filling worker.
   - Omit or clear a field to use the host's default model at the chosen boundary.
     Ask for these IDs only when the owner wants to configure model defaults; never require them
     to complete ordinary application setup.
   - `codex.searchReasoningEffort` and `codex.applicationReasoningEffort` may be
     `low`, `medium`, or `high`. Omit or clear either for the host default. These
     choices apply to new dedicated tasks, separately from model IDs. Validate
     the resolved model and effort pair against the current Codex host.
   - Job Title Discovery and resume fact extraction run in the active host task;
     no separate model setting applies to them yet.

For an agent-led Codex model or effort change, follow the [Codex model preflight](../../answer-memory/references/agent-model-preferences.md#codex-model-preflight)
before presenting or saving the choice. Check the current host's model list and the
intended task tool's model and effort override support, not just the value format. If unavailable, leave the stored
Codex preference unchanged and offer a supported pair or the host default. A
Codex check cannot validate a Claude Code model. A saved model does not create a
task or change the model or effort of the current task. Companion's settings
cannot inspect either host's live model access; explain that distinction when
helping the owner use Settings.

Describe all three choices and say that every mode stops at final review. A preferred
higher mode controls what the agent offers; it does not authorize filling. At
application time the owner must still approve the exact jobs, expiration, and any
exact sensitive-answer references. Never infer a higher mode from `standard` page
transitions, a queued job, or an earlier conversation.

Do not offer arbitrary browser names. The currently supported Codex choices for this
plugin are the Codex built-in browser and Chrome. A browser explicitly selected in
the owner's current request overrides the saved preference for that application and
does not silently rewrite setup.

## Recurring application decisions

Before asking, inspect the profile, confirmed résumé facts and [saved answers](../../answer-memory/references/answers.md) privately. Offer one skippable group of missing or conflicting choices. Accept partial replies. A skipped question stays unresolved. Never turn a prior application answer into a default. Skip settled topics on subsequent setup unless the owner asks to change them. For example, if the owner names Website, veteran status and travel, and only Website has a saved preference, ask only about veteran status and travel. A missing verified GitHub link prevents filling from it but does not unset the fallback preference.

- Confirm browser preference and intended profile, managed résumé and whether to offer Campaign to Review. Verify the visible profile again on every attempt, even for a public form. Keep sign-in manual for campaigns.
- Ask separately about legal work authorization by country, authorization in the US or Canada if relevant, and sponsorship now or in future including work permits in the intended work country. Record the complete question, applicable country or combined scope and the class `authorization` or `sponsorship` with high sensitivity. Never infer one answer from another.
- Ask about travel to working sessions and offsites in other hub cities for up to one week per quarter (~10%). Retain the precise commitment as a `travel` answer only with permission. Occasional travel carries no such commitment.
- Verify LinkedIn, website and GitHub from confirmed facts. Where no website is known, offer `websiteFallback` as `ask`, `github` where accepted, or `blank` for optional websites. Preserve the original links. For voluntary questions offer `optionalGender`, `optionalRaceEthnicity`, `optionalVeteran` and `optionalDisability` individually with `ask`, `blank`, `decline` or `saved`. Save only explicit choices with user provenance. A blank is different from selecting a decline option.
- Explain how verified experience can support factual drafts. Ask about novel opinions, new commitments and required employer disclosures for each affected application. Never reuse an employer-specific response or consent across employers.

Use Answer Memory for answers and its exact revisions for edits and revocation. Obtain retention separately from use. Do not enable Guided reuse from a Campaign choice. At manual start show the ordered jobs, duration, résumé and current sensitive answers for explicit approval under [application automation](../../job-apply/references/application-automation.md). Recheck changed answers before use and renew authorization when required.

## Persistence

After `profile-inspect`, create a permission-restricted temporary JSON object shaped
like this, including only changed keys. A model choice is separate from application
authority; see [agent model preferences](../../answer-memory/references/agent-model-preferences.md):

```json
{
  "applicationPreferences": {
    "preferredBrowser": "codex_browser",
    "browserFallback": "ask",
    "progressionMode": "standard",
    "preferredAutomationMode": "guided"
  },
  "agentModelPreferences": {
    "codex": { "application": "model-id", "applicationReasoningEffort": "medium" }
  }
}
```

Run:

```bash
node "<plugin-root>/apps/companion/command.mjs" store profile-patch \
  --input <private-setup-patch.json> --expected-revision <revision> --source user
```

Remove the input on success or failure. On a revision conflict, inspect the changed
profile and preserve the owner's unsaved choices; do not blindly retry. Never store
browser state, tab identifiers, credentials, authentication data, or blanket consent.
