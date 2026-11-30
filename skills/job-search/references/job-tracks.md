# Job Tracks

Open Companion → Automation → Job Tracks to name a track, choose a saved resume or inherit the workspace default, and edit the search criteria and the two schedules. A blank override inherits the corresponding workspace preference. Confirm the selected resume's facts through the usual Resume workflow. The workspace setting **Approval before scheduled preparation** applies to all tracks. Approve an exact waiting job from its Jobs detail. A job can be found by several searches and belongs to the first track it was assigned to.

To add a job from a search report or another source, follow the [owner-approved queue intake](queue.md) with the chosen track ID. Approved intake can assign an existing saved or ready job. It leaves application handoffs in place and requires separate permission for scheduled preparation.

A queued clear match requires approval if the track's effective search criteria change after discovery. An explicit approval remains tied to the exact job revision.

In the Cover letter library, save reusable plain text with the greeting the owner wants pasted. A track can use the workspace default, a specific saved letter, or No cover letter. For agent-assisted drafting, show the owner the draft before saving it. Use `store cover-letter-create --input <private-json>` or `store cover-letter-update --id <id> --expected-revision <revision> --input <private-json>` with a payload containing `name` and `text`. `store cover-letter-list` returns private letter text and current revisions. Keep letter text out of search queries and status reports.

## Set up a local scheduler

Only register recurring work at the owner's request. Resolve the installed plugin and the selected Store through [Answer Memory](../../answer-memory/SKILL.md). Use a local Codex project with access to that installed plugin, the Store, supported source tools, and the visible browser. Confirm those capabilities on the actual scheduled host before treating preparation as unattended. Use one standalone recurring Codex task for the Store, with a short polling interval such as 15 minutes. Search and preparation cadences in the Store decide which work is due. Locate an existing matching automation before creating a new one.

Use this prompt with the verified absolute roots substituted:

> Run one Job Apply Job Tracks wake using the installed plugin at PLUGIN_ROOT and the Store at STORE_ROOT. Follow the scheduled wake section of PLUGIN_ROOT/skills/job-search/references/job-tracks.md. Handle only the one stage returned by the Store. Any application must stop at Review or Needs Attention. Summarize the track, stage, and outcome without applicant values or private paths.

After the host confirms registration, record its returned opaque ID with `store track-settings-set --expected-revision <settings-revision> --input <private-json>` and the payload `{"scheduleId":"<actual-id>"}`. Use `store track-list` to inspect the current revision and recent stage results. Removing host registration uses that host's control first, then `{"scheduleId":null}` through the same exact-revision command. Changing the reported ID does not create or remove an automation. Pause either stage by turning off its cadence. Disabling a track pauses both stages.

## Run one scheduled wake

Call the installed `apps/companion/command.mjs` with the resolved absolute Store root and `store track-wake`. `action: none` ends the turn. Keep the returned track ID, stage, and exact reservation for the entire run. A later wake takes further due work.

### Search

Use only `track.effectiveSearch` for the track's titles, scope and sources. Follow [source guidance](sources.md) and each source's inspection limits. Use public, non-identifying queries. Record source limitations and continue available sources. Send up to 75 observations to `store track-discover --id <track-id> --input <private-json>`:

```json
{
  "runId": "<wake run.id>",
  "expectedRevision": 1,
  "searchDigest": "<wake track.searchDigest>",
  "coverage": "partial",
  "observations": [
    {
      "job": {
        "url": "https://jobs.example.com/example-requisition",
        "source": "linkedin",
        "role": "Systems Engineer",
        "company": "Example",
        "workplaceType": "remote",
        "employmentType": "full-time"
      },
      "compensation": { "amount": 200000, "period": "year" }
    }
  ]
}
```

Use the returned track revision in place of the example. Coverage is `complete`, `partial`, or `unavailable`. If none of the configured sources were available, submit no observations. Use `linkedin`, `hn`, or `x` as source. Prefer the verified employer application URL when available and include the stable source ID only if the source actually provided it. Keep uncertain source data out of exact URL or requisition fields. Compensation is the verified minimum in whole USD, with `year` or `hour` as observed. Use null when the amount, currency or period cannot be verified. Keep applicant values and unverified claims out of the packet.

The Store decides what can be saved and what needs review. Read the saved counts from the result and remove the temporary file. A stale reservation ends the run. Discovery never starts application preparation.

### Preparation

Use [scheduled preparation](../../job-apply/references/track-preparation.md) with only the exact reservation from the wake.
