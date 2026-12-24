# Job Apply workflow map

This is the shared map for the packaged TypeScript workflow. State names in the diagrams describe what the owner or agent can do next; they are not extra Store fields. The Store is authoritative for persisted records and revisions. Companion and the agent command router use that same Store. A browser tab and a search report are not application state.

## Skill relationships

```mermaid
flowchart LR
  AM[Answer Memory<br/>Store routing and private data]
  AS[Application Setup] -->|browser and pacing defaults| Store
  AS -->|optional host-specific task or worker models| Store
  AS -->|optional screening sources chosen by the owner| Store
  AC[Account Setup<br/>redacted sign-in metadata] -->|classified realm configuration| Store
  JP[Job Preferences] -->|saved criteria| JS[Job Search]
  TD[Job Title Discovery<br/>browser evidence and result packet] -->|owner reviews exact titles in Companion| JP
  JS -->|owner selects and confirms queue preview| Jobs[Canonical job resolved in Store]
  SJ[Saved Jobs<br/>read-only canonical list] -->|owner chooses exact ID| Jobs
  JW[Job Workspace<br/>Companion UI] -->|manage and review| Store[(TypeScript Store)]
  JA[Job Apply<br/>extraction or one application] -->|commands and attempt broker| Store
  JA -->|host may launch one filling task or worker| Worker[Filling agent]
  Worker -->|same task and attempt commands| Store
  AM -->|shared Store rules| JP
  AM -->|shared Store rules| AS
  AM -->|shared Store rules| AC
  AM -->|shared Store rules| JS
  AM -->|shared Store rules| JA
  Jobs --> Store
  Direct[User supplies a job link] -->|task intake| Jobs
```

Job Workspace launches the UI; it does not start Job Apply. Job Search, Job
Preferences, Application Setup, and Account Setup are optional for a user who already has a job
link. The nine packaged skills are [Answer Memory](../SKILL.md), [Application
Setup](../../application-setup/SKILL.md), [Account Setup](../../account-setup/SKILL.md), [Job Preferences](../../job-preferences/SKILL.md),
[Job Search](../../job-search/SKILL.md), [Job Title Discovery](../../job-title-discovery/SKILL.md), [Job Workspace](../../job-workspace/SKILL.md),
[Saved Jobs](../../saved-jobs/SKILL.md), and [Job Apply](../../job-apply/SKILL.md).
Worker model IDs are optional, host-specific profile settings for Job Search
source research and one Job Apply filling worker. Title discovery and resume fact
extraction use the active host task model. The host agent launches workers;
Companion and the TypeScript CLI do not dispatch agents. A model choice never
creates an application run or grants browser authority.

## 1. First use, resume facts, and optional screening sources

```mermaid
flowchart LR
  Start[First Store use] --> Init[Store initialized]
  Init --> Import[Managed resume imported]
  Import -->|Companion default or separate agent request| Queue[Scoped extraction requested]
  Import -->|owner opts out| NoRequest[Resume stored without request]
  NoRequest -->|owner requests later| Queue
  Queue -->|Job Apply agent processes exact request| Draft[Draft facts for this resume]
  Queue -->|failure| Failed[Failed request]
  Queue -->|owner cancels| Cancelled[Cancelled request]
  Failed -->|owner retries| Queue
  Cancelled -->|owner creates a new request| Queue
  Queue -->|resume replaced; old request closed stale| StaleRequest[Stale request]
  StaleRequest -->|new request unless owner opts out| Queue
  Draft -->|owner edits| Draft
  Draft -->|owner reviews and confirms exact revision| Confirmed[Confirmed facts]
  Confirmed -->|first-use source choice| Sources[Application Setup offers screening sources]
  Sources -->|owner chooses a source and it is readable| SavedSources[Source saved for approved filling]
  Sources -->|owner skips or cancels LinkedIn sign-in| Continue[Continue with available evidence]
  SavedSources --> Continue
  Confirmed -->|owner edits facts| Draft
  Confirmed -->|resume file replaced| Stale[Prior facts stale]
  Draft -->|resume file replaced| Stale
  Stale -->|new scoped extraction| Queue
```

| Transition | Skill or surface | Persisted evidence and guard |
| --- | --- | --- |
| Initialize and import | Answer Memory commands or Job Workspace → Resumes | Private managed file and `resumes.json` record. Companion queues a scoped request by default unless the owner opts out; after CLI import or replacement the agent makes a separate request unless the owner opted out. Replacement closes an open request as stale. |
| Process request | Job Apply extraction route | Exact requested resume and revision; completion writes a draft to that resume's `resume-facts.json` history. The UI cannot perform extraction. |
| Review and confirm | Job Workspace → Resumes → Facts, or Answer Memory owner-directed command | The owner reviews draft revision N; confirmation appends a distinct, immutable confirmed revision N+1. Job selection uses the confirmed revision. Editing appends a new draft; replacement makes older content-bound facts stale. |
| Offer optional screening sources | [Application Setup](../../application-setup/SKILL.md) after initial résumé fact review | Job Apply reads only sources the owner chooses. It reads LinkedIn in the owner's signed-in browser and saves successful sources privately. If the owner skips or cancels, setup continues with the résumé and any other available sources. |

Legacy applicant-wide profile facts and reusable application answers remain separate. A confirmed fact revision is necessary for the new scoped application route, but does not choose a job or authorize browser work.

## 2. Search and queue jobs

### Discover and approve target titles

```mermaid
flowchart LR
  Facts[Facts / Search preferences] --> Input[Owner enters role interests and constraints]
  Input --> Copy[Copy Codex or Claude invocation]
  Copy --> Research[Job Title Discovery uses visible browser]
  Research -->|observed| Packet[Evidence-backed result packet]
  Research -->|logged out, blocked, unavailable, or empty| Limited[Limitation packet and retry guidance]
  Packet --> Review[Owner edits, selects, and previews exact titles]
  Limited --> Review
  Review -->|confirm exact set| Save[Job Preferences / canonical Store revision-checked save]
  Save --> Search[Job Search reads saved targetTitles]
  Input -->|cancel| NoWrite[No preference write]
  Limited -->|cancel or retry research| NoWrite
  Review -->|cancel or invalid packet| NoWrite
  Save -->|revision conflict| Refresh[Reload and review changed titles]
  Refresh --> Review
```

Companion copies an invocation for the chosen host; it does not launch the skill. The skill reads relevant profile and resume context through Answer Memory and returns a versioned JSON packet. Its research and any source limitation remain separate from saved preferences. The owner can retry or edit suggestions, including when the source is unavailable. A valid packet alone does not save anything. Companion writes only approved `targetTitles` through the canonical profile API at the inspected revision; other preferences and unsaved Facts drafts remain intact. A conflict requires a reload and, if saved titles changed elsewhere, explicit review of the new exact preview before another save. The legacy workspace Target titles field points to this primary Companion flow.

```mermaid
flowchart LR
  Criteria[User request or saved preferences] --> Search[Host researches requested sources]
  Search --> Report[Timestamped search report]
  Report -->|owner selects exact results| Preview[Canonical queue preview]
  Preview -->|owner confirms that preview| Queue[Canonical jobs resolved in Store]
  Preview -->|drift or changed choices| Preview
  Report -->|owner chooses older report entries| Legacy[Legacy report preview]
  Legacy -->|owner confirms exact preview| Queue
  Report -->|no selection| End[Search ends without queue change]
  Queue -->|read-only listing| Saved[Saved Jobs presents exact canonical IDs]
  Direct[User supplies a job link] -->|Job Apply task intake| Queue
```

| Transition | Skill or surface | Persisted evidence and guard |
| --- | --- | --- |
| Save criteria | Job Preferences or Job Workspace → Facts | `profile.preferences` with revision checking; a search can also use request-only criteria without saving them. |
| Search | Job Search | The host combines direct or permitted worker research across saved-title and capability lanes. The timestamped Markdown report records source status and limits; it is not the canonical queue. Missing source data stays visible as unknown. |
| View saved jobs | Saved Jobs | `job-list --status saved` presents active canonical records, with requested field filters applied in memory, without an agent-authored job mutation or browser search. |
| Queue chosen results | Job Search queue intake | Owner confirms the exact `job-upsert-preview`; `job-upsert-commit` uses that input and preview token. Drift requires another preview and confirmation. |
| Import an older search report | Job Search legacy queue intake | Owner selects exact report entries, reviews their `legacy-jobs-preview`, and confirms its token before commit. This is an optional migration path. |
| Enter one supplied URL | Job Apply intake | `task intake` creates, updates, or resolves an existing canonical job before browser work; search is optional. |

## 3. Start and maintain an application run

```mermaid
flowchart LR
  Queue[Canonical job queue] --> Status[Check active application run]
  Status -->|none active| Choice[Agent presents queue, resumes and fact status]
  Choice -->|exact-job request authorizes sole current default, or owner chooses inputs| Run[Active run with locked inputs]
  Status -->|active| Run
  Run -->|add or remove unclaimed jobs| Version[Append queue version]
  Version --> Run
  Run -->|resume or facts become stale| Stop[Stop application work]
  Stop -->|complete run and reconfirm| Choice
  Run -->|queue finished or owner ends it| Complete[Completed run]
```

| Transition | Skill or surface | Persisted evidence and guard |
| --- | --- | --- |
| Start run | Job Apply intake, with review in Job Workspace → Resumes | `application-run-start` records one managed resume, content revision, confirmed fact revision, and initial queue. One exact-job manual-review request may authorize the sole active default resume with current confirmed facts; ambiguous or multiple-resume cases require an explicit choice. Only one run is active. |
| Update queue | Job Apply intake | `application-run-update` replaces the full queue at an exact run revision and appends the new version. It cannot change resume or facts or remove an actively claimed job. |
| End run | Job Apply intake | `application-run-complete` closes the exact active revision. A new resume or fact revision requires a new run and fresh chat confirmation. |

## 4. One job within an application run

```mermaid
flowchart LR
  Run[Active application run] -->|exact job is in current queue| Job[Exact canonical job chosen]
  Job -->|task select passes run-aware preflight| Ready[Ready]
  Ready -->|attempt start acquires exact revision| Claimed[Claimed attempt]
  Claimed -->|open and inspect visible form| Form[Exact form observed]
  Form -->|owner grants bounded fill consent| Filling[Agent fills and verifies]
  Filling -->|missing input or changed inputs| NeedsInfo[Needs Attention; claim released]
  NeedsInfo -->|non-sensitive answer resolved or sensitive live-form reattempt; run inputs current| Ready
  NeedsInfo -->|run inputs stale| Stop[Complete run and reconfirm]
  Filling -->|current-form readiness passes| Review[Awaiting owner review; claim released]
  Review -->|owner submits externally and confirms outcome| Applied[Submission recorded]
  Review -->|requested restart after delivery checks| Claimed
  Claimed -->|lease expires| Expired[Expired same-job claim]
  Expired -->|approved reset after delivery checks| NeedsInfo
  Claimed -->|claimless interruption| Interrupted[Interrupted job needs attention]
  Interrupted -->|owner resolves exact state| NeedsInfo
```

| Transition | Skill or surface | Persisted evidence and guard |
| --- | --- | --- |
| Choose job | Job Apply intake | The exact job must be in the active run's latest queue version. Queue membership can change without changing the run inputs. |
| Select and acquire | Job Apply `task select` then `attempt start` | Preflight and claim recheck the run selection, queue membership, confirmed facts, and managed file; the attempt broker retains claim authority privately. |
| Fill or pause | Job Apply visible browser and `attempt` clients; optionally one owner-requested Codex task or capable worker | Claiming or choosing a model does not authorize entry. Inspect the exact visible form, then obtain bounded fill consent; a new form instance or material scope change needs renewed consent. Progress saves value-free references. `needs_info` releases the claim before waiting for the owner. Only one filling agent owns the visible browser and live claim. |
| Hand off | Job Apply readiness check and `attempt handoff` | A current-form packet must pass Store checks before `awaiting_review`; the agent leaves final submission untouched. |
| Finish | Owner in the external application or top-level Job Apply agent | Personal submission is the default. When enabled, follow [Submit after approval](../../job-apply/references/submit-after-approval.md) for exact owner approval and a portal receipt. Record a personal submission after the owner confirms it. |
| Recover or restart | Job Apply recovery route | An accepted, confirmed non-sensitive pending answer can resolve directly to Ready while the run selection stays current. A sensitive pending answer requires a same-job new attempt and fresh approval at the live control; selecting it Ready does not resolve or approve the old answer. Check history, submission status and the visible portal before recovery. Possible delivery blocks new work on that job. Require explicit owner approval to reset an expired same-job claim. Reset the exact job revision to Needs information and clear the claim. Then follow ordinary selection and acquisition only if delivery checks are clear. A requested restart of an exact reviewed job needs no separate non-submission statement. |

Application question answers live in the separate reusable answer library. Job revisions and queue changes do not require resume reconfirmation. A resume content or fact revision change ends the run before another attempt. An interrupted claim is handled through explicit recovery, never silently replaced.

## Keep the map current

Update the affected diagram and transition row whenever a skill handoff or Store state changes. Check the operative rules in [resume handling](resumes.md), [search queue intake](../../job-search/references/queue.md), [application intake](../../job-apply/references/intake.md), [browser consent](../../job-apply/references/browser.md), [handoff](../../job-apply/references/application.md), and [recovery](../../job-apply/references/recovery.md). These detailed references govern execution; correct this map if it falls out of sync.
