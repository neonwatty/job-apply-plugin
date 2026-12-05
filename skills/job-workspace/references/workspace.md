# Workspace behavior

Read when explaining or troubleshooting the corresponding Companion surface.

## Boundaries

- For a Python-era upgrade, stop old plugin sessions and workspaces before any
  data command or Companion launch. Follow the [upgrade guide](../../answer-memory/references/upgrade.md);
  keep the retained migration backup and never run an older writer against an
  activated native Store.

- Start the Companion from the installed plugin directory with `node apps/companion/launch.mjs`. It binds to `127.0.0.1` and prints a private local URL. Open the complete URL to start on Overview. Never reuse an old URL after restart.
- The complete native navigation inventory is Overview, Jobs, Needs Attention, Facts, Resumes, Answers, Automation, Accounts & Sign-in, Settings, and Trash. Application Activity is the selected job's contextual progress view. A workflow may use only a subset; absence from a workflow map does not remove a surface from Companion.

- Never copy the printed fragment token into chat, logs, or another URL. If the browser did not open, tell the user to open the complete URL printed locally by the launcher.
- Never bind the workspace to another host or proxy it onto a network.
- Overview is a value-free Store-derived projection of setup, counts, and one closed next action. It owns no completion flag or durable browser state. Use its contextual links to continue in the canonical workspace.
- A Ready job is handed to an existing host with one static copy-only invocation: Codex uses `$job-apply:job-apply`; Claude Code uses `/job-apply:job-apply`. Never detect the host, execute these commands, interpolate credentials, or imply that the workspace or agent performs final submission.
- Application Activity is the selected job's durable, value-free progress view. Needs Attention is the canonical cross-job queue for missing information, human review, and interrupted or expired attempts. Only the human may confirm a third-party submission.
- A site-required opt-in that conflicts with a saved decline appears as Site consent conflict in Needs Attention when it is the only remaining issue. If other answers or actions remain, Needs Attention shows Needs information and lists the consent blocker in Job details. Keep the draft and the saved decline intact.
- Restart with the complete newly printed URL. Canonical state survives because the browser owns no workflow data. Revision conflicts preserve drafts for explicit review, interrupted attempts route to Needs Attention, and Trash restores one record at a time.
- Unavailable, corrupt, or future-version failures recognized during read-only startup validation serve only static assets and sanitized recovery status. Canonical reads and mutations remain blocked, and no values, filesystem paths, or raw exceptions are exposed to the browser. Never automatically repair, downgrade, or overwrite the Store. If initialization fails after validation, abort startup instead of presenting degraded recovery; stop the workspace and preserve the Store before using a known-good backup or matching version.
- The Jobs surface can create, edit, organize, preflight, mark ready, and move Jobs records to recoverable trash. The Facts surface selectively edits the canonical profile and preferences with provenance and explicit conflict choices. Its built-in sections and durable custom groups are saved views over canonical fact paths: the browser and helper can create, rename, reorder, edit membership, list, and remove groups, but group removal never moves or deletes applicant facts.
- **Settings → Screening sources** shows which additional sources Job Apply
  can use. Ask Job Apply to set up or refresh sources in chat. In Companion,
  turn a saved source off or remove it. Review shows the sources used for
  individual screening answers.
- The Settings surface reads and revision-safely edits
  `profile.applicationPreferences`. It exposes only supported browser surfaces,
  browser fallback behavior, page-transition pace, and preferred automation mode. These choices are guidance,
  not stored consent or browser state, and they do not count as applicant facts.
- The Resumes surface imports bounded PDF, DOCX, or UTF-8 TXT bytes into the private canonical managed library; edits labels/tags; replaces or explicitly adopts a file; manages defaults and guarded Trash; previews authenticated PDF/TXT; downloads DOCX; requests fact extraction by default unless the owner opts out; and shows draft, confirmed, and stale facts under the selected resume. The owner can edit a draft and confirm its exact revision. Browser source paths and filenames are not retained.
- **Request fact extraction** queues work for the next active Job Apply agent; it does not start or launch an agent. The workspace cannot extract facts, complete or fail a request, or author a proposal. Its only request mutations are create, cancel, and retry. **Copy agent handoff** copies exactly `Use the Job Apply resume workflow to process extraction request <request-id>.`; the request ID is the only mutable value and no resume or candidate data is included.
- The Answers surface uses only canonical `answers.json` records. It provides a redacted searchable library and observed-question inbox, explicit sensitive reveal, fresh retention consent, optimistic conflicts, review decisions, reference counts, guarded Trash/deletion, and explicit accepted-winner merge at exact scope/revisions. Merge options and results are redacted. The browser may temporarily display a non-sensitive detail value or an explicitly revealed sensitive value in the open dialog, but it clears that field when the dialog closes and never persists answer values or browser-owned answer state.
- The top-level Trash surface combines redacted jobs, resumes, and answers from the canonical store with exact per-type counts and type filters. Restore and permanent delete always send the record's exact revision. Permanent deletion is individual, uses an accessible identity-bound dialog, and requires the exact phrase `DELETE JOB`, `DELETE RESUME`, or `DELETE ANSWER`. Deleting a managed resume also permanently deletes its managed file; every other lifecycle effect remains limited to the selected canonical record. Nothing cascades or erases durable history, sessions, or audit evidence. Revision conflicts and protected-reference/default/duplicate blockers have distinct redacted explanations and are never retried.
- Aggregate answer responses omit every value. A detail response may include a non-sensitive value; a sensitive value requires the explicit reveal action. Declined observations remain durable and hidden from default library/inbox views.
- Resume lists omit bytes, paths, file identities, digests, and proposal values. Content delivery is authenticated, no-store, fixed-MIME, and limited to canonical active managed IDs. The browser cannot browse arbitrary paths.
- Resume and proposal conflicts are never retried. Preserve metadata drafts and file selections, refresh the canonical revision, and require explicit reapplication or reconfirmation. Accepted extraction decisions refresh Facts and remain user-provenanced.
- V1 does not parse, author, edit, generate, or tailor resume content; author extraction proposals; sync to cloud storage; or maintain browser-owned durable application data.
- The UI does not run application agents or access arbitrary files. It must not submit applications or activate any third-party final action. A ready record is only a handoff for the existing Job Apply workflow.
- All mutations go through the canonical Store contract with optimistic revisions. If a conflict appears, preserve the draft and let the user review or reapply it explicitly.
