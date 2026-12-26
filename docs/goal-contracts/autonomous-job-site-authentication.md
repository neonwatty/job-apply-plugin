# Job application queue with manual authentication

Revision 2 · 2026-12-26 · Supersedes the autonomous sign-in goal and its live account requirements.

Keep preparing the owner's approved queue when one job needs help. Preserve the existing discovery and deduplication workflow. A campaign covers only the exact jobs and answers approved for that run. Use an already signed-in browser or an accountless application. Leave new sign-ins, account creation, email and phone verification, MFA, CAPTCHAs and submission to the owner. Do not change private settings or remove separate single-job preferences.

## Acceptance criteria

| ID | Outcome | Evidence |
| --- | --- | --- |
| AC01 | Queue preparation leaves authentication and challenges to the owner even with saved single-job permissions. | Isolated browser and authority checks show a blocked first job, no authentication actions and no challenge grant. |
| AC02 | Preserve the blocked draft, attachment and outstanding steps. Show a concrete next action in Needs Attention and release the claim. | Check the retained page, Companion and persisted handoff across a restart. Include Guided parking and Campaign handoff. |
| AC03 | Continue to the next approved Ready job in order without a prompt or automatic retry. Stop at verified Review. | A mixed queue through the broker shows the first job blocked, the second at Review, no outstanding claims and no final action. Re-read progress after restart and when exhausted. |
| AC04 | Respect pause, stop, expiry, revocation and changed run or profile. A conflict cannot overwrite newer work. | Authority and handoff tests exercise those boundaries and repeated parking. |
| AC05 | Allow optional reuse of confirmed US work authorization and current or future sponsorship answers in approved Guided applications. | Companion and broker tests cover explicit opt-in, cancellation, reload, revoke, wrong question, scope, stale edits and permanent replacement. Campaign retains its separate exact grants. |
| AC06 | Preserve unrelated answers, profile, employer records, consent, managed resume and submission safeguards. | Isolated Store, migration, redaction, browser and negative final-action checks. |
| AC07 | Ship the reviewed change to the stable channel. | Size, affected, package and deep checks, independent branch review, PR and main CI, release validation, tag, promotion and installed Codex and Claude checks against the release. |

Use fictional jobs, isolated Stores and headless browsers. No live application, owner account, personal data, recurring schedule or submission is part of verification. Keep drafts and user tabs intact. On uncertain state, reconcile before proceeding. Continue independent work only under current authority.

Save a redacted evidence map and a separate independent read-only goal-audit report beside this contract. Identify contract and implementation revisions. Record every ID as met, unmet or unverified. Require all met and a passing verdict for completion. Report any audit gaps and wait for owner direction.
