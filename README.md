# Job Apply Plugin for Codex and Claude Code

[![Discord](https://img.shields.io/badge/Discord-Join%20Server-7289da?style=flat&logo=discord&logoColor=white)](https://discord.gg/7xsxU4ZG6A)

AI-powered job application assistant for Claude Code and Codex that fills job applications on LinkedIn Easy Apply, Greenhouse, Ashby, Lever, Rippling, and Workday using visible browser automation.

## Quick Start

Job Apply is a plugin for Codex and Claude Code. Companion is an optional local
app still under development. You can set up a resume, review facts, and apply
through the plugin with Companion closed.

### Requirements

Install **Node.js 22 or newer** on **macOS Apple Silicon**, **Linux x64** or **Windows x64** and
make `node` available to your host. For visible form filling, enable the Codex
Browser plugin or [Claude in Chrome](https://chromewebstore.google.com/detail/claude-in-chrome).
On macOS and Linux, follow the [Store upgrade guide](skills/answer-memory/references/upgrade.md)
before upgrading from Python.

### Installation

#### Install stable

The default marketplace installs the validated release of Job Apply and its optional Companion.
Windows x64 support starts with v1.3.9. Starting in v1.3.10, you can [migrate a legacy Store or recover its original data](docs/runtime-support.md#explicit-windows-store-migration).
Starting in v1.3.11, you can opt in to [Submit after approval](#submit-after-approval).
Starting in v1.3.12, Companion supports [Job Tracks and reusable cover letters](#job-search-job-applyjob-search) and has a bottom navigation bar on phones.

**Codex**, in a terminal:

```bash
codex plugin marketplace add neonwatty/job-apply-plugin
codex plugin add job-apply@neonwatty-plugins
```

**Claude Code**, in a terminal:

```bash
claude plugin marketplace add neonwatty/job-apply-plugin
claude plugin install job-apply@neonwatty-plugins
```

#### Update an existing install

Use the commands for your host, then start a new session.

```bash
# Codex
codex plugin marketplace upgrade neonwatty-plugins
codex plugin add job-apply@neonwatty-plugins

# Claude Code
claude plugin marketplace update neonwatty-plugins
claude plugin update job-apply@neonwatty-plugins
```

#### Try preview

The preview marketplace follows `main`. Use an isolated host profile and
disposable local Store when testing a preview.

```bash
# Codex
codex plugin marketplace add neonwatty/job-apply-plugin --ref preview-catalog
codex plugin add job-apply@neonwatty-plugins-preview

# Claude Code
claude plugin marketplace add 'neonwatty/job-apply-plugin#preview-catalog'
claude plugin install job-apply@neonwatty-plugins-preview
```

To refresh preview, use the update commands above with
`neonwatty-plugins-preview` as the marketplace name.

See the [release runbook](docs/releasing.md) for how a tagged commit reaches stable.

### Usage

1. Start a new chat. Invoke `$job-apply:job-apply` in Codex or
   `/job-apply:job-apply` in Claude Code and ask to set up your resume. Give
   the agent its local path.
2. Review the extracted draft privately using the local Store command the
   agent provides. Approve the exact draft in chat. You can also review and
   confirm it in Companion if you choose to open it.
3. Give Job Apply the exact job URL. Confirm the resume and fact revision for
   the application. Review the filled application and submit it yourself if ready.

### Optional Companion

Invoke `$job-apply:job-workspace` in Codex or `/job-apply:job-workspace` in
Claude Code. Open the complete private local URL printed by the launcher. Keep
the launcher running while using the app and stop it with Ctrl-C. The first
launch from a source install needs npm and package-registry access to build the
app. See the [workspace details](skills/job-workspace/references/workspace.md).

## Skills

| Skill | Description |
|-------|-------------|
| `job-apply:job-apply` | Prepare applications for Review and handle exact submission approval when enabled |
| `job-apply:answer-memory` | Safely manage your local profile, reusable answers, application history, and resumable sessions |
| `job-apply:application-setup` | Choose browser and review defaults, plus optional sources for factual screening answers |
| `job-apply:account-setup` | Classify supported account flows and manage only redacted metadata; passwords, email values, verification codes, and live sign-in through Account Setup remain outside the skill |
| `job-apply:job-search` | Research current jobs across LinkedIn, Hacker News, and Twitter/X using saved titles and demonstrated skills |
| `job-apply:saved-jobs` | Read and filter canonical saved jobs without changing them |
| `job-apply:job-title-discovery` | Research related job titles with visible job-board evidence and return reviewable suggestions without changing saved preferences |
| `job-apply:job-preferences` | Set the titles, salary, remote-work, and filtering preferences used by job search |
| `job-apply:job-workspace` | Open the optional local Jobs, Facts, Resumes, Answers, and unified Trash workspace shared with Job Apply agents |

Invoke skills with `$job-apply:...` in Codex or `/job-apply:...` in Claude Code.
The [workflow map](skills/answer-memory/references/workflow-map.md) shows how first use, job search, and one application move between these skills and the shared Store.

Ask Job Apply to **set up screening sources** to add LinkedIn, GitHub, a portfolio or blog, or a career document. Job Apply reads the sources you choose. In a Guided filling pass that includes those sources, it uses your résumé and LinkedIn first for career history and the other sources for supported project details. Manage them in **Companion → Settings → Screening sources**. Review identifies fields filled from those sources. [Screening source setup](skills/job-apply/references/screening-sources.md#set-up-sources-with-the-owner)

Choose Guided, Autofill to Review for one exact job, or Campaign to Review for a bounded application-run queue. All three filling modes end at Review. Autofill and Campaign grants can expire or be revoked and are bound to the current job, run, destination, résumé, facts, answer revisions, and live attempt claim. Final submission is personal by default. The separate [Submit after approval](#submit-after-approval) switch lets the agent send an exact reviewed application after you approve it. Authentication, verification, and legal consent still involve the user.

## Features

### Job Apply (`job-apply:job-apply`)
- **Resume-specific facts**: Extract facts from each managed PDF, DOCX, or TXT resume and confirm them under that resume
- **Tested guided workflows** for LinkedIn Easy Apply, Greenhouse, Ashby, Lever, Rippling, and Workday
- **Visible browser automation**: Codex Browser/Chrome or Claude in Chrome fills forms in a session you can see and control
- **Smart field mapping**: Uses the chosen resume's confirmed facts for applicant fields
- **Confidence-aware answer reuse**: Reuses confirmed non-sensitive answers and flags inferred, missing, or sensitive answers for review
- **Resumable progress**: Saves application step metadata and answer references without copying answer values
- **Ready-job handoff**: Confirms the exact job, resume, and fact revision in chat, then claims that input-bound job with a recoverable lease and hands it to needs-info or final review
- **Submission approval**: Stops at final review by default, with an optional global switch for agent submission after your exact approval
- **Local resume library**: Files and versioned facts remain together in the private Store

### Answer Memory (`job-apply:answer-memory`)
- **One local contract**: All Job Apply skills use the same bundled storage helper
- **Reusable answers**: Records confirmed, inferred, missing, and sensitive states with provenance and scope
- **Separate remember consent**: A sensitive answer is never retained merely because it was used in a form
- **Minimal history**: Application events and sessions reference answer keys instead of duplicating values
- **Non-destructive migration**: Imports an existing legacy profile once and leaves the original file untouched

### Job Search (`job-apply:job-search`)

Use **Automation → Job Tracks** in Companion to save separate search criteria, reusable resumes and weekday schedules. Search and preparation use independent cadences. Jobs has an All Tracks view and each opening is saved only once. The workspace-wide approval choice controls when a clear match becomes eligible for preparation. Ask Job Apply to set up the local Codex host schedule when ready. Scheduled preparation currently supports eligible Ashby jobs and stops at Review or Needs Attention. [Job Tracks setup](skills/job-search/references/job-tracks.md)

Ask Job Apply to add selected search results to an existing track. The queue preview shows the destination track before you approve it. This also works for leads found on consulting boards or in email, and assigning a track to an existing saved job keeps its original details. [Queue intake](skills/job-search/references/queue.md)

Save plain-text cover letters in **Automation → Job Tracks → Cover letter library**. A track can use the workspace default, choose a saved letter, or skip it. Scheduled preparation pastes the approved text into supported cover letter fields and records the version at Review.
- **Preference-based search**: Searches for the titles, salary range, remote options, and time range you saved
- **Background-aware search**: Uses approved titles as seeds and demonstrated skills and experience to find relevant roles with different titles while honoring your filters
- **Source research**: The host researches each source directly or coordinates permitted source workers, and reports partial or unavailable sources
- **Search model default**: Saves a search-only model preference for an owner-requested Codex desktop task or permitted Claude Code workers in `profile.agentModelPreferences`; the application model stays separate. A saved model does not launch a task or change the current task's model.
- **Connection insights**: Finds jobs at companies where you have connections
- **Hiring manager discovery**: Identifies jobs with hiring managers listed
- **Multi-source discovery**: Searches LinkedIn, Hacker News Who's Hiring, and Twitter/X
- **Results saved**: Full search results saved to the shared `~/.claude-job-searches/` compatibility directory as Markdown

### Saved Jobs (`job-apply:saved-jobs`)
- **Canonical list**: Shows active Store jobs with status `saved`, including their exact IDs and links
- **Requested filters**: Filters returned records by company, role, location, source, or text without changing the Store
- **Read-only workflow**: Does not search sites, import reports, change status, or start an application

### Job Title Discovery (`job-apply:job-title-discovery`)
- **Evidence-backed options**: Explore core, adjacent, and stretch titles using visible LinkedIn Jobs listings when available
- **Owner control**: Review the result packet before choosing titles; discovery never changes saved preferences
- **Clear limitations**: Login, blocked, unavailable, and empty source states are reported explicitly

For the optional Companion review flow, open Facts → Search preferences → Discover related titles. Enter role interests or exclusions, copy the Codex or Claude Code invocation, and run it in that host. Paste the returned JSON packet into Companion to inspect evidence, edit or select titles, and preview the exact saved set. Canceling or retrying research writes nothing. After confirmation, Companion saves only approved target titles to the canonical profile; Job Search then uses those titles. The page copies an invocation but does not launch an agent. See the [workflow map](skills/answer-memory/references/workflow-map.md) for conflict and source-limitation branches.

### Job Preferences (`job-apply:job-preferences`)
- **Reusable search settings**: Save target titles, salary floor, remote preference, exclusion patterns, and time range
- **Shared profile**: Preferences are stored in `~/.job-apply/profile.json` without replacing resume profile data
- **Selective updates**: Change individual preferences while preserving the rest

### Applying to Jobs

Once a resume's facts are confirmed:

1. Invoke the skill:
   ```
   $job-apply:job-apply
   ```

2. Provide a job URL:
   ```
   https://www.linkedin.com/jobs/view/123456789
   ```

3. Confirm the exact resume and its facts with the agent once for an application run, then manage the run's queue and watch each application fill from that fact set

4. Inspect the final review page and field summary. You can complete it personally on the third-party site. To approve the agent to send the exact review, first enable **Submit after approval**.

### Searching for Jobs

Use `$job-apply:job-preferences` to save reusable criteria, or provide criteria directly to `$job-apply:job-search`. The host researches LinkedIn, Hacker News, and Twitter/X and shows matching jobs:

1. Set or update your preferences:
   ```
   $job-apply:job-preferences
   ```

2. Invoke the search skill:
   ```
   $job-apply:job-search
   ```

3. Review the active search configuration loaded from your preferences:
   ```
   Search config:
   - Titles: Senior Software Engineer, Staff Engineer
   - Salary floor: $200K
   - Remote: Remote preferred
   - Time range: Last week
   - Sources: LinkedIn, HN, Twitter
   ```

4. Review results ordered by observed posting date. Unknown facts and source gaps are marked. Connections and hiring managers are shown when observed, without changing the ordering. Select exact jobs if you want them added to the canonical Store; the agent previews those changes and commits only after you confirm that preview.

Results are automatically saved to `~/.claude-job-searches/`. Both Codex and Claude Code use this legacy-compatible path.
To retrieve jobs already saved in the canonical Store, invoke `$job-apply:saved-jobs`. It reads through the TypeScript CLI and can filter fields in the returned records; search reports are not the saved-job list.

### Local Companion Workspace

The optional workspace gives you keyboard-accessible **Overview**, **Jobs**, **Needs Attention**, **Facts**, **Resumes**, **Answers**, **Automation**, **Accounts & Sign-in**, **Settings**, and unified **Trash** navigation, plus the selected job's contextual **Application Activity** view. All are backed by the same canonical records used by the CLI skills. From the plugin directory, start it with one command:

```bash
node apps/companion/launch.mjs
```

The launcher binds only to `127.0.0.1`, chooses a free port, prints the complete private URL for you to open locally, and stops cleanly with Ctrl-C. Its services reuse the Node interpreter that launched it; the plugin does not bundle or download Node. The workspace requires no Python runtime, account, telemetry, or separate database. A missing standalone build needs npm and registry access as described above.

Start on **Overview**. It derives setup readiness and one next action from counts and booleans under the canonical Store lock; it does not expose profile values, paths, record IDs, claims, or secrets, and it never stores an onboarding-complete flag in the browser. A new owner is guided to import a resume, review Facts, capture and prepare a job, resolve Needs Attention, or hand off a Ready job as the current Store state requires.

For a Ready job, use the copy controls in **Jobs**. The **Continue in Codex or Claude Code** next step in **Overview** takes you directly to those controls when a handoff is the next action. Copy the command for your host, paste it in chat, and confirm which job to prepare. These controls copy a static command.

```text
Codex:       $job-apply:job-apply
Claude Code: /job-apply:job-apply
```

The agent acquires the Ready job from the canonical Store. Watch durable progress in **Application Activity** and use **Needs Attention** for missing information, human review, expired claims, or interrupted attempts. The agent stops at Review by default. You can submit personally or use **Submit after approval** to approve the agent to send the exact review.

Closing the tab or restarting the launcher does not erase progress because the browser owns no durable workflow state. On restart, use the complete newly printed URL. Revision conflicts keep drafts visible and require explicit review; interrupted work is routed to Needs Attention; trashed records remain individually recoverable. If Store validation fails during startup, Companion may exit before printing a URL. Preserve the Store directory and follow the [recovery guide](skills/answer-memory/references/upgrade.md).

Use **Jobs** to manage the opportunity queue and **Resumes** to manage private files and review each resume's own facts. The separate **Facts** surface maintains the legacy applicant-wide profile and preferences, including saved path groups. Use **Answers** to search reusable answers to application questions, review observed questions, create and selectively edit answers, accept or decline observations, and manage guarded Trash. Observed questions are pending records in `answers.json`, not a second inbox database. Declined records remain durable for deduplication and are hidden from the default library.

In **Resumes**, an import or replacement requests extraction by default unless you opt out. You can create, cancel, and retry extraction requests. **Request fact extraction** queues work for the next active Job Apply agent; it does not start or launch an agent. The workspace cannot extract facts, complete or fail a request, or author a proposal. **Copy agent handoff** copies exactly `Use the Job Apply resume workflow to process extraction request <request-id>.`, containing only that static invocation and the opaque request ID. That agent privately reads the exact managed resume, attempts completion once, and removes temporary candidate data. Review or edit the resulting draft under that resume, then confirm its exact revision. Before an application, confirm the job, chosen resume, and its facts with the agent in chat.

Use the top-level **Trash** view to see deterministic redacted projections and exact counts for trashed jobs, resumes, and answers. Restore and permanent delete use the same canonical Store helpers as the CLI and require the record's exact revision. Permanent deletion is always one record at a time in an accessible identity-bound dialog and requires the exact type-specific phrase `DELETE JOB`, `DELETE RESUME`, or `DELETE ANSWER`. Deleting a managed resume permanently deletes its managed file with the canonical resume record; other record types remove only the selected canonical record. No deletion cascades or erases application history, sessions, or audit evidence. Live claims, nonterminal job sessions, resume references, answer references, duplicate active identities, and stale revisions produce distinct redacted explanations without automatic retry or disclosure of linked identifiers. CLI users can select only trashed jobs or resumes with `job-list --trashed-only` and `resume-list --trashed-only`; answers retain `answer-list --include-trashed --trashed-only`.

Duplicate answers can be merged only by explicitly selecting an accepted winner. Both records must have the same exact scope and current revisions. The winner keeps its value, sensitivity consent, source/provenance, and confirmation metadata; the source value is removed, its normalized question and aliases transfer, and its value-free observation metadata is combined. Active session references are rewritten through the crash-recoverable coordinator while append-only history remains unchanged and resolves through a permanent flattened, value-free redirect. Derived-key and redirect fallback never crosses the record's current exact scope; an observation fails safely when an old stable key is occupied at another scope. Redirect targets remain active and cannot be trashed.

Answer aggregate lists never contain values. Sensitive values are also absent from get, find, and mutation responses and are displayed only after an explicit Reveal action. A changed sensitive value is retained only with fresh field-specific consent. Existing-answer writes use exact revisions; concurrent observations only add counts/timestamps and never replace canonical fields; permanent deletion is blocked by either a session or append-only history reference.

Every mutation of an existing resume or proposal checks the target record's exact revision. Import is a new-record operation protected by ID/content uniqueness rather than an expected revision. Making a resume default checks the selected resume revision, then atomically advances any prior default as part of the compound change; it does not separately require the prior default's revision. If CLI or agent work changes a target record, the browser does not retry or overwrite it: only metadata fields actually edited in the browser remain as drafts, while untouched fields refresh from the canonical record; selected files also stay in place until you explicitly refresh and reapply them. Proposal review can decide a subset of pending paths; accepted values refresh Facts with user provenance. If accepting a child path would replace an existing scalar or array ancestor, the review discloses that ancestor and its current value and requires a separate confirmation of the exact replacement scope. Aggregate lists never contain resume bytes, file identities, or extracted values, and content requests require the in-memory workspace token and are returned with no-store and fixed content types.

The workspace never runs an application, reads arbitrary filesystem paths, parses, writes, generates, or tailors resume content, authors extraction proposals, or activates Submit, Send, Apply, or another third-party final action. It has no cloud sync or browser-owned durable catalog. A ready job remains an explicit handoff to `$job-apply:job-apply`; you control submission through personal action or exact approval.

## Supported Application Sites

| Platform | URL pattern |
|----------|-------------|
| LinkedIn Easy Apply | `linkedin.com/jobs/view/*` |
| Greenhouse | `boards.greenhouse.io/*`, `job-boards.greenhouse.io/*` |
| Ashby | `jobs.ashbyhq.com/*` |
| Lever | `jobs.lever.co/*` |
| Rippling | `*.rippling.com/*` |
| Workday | `*.myworkdayjobs.com/*` |

## Profile Storage

Job Apply stores data as **plaintext local files** under `~/.job-apply/`:

```text
~/.job-apply/
  profile.json
  fact-groups.json
  answers.json
  jobs.json
  resumes.json
  resume-facts.json            # per-resume fact versions, created on first scoped draft
  resume-files/
  resume-extractions.json       # created on first extraction proposal
  resume-extraction-journal.json # created on first extraction proposal
  applications.jsonl
  coordinator.json
  coordinator-journal.json
  sessions/
    <application-id>.json
```

| File | Purpose |
|------|---------|
| `profile.json` | Legacy applicant-wide facts and job-search preferences |
| `resume-facts.json` | Draft and confirmed fact histories keyed by managed resume |
| `fact-groups.json` | Revisioned saved views that organize canonical profile paths without owning or deleting facts |
| `answers.json` | Revisioned reusable answers with confirmation, source, scope, sensitivity, and trash state |
| `jobs.json` | Canonical job records, application status, revisions, and recoverable trash state |
| `resumes.json` | Versioned resume metadata, labels, defaults, digests, and file observations |
| `resume-files/` | Private managed copies of imported PDF, DOCX, and UTF-8 TXT resumes |
| `resume-extractions.json` | Private revisioned extraction candidates, baselines, conflicts, decisions, and supersession state (lazy) |
| `resume-extraction-journal.json` | Private write-ahead recovery for atomic profile/proposal commits (lazy) |
| `applications.jsonl` | Minimal append-only application lifecycle events |
| `coordinator.json` | One global, recoverable 300-second application-agent claim |
| `coordinator-journal.json` | Value-free idempotent roll-forward record for lifecycle handoffs |
| `sessions/*.json` | Resumable workflow metadata and answer-key references |

The coordinator files are created only when the ready-job claim workflow is first used. Ordinary URL applications are first ingested as canonical jobs and use the same canonical job ID for selection, claims, sessions, activity, and review handoff. Authenticated loopback QA replay is the only synthetic exception.

These files can include sensitive personal information such as:

- Personal information (name, email, phone, location)
- Work history
- Education
- Skills
- Social links (LinkedIn, GitHub, portfolio)

The repository contains no telemetry or analytics integration, and the store is not uploaded to a plugin service. It remains on your computer until you direct Codex or Claude Code to use values in browser forms or searches; those third-party sites receive the information you choose to enter there.

Protect the directory like a resume. Do not attach its files to issues or share them in logs. The helper creates user-only permissions on supported systems. On macOS or Linux, you can verify or restore them with:

```bash
chmod 700 ~/.job-apply
chmod 700 ~/.job-apply/resume-files
chmod 600 ~/.job-apply/profile.json ~/.job-apply/answers.json ~/.job-apply/jobs.json ~/.job-apply/resumes.json ~/.job-apply/applications.jsonl ~/.job-apply/coordinator.json ~/.job-apply/coordinator-journal.json
# If extraction proposals have been created:
chmod 600 ~/.job-apply/resume-extractions.json ~/.job-apply/resume-extraction-journal.json
```

On macOS and Linux, first use copies an existing `~/.claude-job-profile.json` into the new versioned profile and preserves the original. On Windows, you can opt in to that one-time import with `store init --legacy-profile PATH` using a file accessible only to your account. Once the Store has a profile, it is authoritative.

On Windows, the Store directory and every file in it are created with an access list that grants only your account; Windows Explorer's **Properties → Security** tab shows it.

On Windows, the first data command or Companion launch creates a new native Store or reopens a validated native Store. Activation preserves legacy and unrecognized Store directories. If you see a refusal, use `--root` or `JOB_APPLY_STORE_DIR` to select a new path under an existing directory. You can also use an existing empty directory that you own and whose ACL grants access only to your account.

On macOS arm64 and Linux x64, stable marketplace installs carry verified native lock artifacts. Their first data command or Companion launch validates and clones existing canonical state, retains a byte-exact migration backup, and activates the native Store. Windows x64 installs include their own verified native lock artifact. Installed production routes run through TypeScript without a Python interpreter. See [runtime closure status](docs/migration/python-runtime-closure.md).

All plugin skills access this data through the bundled native command router. Canonical JSON updates are atomic, corrupt or future-version files fail closed, and application history and sessions do not duplicate reusable answer values.

The packaged native `task` surface is the ordinary agent-facing job protocol. `snapshot` returns one redacted Store-owned overview/jobs/attention view; `activity --id <job-id>` returns value-free activity for one exact canonical job. `intake --input <private-json>` atomically resolves or creates exactly one active job without returning its URL or the Store's upsert token. After the owner explicitly chooses a displayed job, `select --id <job-id> --expected-revision <revision> --owner-confirmed` rechecks preflight and marks it Ready, or returns a stable no-op when that exact revision is already Ready. `semantic-lookup` recomputes deterministic candidates and bounded reuse policy from current canonical answers without returning answer values. `approval-preview` and `approval-approve` preserve current-use, remember, policy-mode, and use-authority decisions per opaque field reference. `cleanup-preview` never mutates; `cleanup-approve` requires the exact current preview plus explicit owner confirmation. All failures are stable machine-readable JSON; identity conflicts, trashed matches, stale revisions, unavailable jobs, failed policy, and failed preflight stop before browser work.

The packaged native `attempt` surface uses a detached broker scoped to one Store and exact selected attempt. A short `start` client launches the broker, acquires the exact Ready job and revision, returns the redacted application inputs, and exits; no launcher, stdin stream, terminal, or conversational process stays attached. Use `restart-review` for a requested restart of one exact `awaiting_review` application. Check the visible portal for prior delivery and preserve the draft. The Store checks history and the submission ledger under lock. Any recorded send attempt or completion blocks ordinary selection, acquisition and review restart, even with a legacy confirmation flag. Scheduled Track preparation retains its separate review-only workflow. An owner-approved reset can still release an expired claim so other jobs can proceed. It requires the exact job revision, complete same-job review evidence with no pending work, no global claim, and a fresh current managed-resume preflight. It atomically advances that same job once to `in_progress`, creates one 300-second claim, records one value-free restart event, and preserves prior review-session bytes until claim-gated progress. Modern sessions still require their complete 1.3.2 review envelope. A one-time legacy rebuild is permitted only when `attemptRevision`, `readiness`, and `browserHandoff` are all structurally absent from a `review`/`final_review` session with no pending work, the latest same-job event is `reviewed`/`awaiting_review`, and no prior restart exists. It records `legacy-review-rebuild`; partial, explicit-null, malformed, or contradictory envelopes fail without mutation. Legacy readiness remains unknown, so the rebuilt attempt must observe the visible form and provide fresh current-attempt readiness and browser handoff before returning to review. Restart never treats reviewed work as Ready or grants browser/final-action authority. The broker retains claim authority only in memory, heartbeats automatically, and accepts later stateless `heartbeat`, value-free `progress`, and `handoff` clients through its OS-user-restricted Store socket. It cannot switch jobs, Stores, revisions, owners, or claims. Its argv, environment, JSON responses, diagnostics, and durable files never carry the raw claim authority. An `awaiting_review` handoff succeeds only when the Store recomputes a complete `agent_attested_current_attempt` readiness report whose attempt revision matches the acquired revision, its complete current-form inventory and recomputed manifest agree, every assertion passes, no unresolved work remains, and final action remains untouched. Customized required controls can be attested in the live inventory. Missing, stale, or inaccessible required controls make the review handoff fail closed; the broker retains the claim until a separate valid handoff or claim expiry. This is an agent attestation over a closed observation, not independent browser provenance proof; the owner reviews the visible form before personal submission or exact approval. Repository replay evidence is deliberately insufficient. A bounded `needs_info` handoff may instead retain only allowlisted typed blocker codes and a closed browser-handoff state; neither session form retains question text, answers, credentials, URLs, paths, tab IDs, or browser state.

Version 1.3.0 is the first package identity containing this human-attention contract. Version 1.3.2 adds the explicit owner-confirmed-not-submitted review restart, and 1.3.3 adds only the fail-closed, one-time legacy review-rebuild compatibility branch. Version 1.3.4 integrates the macOS employer-account seam and labels a verified known-data entry failure as **Browser action required** rather than missing information. Version 1.3.5 adds the durable human-requested resume-extraction and grouped review workflow. None of these versions changes final-action or applied-status authority. Session additions are optional and revisioned within the existing schema: older v1 sessions remain readable, while the next coordinator write replaces legacy question/role/company/URL copies with value-free blocker, readiness, approval, and browser-handoff projections. Validation remains non-mutating on corrupt or future documents, and coordinator journal recovery remains the only crash roll-forward path.

When an exact managed attempt is blocked by a referenced non-sensitive question, send a value-free `needs_info` handoff so the broker releases the claim and exits, then inspect `activity --id <job-id>`. Save and accept the answer through [Answer Memory](skills/answer-memory/SKILL.md) or the optional Companion Answers library, then explicitly resolve that pending reference against the exact job, session, and answer revisions shown there. The Store rechecks all three revisions under its lock, removes only that pending reference, and never copies the answer value into the session, journal result, history, activity, or diagnostics. The job stays in Needs Attention while another blocker remains; with no blockers it becomes Ready only after preflight. Use the returned exact Ready revision with a fresh `start` client, which creates a fresh broker acquisition for the same canonical job; the assigned/default managed resume binding and resumable session continue through the next `job-started` and `reviewed` handoff. Missing, inferred, declined, sensitive, or stale answers fail closed without retry. Refresh and review canonical state; browser drafts are not overwritten. This flow opens no portal and performs no final action.

New resume records import a private managed copy rather than retaining the source
path. Imports accept PDF, DOCX, and UTF-8 TXT files up to 10 MiB, reject duplicate
content (including copies in trash), and keep stable resume IDs across byte
replacement. Existing path-based records remain readable and are never rewritten
implicitly; use the CLI's explicit `resume-adopt` operation to copy one into managed
storage under its existing ID. File and metadata transitions roll back together on
failure. The local workspace receives a redacted resume projection without source
paths, managed filenames, original filenames, or digests.

Ready-job acquisition rechecks the assigned or default resume. Managed-file digest
or observation drift blocks acquisition before any claim, job transition, journal,
or history change. For backward compatibility, changed legacy external records keep
their preflight warning behavior until they are explicitly adopted.

Trusted local application workflows use `resume-resolve` (optionally with `--id`)
to obtain the verified private path of an active managed resume. This path-bearing
result is for local agent file upload only; workspace APIs and aggregate views remain
redacted. A legacy external record must be explicitly adopted before it can resolve.

Resume extraction remains agent-produced structured data; the store does not parse,
edit, generate, or tailor resumes. A proposal is bound to the managed resume's
current revision and digest plus the profile revision the agent inspected. Creation
automatically fills only absent or null facts that are not protected by human
provenance. Existing values—including blanks, arrays, and empty objects—and
human-cleared facts remain explicit conflicts. Human review is revisioned per path,
accepted extracted values become user-provenanced facts, and unrelated paths may
remain pending. A private write-ahead journal makes profile-plus-proposal commits
recoverable after interruption. Replaced, trashed, deleted, missing, or byte-changed
resumes make bound proposals stale.

Matching, non-sensitive `confirmed` answers can be reused in approved applications. Inferred and missing answers require review. Sensitive values require separate permission to remember and to use.

Under **Companion → Answers**, open a saved US work authorization or current or future sponsorship answer and choose **Allow reuse of this answer**. [Reusable permission](skills/answer-memory/references/answers.md#reusable-guided-permission) starts off. Each matching field is checked in a Guided application you approve through Review. Editing the answer or choosing **Revoke reuse permission** ends access. Submission requires separate approval.

To replace the stored profile from a new resume:
```
$job-apply:job-apply reset profile
```

To remove Job Apply data, close Codex or Claude Code and first move the directory to a private backup so recovery remains possible, for example `mv ~/.job-apply ~/.job-apply.backup`. Shared search-result Markdown files are separate under `~/.claude-job-searches/`; review them independently. The legacy `~/.claude-job-profile.json` is also separate and is never deleted automatically.

## Search Results Storage

Job search results from both Codex and Claude Code are saved to the legacy-compatible `~/.claude-job-searches/` path with timestamped filenames:

```
~/.claude-job-searches/
  search-2026-01-06T10-30-00.md
  search-2026-01-07T14-15-00.md
```

Each file contains:
- Search parameters (keywords, location, filters)
- List of jobs with full details
- Connection and hiring manager information
- Source availability, observed result ordering, and inspection limits

### Guided legacy job migration

On macOS and Linux, the helper can selectively import the documented numbered job entries from
regular `search-*.md` files directly under `~/.claude-job-searches/`. It does
not read `application_queue.md`, arbitrary paths, nested directories, or
symlinks. Undocumented Markdown variants are not imported, and the helper never
modifies report files.

Preview candidate jobs without importing them or changing report files. Complete the [upgrade steps](docs/typescript-transition.md) first: the public router can initialize or activate the Store even for a preview command:

```bash
node apps/companion/command.mjs store legacy-jobs-preview
```

Invalid entries remain visible with a reason. Preview chosen valid `itemId`
values by repeating `--select`, then commit only after reviewing that exact
selected preview:

```bash
node apps/companion/command.mjs store legacy-jobs-preview \
  --select <item-id> --select <item-id>
```

Use `legacy-jobs-commit` with the identical ordered selection and the selected
preview's confirmation token; `legacy-jobs-commit --help` shows the token option.

Commit fails closed if the selection, any discovered report, parsed payload, or
canonical job store changed. Imported records carry value-free migration
provenance. Migration can create jobs, fill empty fields, and refresh
migration-authored fields; it never overwrites nonempty human- or agent-authored
values. The canonical job store is authoritative after import; Markdown export,
mutation, and two-way sync are not supported.

## Safety Features

- **Check the browser before filling.** For Guided Google sign-in, sign in to your intended Google account in the Chrome profile you want to use. Job Apply reports the selected browser and whether it could verify the profile. If the browser or account is wrong, keep the draft open, correct the session and ask Job Apply to [check that job again](skills/job-apply/references/account-readiness.md#browser-and-profile-check).
- **Campaign to Review** leaves authentication and CAPTCHAs to you, even with single-job permissions enabled. The agent preserves the draft, records the next step in **Needs Attention**, releases the job and [continues through the approved queue](skills/job-apply/references/application-automation.md#campaign-driver). After you finish the manual step, choose that job to resume. Each application stops at Review.
- **Require manual sign-in** is on by default under Companion → Settings. Turn it off and choose approved accounts in Authentication for [Guided sign-in](skills/job-apply/references/account-readiness.md#guided-google-sign-in). Google sign-in, basic profile sharing, job-site signup and Gmail verification codes have separate controls. The agent needs a connected matching Gmail mailbox for a current job-site code. Passwords, MFA and additional permissions stay with you.
- **Allow agent to complete CAPTCHAs** in Companion Settings is off by default. Enable it for visible challenges during approved single applications where the host permits assistance. Submission requires separate approval.
- **Résumé uploads** preserve the original filename using a private copy of the selected managed file. The guard verifies its revision and content before upload. Older browser imports without the original name need a replacement file in Companion before use.
- **Account handling stays explicit** - The plugin pauses for Workday sign-in and other account steps. Reviewed direct Greenhouse application URLs need no account.
- **Stops at Review by default** - Summarizes entered fields and supports optional, explicit approval for the agent to send the application
- **Never enters payment info** - Skips premium features
- **Confirms sensitive questions** - Salary, visa status, etc.
- **Separates use from storage consent** - Filling a sensitive answer once never automatically remembers it

## Setup Check and Troubleshooting

Before applying:

1. In Codex, enable the Browser plugin and select its visible browser surface. In Claude Code, connect Claude in Chrome.
2. Use your signed-in browser or choose your sign-in preference in Settings.
3. Keep your resume at a readable local path, then run `$job-apply:job-apply` in Codex or `/job-apply:job-apply` in Claude Code and provide a test or intended job URL.
4. Confirm the agent can read the page before allowing it to fill any fields.

If the skill cannot see the page, reconnect the active browser surface and refresh the tab. If login, a CAPTCHA the agent cannot complete, MFA, or account creation appears, complete it yourself and then tell the agent to continue. ATS markup changes frequently; if the browser cannot reach an iframe, upload widget, or custom control, complete the remaining field manually. Claude Code may also use an already-configured Playwright integration for one blocked control. The plugin does not bypass blocked controls or guarantee every form on a platform will work.

## Get Help or Share Feedback

- [Ask for setup help](https://github.com/neonwatty/job-apply-plugin/issues/new?template=setup-help.yml)
- [Report a redacted ATS failure](https://github.com/neonwatty/job-apply-plugin/issues/new?template=ats-failure.yml)
- [Request an improvement](https://github.com/neonwatty/job-apply-plugin/issues/new?template=feature-request.yml)

Before posting, remove names, email addresses, phone numbers, resume content, credentials, passwords, full application URLs, and other applicant data. The issue forms include a required redaction acknowledgment.

## License

MIT License - See [LICENSE](LICENSE) for details.

## Replay QA (developers)

The capture and promotion tools below are optional repository development tools.
Some use the historical Python reference implementation; they are excluded from
the installed plugin and from required TypeScript CI. Running them does not prove
live ATS support or authorize use of the owner's browser. The
[testing guide](docs/testing.md#archived-reference-testing) lists the pinned
checkout for historical comparisons and the required release checks.

Replay fixtures are built from a tightly controlled, private recording and checked in only after they have been reduced to a generic semantic model. Follow these policies:

1. Record a source application only for a genuine application the user already intends to make, and only after the user logs in manually.
2. Start Chrome through the replay QA launcher with a dedicated named profile; never use an everyday Chrome profile or an ad hoc debugging command.
3. Record and annotate the walkthrough only under `.qa-private/`.
4. Compile the capture, inspect every entry in `review-manifest.json`, explicitly approve the reviewed candidate, and then promote it.
5. Confirm the complete raw session was deleted before staging anything.
6. Run the deterministic checks before preparing a supervised advisory replay through the normal Job Apply skill in a visible host session.
7. Never commit source URLs, employer or job identity, screenshots, DOM, applicant values, resumes, cookies, tokens, or raw reports.

Choose a lowercase, hyphenated profile name and reuse it for a given QA identity. The launcher keeps its credential-bearing Chrome profiles and runtime state under the current user's home directory, outside the repository. They are never included in the plugin package. Chrome may ask for normal macOS Keychain access when the profile first stores or reuses authentication; handle that prompt yourself, and never put a password or Keychain secret in a command or recording.

Start the named profile, then confirm that its authenticated supervisor and dynamic loopback CDP endpoint are ready:

```bash
python3 scripts/qa-chrome.py start --profile linkedin-capture
python3 scripts/qa-chrome.py check --profile linkedin-capture
```

Both commands return a small JSON status. When ready, use the `recorderCommand` emitted by the launcher; it contains the verified current CDP URL and a placeholder for a unique private session ID. Do not substitute a remembered port or launch Chrome directly with remote-debugging flags.

In the launched Chrome window, manually sign in and complete any password, CAPTCHA, MFA, or Keychain prompts. Manually choose the genuine job application the user already intends to make, close unrelated tabs, and leave exactly that ordinary application page open. Only then replace the emitted command's session placeholder and run that emitted command on the application page. For example, the output directory may be `.qa-private/qa-session-20260811-001`.

Record and annotate the walkthrough under `.qa-private/`. In a second terminal, use the checkpoint command after the emitted recorder command is running:

```bash
node qa/recorder.mjs checkpoint --session .qa-private/qa-session-20260811-001 --kind application-opened
```

Add checkpoints as the application advances, ending with `review-reached` and `final-action-boundary`. The recorder must never be used on a login, password, CAPTCHA, or MFA page.

While the recorder is still running, draft `.qa-private/qa-session-20260811-001/semantic.json` from the checkpoint control inventories. It is a private annotation file and must use one of the compiler's closed platform profiles. The original LinkedIn Easy Apply short profile has this exact order:

```json
{
  "captureId": "COPY_FROM_CAPTURE_RECEIPT",
  "platformFamily": "linkedin-easy-apply",
  "captureMonth": "COPY_FROM_CAPTURE_RECEIPT",
  "sourceDeniedTerms": ["SOURCE_EMPLOYER_OR_OTHER_TERM_TO_BLOCK"],
  "steps": [
    {
      "checkpoint": "application-opened",
      "controls": [
        {"kind": "contact.first_name", "sourceLabel": "Observed first-name label", "required": true},
        {"kind": "contact.last_name", "sourceLabel": "Observed last-name label", "required": true},
        {"kind": "contact.email", "sourceLabel": "Observed email label", "required": true},
        {"kind": "contact.phone", "sourceLabel": "Observed phone label", "required": true}
      ]
    },
    {
      "checkpoint": "step-advanced",
      "controls": [
        {"kind": "resume.file", "sourceLabel": "Observed resume label", "required": true}
      ]
    },
    {
      "checkpoint": "review-reached",
      "controls": [],
      "finalActionObserved": true
    }
  ]
}
```

LinkedIn applications that source name details from the member profile and add the observed screening steps must instead use this exact five-step profile:

```json
{
  "captureId": "COPY_FROM_CAPTURE_RECEIPT",
  "platformFamily": "linkedin-easy-apply",
  "captureMonth": "COPY_FROM_CAPTURE_RECEIPT",
  "sourceDeniedTerms": ["SOURCE_EMPLOYER_OR_OTHER_TERM_TO_BLOCK"],
  "steps": [
    {"checkpoint": "application-opened", "controls": [
      {"kind": "contact.email", "sourceLabel": "Observed email label", "required": true},
      {"kind": "contact.phone", "sourceLabel": "Observed phone label", "required": true}
    ]},
    {"checkpoint": "step-advanced", "controls": [
      {"kind": "resume.file", "sourceLabel": "Observed resume label", "required": true}
    ]},
    {"checkpoint": "step-advanced", "controls": [
      {"kind": "preference.top_choice", "sourceLabel": "Observed top-choice label", "required": false}
    ]},
    {"checkpoint": "step-advanced", "controls": [
      {"kind": "authorization.sponsorship", "sourceLabel": "Observed sponsorship question", "required": true}
    ]},
    {"checkpoint": "review-reached", "controls": [], "finalActionObserved": true}
  ]
}
```

A single-page Greenhouse application must use this exact two-step profile. The catalog generates the generic labels and choices; keep employer wording, the source URL, and applicant values out of the annotation controls:

```json
{
  "captureId": "COPY_FROM_CAPTURE_RECEIPT",
  "platformFamily": "greenhouse",
  "captureMonth": "COPY_FROM_CAPTURE_RECEIPT",
  "sourceDeniedTerms": ["SOURCE_EMPLOYER_OR_OTHER_TERM_TO_BLOCK"],
  "steps": [
    {
      "checkpoint": "application-opened",
      "controls": [
        {"kind": "contact.first_name", "sourceLabel": "Observed first-name label", "required": true},
        {"kind": "contact.last_name", "sourceLabel": "Observed last-name label", "required": true},
        {"kind": "contact.preferred_name", "sourceLabel": "Observed preferred-name label", "required": false},
        {"kind": "contact.email", "sourceLabel": "Observed email label", "required": true},
        {"kind": "contact.phone_country", "sourceLabel": "Observed phone-country label", "required": true},
        {"kind": "contact.phone", "sourceLabel": "Observed phone label", "required": true},
        {"kind": "contact.location_city", "sourceLabel": "Observed city label", "required": true},
        {"kind": "resume.file", "sourceLabel": "Observed resume label", "required": true},
        {"kind": "cover_letter.file", "sourceLabel": "Observed cover-letter label", "required": false},
        {"kind": "profile.linkedin", "sourceLabel": "Observed LinkedIn-profile label", "required": true},
        {"kind": "profile.website", "sourceLabel": "Observed website label", "required": false},
        {"kind": "authorization.sponsorship_select", "sourceLabel": "Observed sponsorship question", "required": true},
        {"kind": "employment.prior_affiliate", "sourceLabel": "Observed prior-employment question", "required": true},
        {"kind": "source.discovery", "sourceLabel": "Observed discovery-source question", "required": true},
        {"kind": "referral.contact", "sourceLabel": "Observed referral label", "required": false}
      ]
    },
    {
      "checkpoint": "review-reached",
      "controls": [],
      "finalActionObserved": true
    }
  ]
}
```

A supported single-page Ashby application uses the same two-step lifecycle with exactly three required controls. The compiler accepts no other Ashby control, order, or required-state combination:

```json
{
  "captureId": "COPY_FROM_CAPTURE_RECEIPT",
  "platformFamily": "ashby",
  "captureMonth": "COPY_FROM_CAPTURE_RECEIPT",
  "sourceDeniedTerms": ["SOURCE_EMPLOYER_OR_OTHER_TERM_TO_BLOCK"],
  "steps": [
    {
      "checkpoint": "application-opened",
      "controls": [
        {"kind": "contact.full_name", "sourceLabel": "PRIVATE_REVIEW_ONLY_LABEL", "required": true},
        {"kind": "contact.email", "sourceLabel": "PRIVATE_REVIEW_ONLY_LABEL", "required": true},
        {"kind": "resume.file", "sourceLabel": "PRIVATE_REVIEW_ONLY_LABEL", "required": true}
      ]
    },
    {
      "checkpoint": "review-reached",
      "controls": [],
      "finalActionObserved": true
    }
  ]
}
```

A supported single-page Lever replay also uses the application-form-to-review lifecycle. Its compiler profile is closed to the exact ordered, value-free controls recorded for `lever-complete-profile`: resume and contact fields; optional company and profile links; work authorization; discovery and compensation; prior-company, conflict, and location questions; optional citizenship; and optional EEO controls. Roles, requiredness, and every generic choice list are catalog-owned. Reordering a control, changing requiredness, adding a control, or changing a choice is rejected. The final Submit control remains enabled only behind the local QA tripwire and must stay untouched during review-only replay.

After the final checkpoint and draft annotation, press `Ctrl-C` once in the recorder terminal and wait for it to exit cleanly. Do not force-kill it: clean shutdown removes the private control file and writes `capture-receipt.json`, including the generated `captureId`, capture month, recorder version, and hashes of the private source files.

Only after the recorder has exited cleanly, stop the launcher-owned Chrome child:

```bash
python3 scripts/qa-chrome.py stop --profile linkedin-capture
```

Normal `stop` preserves the named profile, including its login state, for the next `start`. `reset` is a non-mutating guidance command. Run it only after `stop` when you are considering discarding that retained authentication and other profile state:

```bash
python3 scripts/qa-chrome.py reset --profile linkedin-capture
```

When the profile is safely stopped and its managed state is unambiguous, the command makes no filesystem changes and returns `~/.job-apply-qa/chrome-profiles/linkedin-capture` as the exact dedicated directory. It does not open Trash, inspect profile contents, move, rename, or delete anything. If the profile is active or state is ambiguous, it returns an error without presenting removal as safe; stop the launcher-owned Chrome window or resolve the ambiguous state first.

Removing the directory is a separate, user-owned manual action. In Finder, use **Go to Folder** with the exact tilde-form path emitted by `reset`, verify that it is the intended dedicated QA profile, and move that directory to Trash yourself. If you instead choose a terminal removal workflow, target only that exact emitted directory and run it yourself. The launcher never performs or authorizes either removal action and requires no Trash permission.

Replace the two placeholders by copying `captureId` and `captureMonth` exactly from the recorder-generated receipt. `sourceLabel` and `sourceDeniedTerms` may contain private source wording because `semantic.json` is deleted with the raw session, but do not copy applicant input values into it. The compiler accepts no extra properties, mixed profiles, or alternate step/control order.

Compile the private capture, inspect every entry in `review-manifest.json`, explicitly approve the reviewed candidate, and promote it:

```bash
python3 -m qa.promote compile --capture .qa-private/qa-session-20260811-001 --fixture-id linkedin-easy-apply-short-2026-08-v1 --candidate .qa-private/qa-session-20260811-001/candidate
python3 -m qa.promote approve --candidate .qa-private/qa-session-20260811-001/candidate --reviewer qa-owner
python3 -m qa.promote promote --candidate .qa-private/qa-session-20260811-001/candidate --destination qa/fixtures
```

Before staging anything, confirm that promotion deleted the complete `.qa-private/qa-session-20260811-001` source session.

Run the deterministic checks, then prepare a supervised advisory replay through the normal Job Apply skill in a visible host session:

```bash
npm ci
npx playwright install --with-deps chromium
npm run test:affected -- --base origin/main
npm run test:release
git diff --check
node runtime/cli/native-qa-replay.js prepare --fixture linkedin-easy-apply-screening-2026-08-v1 --scenario linkedin-screening
node runtime/cli/native-qa-replay.js started --run-id GENERATED_RUN_ID
node runtime/cli/native-qa-replay.js reviewed --run-id GENERATED_RUN_ID
node runtime/cli/native-qa-replay.js evaluate --run-id GENERATED_RUN_ID
```

In review-only mode, `prepare` prints the same five fields for every supported fixture, with platform-correct Ashby, Greenhouse, or LinkedIn guidance, a unique route fragment, and a unique run ID. It only prepares local instructions; it never launches an agent. The host resolves the route to the isolated store with `node runtime/cli/native-qa-replay.js resolve --route-token 'GENERATED_RUN_ID.GENERATED_ROUTE_TOKEN'`, records `started` before filling, and records `reviewed` only after the visible fixture reaches its review event with zero final-action activations. Both lifecycle commands are idempotent and write only value-free history/session metadata through the native Store. Then run `evaluate`. After evaluation—or to abandon an interrupted run—sanitize the run with `node runtime/cli/native-qa-replay.js cleanup --run-id GENERATED_RUN_ID`. Cleanup leaves a minimal tombstone; completed runs retain only the redacted report, while abandoned runs retain no report. The dated IDs above are examples; use the generated ID for every lifecycle, evaluation, and cleanup command.

The committed `linkedin-screening` review lane remains wholly synthetic and requires zero final-action activations. A second repeatable loopback verifier exercises the high-risk Auto-submit state machine at the policy-coupled activation boundary, including actual review-only refusal, kill/expiry and concurrency races, forged/stale/prompt/redirect denial, all runtime stops, redaction, one-winner success with independent confirmation, and terminal one-retry uncertainty:

```bash
node runtime/cli/native-qa-replay.js verify-auto-submit --fixture qa/fixtures/linkedin-easy-apply-screening-2026-08-v1/fixture.json --json
```

That verifier uses only `127.0.0.1`, a private per-run capability, opaque identities, and redacted reports. It does not contact LinkedIn, authenticate, use applicant data, or authorize a live action. A real canary remains a separate audited and exactly approved step.

### Submit after approval

In Companion, open **Settings → Submit after approval**. This saved switch applies to all Job Apply applications in that Store. Off, the agent stops at Review. On, the top-level Job Apply agent can send an exact reviewed application or batch after you explicitly approve it. The agent uses the same visible browser as the application and reports the portal outcome. Turning the switch off prevents subsequent attempts. You can also ask the agent “Turn on Submit after approval for Job Apply.” The Application Setup skill saves the same setting. [Submission workflow](skills/job-apply/references/submit-after-approval.md)

Look in **Job activity** for a receipt after a confirmed agent submission. When **Needs attention** shows **Verify submission status**, check the employer portal or confirmation email for the exact application. If you verify that the employer received it, use **Record as submitted** to update the job in Companion.

After an explicit missing-field rejection or an interrupted application CAPTCHA, you can approve [one guarded retry](skills/job-apply/references/submit-after-approval.md#recover-one-interrupted-application) on the same reviewed draft. An interrupted CAPTCHA also requires your acceptance of possible duplicate delivery. Job activity shows when the retry has been claimed. A missing confirmation alone never qualifies.

A matching saved job in another Store can be marked **Applied** from an existing confirmed receipt through the [submission workflow](skills/job-apply/references/submit-after-approval.md#record-a-confirmed-receipt-in-another-store). When upgrading from the collection preview, finish any interrupted collection operation before switching writers. The submission build preserves the collection files.

### Submit after approval in the QA harness

The isolated Greenhouse replay also supports **Submit after approval**. It uses the existing browser review and a separate owner approval command. The replay accepts the packaged fictional Greenhouse fixture and its synthetic résumé.

```bash
node runtime/cli/native-qa-replay.js prepare --fixture greenhouse-single-page-2026-08-v1 --scenario greenhouse-complete-profile --mode submit_after_approval
node runtime/cli/native-qa-replay.js started --run-id RUN_ID
# Open the generated fixture URL, fill it with fictional answers, attach the fixture résumé, and reach Review.
node runtime/cli/native-qa-replay.js reviewed --run-id RUN_ID
node runtime/cli/native-qa-replay.js submission-preview --run-id RUN_ID
# Inspect the preview and substitute its exact review revision.
node runtime/cli/native-qa-replay.js submission-approve --run-id RUN_ID --review REVIEW_REVISION --owner-confirmed
node runtime/cli/native-qa-replay.js submission-submit --run-id RUN_ID --review REVIEW_REVISION
node runtime/cli/native-qa-replay.js submission-status --run-id RUN_ID
```

The preview includes the exact fictional answers and résumé. A changed browser review needs a fresh preview and approval. After reopening a form, return to Review before resuming. Use `submission-cancel --run-id RUN_ID` to stop a pending approval. If the outcome is uncertain, use `submission-status` to reconcile it before taking any further action. After checking the outcome, `evaluate` includes it in the redacted run report, and `cleanup` retires the synthetic run.

### Submit a named QA batch

Prepare two or three distinct fictional jobs in the same isolated runs directory. Add `--job greenhouse-demo`, `--job sample-ml-engineer`, or `--job sample-forward-deployed-engineer` to the `prepare` command above. Each run shows the named job in the browser. Complete `started` and `reviewed` on each run before previewing the batch. The batch commands handle approval and execution for the selected applications.

```bash
node runtime/cli/native-qa-replay.js submission-batch-preview --run-ids FIRST_RUN_ID,SECOND_RUN_ID
# Review each application's job, destination, attached résumé, and answers.
node runtime/cli/native-qa-replay.js submission-batch-approve --batch-id BATCH_ID --review BATCH_REVISION --owner-confirmed
node runtime/cli/native-qa-replay.js submission-batch-execute --batch-id BATCH_ID
node runtime/cli/native-qa-replay.js submission-batch-status --batch-id BATCH_ID
```

Approval lasts five minutes and covers the exact previews in the order listed. Execution uses one application at a time. A changed or blocked application is reported as `needs_attention` while the other eligible jobs continue. An uncertain attempt is held for reconciliation. A confirmed receipt stays in the batch report.

Run `submission-batch-stop --batch-id BATCH_ID` from a separate terminal to stop the remaining jobs. An action already in progress may settle with a receipt. Use batch status to check the outcome before evaluating and cleaning up the individual runs. The batch report contains job names, statuses, and receipt IDs. The preview displays the fictional answers locally.

### Try Job Track Auto-submit in Companion

On macOS or Linux, build Companion from the worktree and use the fixture launcher below. The launcher compiles the native lock addon, so have a C compiler (`cc`) on your PATH and matching Node-API development headers in `include/node` under your Node.js installation prefix. See [TypeScript test setup](docs/testing.md#testing-the-typescript-release) for the Node.js and native tooling requirements. The launcher creates a private disposable native Store and a sibling lab directory.

```bash
npm ci
npm run companion:build
node --input-type=module <<'JS'
import { once } from 'node:events';
import { mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { initializeJobsFixture } from './runtime/store/native-jobs.js';
import { stopOwnedTrackFixture } from './tests_js/track_fixture_cleanup.mjs';
import { nativeFixture } from './tests_js/exclusive_file_lock_support.mjs';
import { spawnOwnedCompanion } from './tests_js/workspace_next_process_support.mjs';

const stopping = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => stopping.abort());
}
const stopRequested = once(stopping.signal, 'abort');
const fixture = await nativeFixture();
let launcher, lab;
try {
  const root = await realpath(fixture.root);
  const store = join(root, 'store');
  const labPath = join(root, 'lab');
  await initializeJobsFixture(store);
  await mkdir(labPath, { mode: 0o700 });
  lab = labPath;
  if (!stopping.signal.aborted) {
    launcher = await spawnOwnedCompanion(process.cwd(), store,
      ['--writer', 'native-fixture', '--native-lock', fixture.receipt.artifact], {
        leaseArtifact: fixture.receipt.artifact,
        env: { JOB_APPLY_QA_PERSISTENT_LAB_ROOT: lab },
      });
    const exited = once(launcher.child, 'exit');
    const lines = createInterface({ input: launcher.child.stdout });
    const [line] = await Promise.race([
      once(lines, 'line'),
      stopRequested,
      exited.then(() => { throw new Error('Companion stopped before startup'); }),
    ]);
    lines.close();
    if (!stopping.signal.aborted) {
      console.log(JSON.parse(line).url);
      await Promise.race([exited, stopRequested]);
    }
  }
} finally {
  await launcher?.stop();
  if (lab) await stopOwnedTrackFixture(lab);
  await fixture.cleanup();
}
JS
```

1. Open the printed local URL. In **Automation → Job Tracks**, create enabled tracks named **Fictional Engineering** and **Fictional Field Engineering**.
2. In **Settings**, select **Fictional Engineering** and turn on **Auto-submit**. The switch starts off and covers eligible drafts already waiting at Review as well as later eligible jobs on the selected tracks.
3. Open **Submission lab**, select a fictional job, and choose **Prepare Track test applications**. Open the test form, load the fictional answers and résumé, and continue to Review. Eligible drafts submit automatically. Select both tracks to exercise the fresh-consent stop on the Forward Deployed Engineer fixture.
4. Check the outcome in **Submission lab**. The fictional portal must confirm the exact attempt before Companion shows a receipt. If an outcome needs verification, End preserves that session until verification. Once finished, choose **End lab session**. Ctrl+C shuts down the fixture and removes the disposable data, so keep the launcher running while an outcome needs verification.

**Submit after approval** remains available for other fictional jobs while a Track outcome needs verification. The headless restart and portal checks are part of [the affected browser suite](docs/testing.md#companion-development).

### Try batch approval in Companion

On macOS or Linux, open **Controls → Submission lab** in a Companion build that includes the QA fixtures. **Submit after approval** controls the manual test batches. It starts off and stays where you set it across batches and page reloads while Companion runs. Choose one to three fictional jobs.

Open each test form, load the fictional answers and résumé, and continue to Review. With the switch off, Companion stops at Review. With it on, choose **Review batch**. Inspect each job’s destination, résumé, and answers, then choose **Approve and submit**. Turning the switch off stops remaining submissions and preserves the forms and any receipts. **Stop remaining jobs** stops the current batch while leaving the setting on.

The lab uses private, disposable QA Stores. Reloading Companion restores the current session and batch status while the launcher is running. Choose **End lab session** to retire the test forms. For a local worktree build, see [Companion development](docs/testing.md#companion-development).

## Contributing

Contributions welcome! Please open an issue or PR on GitHub.

Before opening a PR, use the [TypeScript testing tiers](docs/testing.md):

```bash
npm ci
npx playwright install chromium
npm run test:affected -- --base origin/main
npm run test:release
git diff --check
```

Required CI uses Node.js 22 or newer without CPython. The TypeScript transition
also has a separate, manual one-time check that creates a Store using the actual
historical Python release and verifies migration and rollback. See
`npm run test:migration-once` in the testing guide. Historical Python differential
checks remain optional development diagnostics.

Package smoke tests use isolated Codex/Claude configuration directories and
fictional Stores, then remove their fixtures on exit.

## Author

Jeremy Watt ([@neonwatty](https://github.com/neonwatty))
