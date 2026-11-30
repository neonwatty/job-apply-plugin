### 3. Canonical Queue Ingestion (Optional, User Confirms)

The shared job store is the authoritative queue. The timestamped search Markdown report is a compatibility report only; do not treat `application_queue.md` as the
handoff or append to it.

When the owner wants to add jobs to a track, use `store track-list` to
resolve the existing destination by name and ID. Propose the exact listing
and destination track in the report. Use a separate preview for each track
and include its ID as the top-level `trackId` alongside `jobs`. A selection can
come from any verified source, including a consulting board or an inbox alert.

For the exact results selected by the user, prepare a temporary JSON input with a top-level `jobs`
array. Map only supported canonical fields when they are known: `url`, `source`,
`sourceId`, `role`, `company`, `location`, `workplaceType`, `employmentType`,
`compensation`, `description`, `ats`, and `lastCheckedAt`. A URL is required for
each item. Keep connections, hiring-manager details, applicant counts,
engagement, and other search-only details in the timestamped Markdown report;
never place them in the structured input.

Before preparing that input, read active canonical records with `store job-list`.
Deduplicate selected results by normalized job URL and source ID, and compare
cross-posts against existing jobs using a verified employer requisition or
application URL. A matching company and title alone are not enough to merge
records. If a selected result may be the same opportunity as an existing job
under another URL, show the existing ID and both links to the owner and leave
that result out of the commit until its identity is resolved. Never create a
second job merely to represent another source link, and never change an
existing job's application status to resolve a search duplicate. The Store's
preview remains authoritative: a repeated exact identity should show `noop`,
while an unexpected `create` or `conflict` needs review before commit.

For verified cross-posts with an existing canonical record, use its stored URL
in the track input and show the incoming link in the report. A track preview
can assign a saved or ready job without editing its existing details. Jobs
already on another track or tied to an application or handoff are conflicts.
Leave conflicts out of the approved batch.

Before asking for confirmation, preview the exact agent-authored input:

```bash
node "<plugin-root>/apps/companion/command.mjs" store job-upsert-preview \
  --origin agent --input <temporary-jobs.json>
```

Show the user the per-item `create`, `update`, `noop`, `conflict`, and `invalid`
decisions and summary. For track intake, include the returned track name and
identify updates that only assign a track. Then ask:

> **{N} selected jobs.** The shared queue preview is ready. Would you like me to commit these changes?

Commit only after explicit confirmation, using the exact same input, origin, and
opaque token returned by preview:

```bash
node "<plugin-root>/apps/companion/command.mjs" store job-upsert-commit \
  --origin agent --input <temporary-jobs.json> --token <preview-token>
```

If commit rejects drift, run a fresh preview, show the changed decisions, and ask
again. Never commit a stale or altered preview. Report conflicts and invalid
items without attempting to invent a merge rule. Delete the temporary input when
the interaction is finished.

Verify committed track members with `store job-list --track-id <track-id>`.
Assignment records the owner's queue choice. Eligible Ashby jobs still need
their own approval before native scheduled preparation, and other destinations
use the guided application workflow.

### Import existing timestamped reports

On macOS and Linux, when the user asks to migrate previously saved search reports, use the guided
legacy commands instead of reconstructing JSON by hand. Run
`legacy-jobs-preview` with no selection to discover supported `search-*.md`
entries directly under `~/.claude-job-searches/`. Show valid and invalid items,
ask which opaque item IDs to import, then run `legacy-jobs-preview` with the
chosen IDs as repeatable `--select` options. Show its canonical decisions and
ask for explicit confirmation of that exact selected preview. Commit with the
same ordered `--select` options and `--confirm <preview-token>`.

If commit reports drift, rediscover and preview again. Never import
`application_queue.md`, accept a caller-selected source root, recurse, follow a
symlink, edit a report, or infer another Markdown format. After commit, use the
canonical job commands for all queue work; timestamped reports remain preserved
compatibility artifacts rather than a synchronization source.

---
