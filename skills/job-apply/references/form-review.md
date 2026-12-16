# Independent review before ordinary handoff

The original filler owns the claim and remains the only browser writer. Before
filling, confirm that the host supports a second independent context, authorized
for the same destination and purpose, with fresh read-only access to this exact
rendered draft. Follow [worker boundaries](worker-delegation.md) and host model
preflight. Never launch an unapproved task, grant browser debugging access,
transfer credentials or open a replacement tab. When independent access is
unavailable, report Needs Attention. Do not use a self-check or a legacy packet.

## Prepare and pause

1. Use steps 1–11 of [application filling](application.md), including current
   resume and fact revisions, semantic lookup, approval and consent rules.
   Apply each verified authorized answer to matching optional and required
   controls. Check selected values and checked state after each edit. Re-read
   affected steps after each transition, conditional change or rerender.
   Upload only requested and currently authorized documents to their exact slots.
2. Stop before any final action. Pause the writer. Have a distinct verifier
   inspect every applicable user-facing input directly before seeing any filler
   findings. Include read-only summaries where they provide current evidence.
   Never reconstruct earlier steps from filler records or navigate to recover
   them. An inaccessible prior step remains unverified.
3. Use fresh independent source decisions for the same job and attempt. Keep
   the owner's confirmed facts, selected document versions and current-use
   authority separate from browser readings. Do not use observed answers as
   expected values. No permission to disclose values to a verifier means stop.
4. Use the installed `openReview` export from
   `<plugin-root>/apps/companion/form-correction.mjs` in a trusted local host.
   Its audit invokes the reviewed packet builder. A standalone comparison,
   including `--review`, cannot authorize corrections or replace this handoff.
   Keep all raw inputs out of command arguments, logs, persistent files, reports,
   sessions and chat. If a supported access route cannot do this, stop.

## Private comparison input

Supply three members. The host must establish identity, authorization, inventory
completeness and freshness. The helper checks their consistency. Matching role
names alone cannot authenticate a host or prove separate agent histories.

- `current` carries `writer`, an opaque `draft` identity, `attemptRevision`,
  `platformFamily`, `observationRevision` and all applicable `pages` as
  `{id,generation}`. Bind these to the current attempt and paused document.
  Increment the observation revision for each changed draft. Increment a page
  generation when controls rerender. Use positive integer revisions.
- `observation` carries the distinct `verifier`, independently observed `draft`,
  `attemptRevision`, `observationRevision`, `complete`, `pages` (each with its
  current generation and `current:true` only when freshly verified), `fields`,
  `adapterState`, `uploadCapability`, `validationErrorControlIds` and
  `finalControlState` as in [readiness](readiness.md). Each field has
  `page,key,generation,observationRevision,role,required,accessible,editable,valid` and
  its actual `value` (boolean checked state or exact string including selected
  option). For a file instead supply `files` with observed content `sha256`
  and a slot-specific `upload` state of `empty`, `accepted`, `pending`,
  `rejected`, `contradictory` or `unverified`. Require both identity and
  independent evidence of acceptance. A filename, chooser success, upload
  progress or ambiguous status cannot establish acceptance.
- `sources` contains one decision per applicable control with `page,key,role`.
  Set `policy: eligible`, `verified:true` and `authorized:true` only after the
  existing eligibility and current-use checks pass. Include `sensitive:true`
  and exact `perUse` approval for sensitive answers, `consent:true` and
  `liveApproval` for acknowledgments. Supply expected `value` in the same
  type, with `format: phone` only for a phone number. For requested uploads
  supply `document` (`resume` or `letter`) and lowercase 64-hex `sha256` from
  the current approved bytes. Use `policy: unrequested` for empty convenience
  slots, `policy: skip` and `reason` (`owner-declined` or `not-applicable`)
  for deliberate optional skips, and `policy: unknown` for missing facts.
  Mark missing authority explicitly with `authorized:false`.

Use stable value-free semantic page and field keys, each 1–60 lowercase ASCII
letters, digits, underscores or hyphens starting with a letter. Qualify each
field as `page.key`. Resolve reused DOM IDs by meaning and step. Never use a
label, answer, URL, filename or raw browser handle as an ID. Record inaccessible
controls explicitly and retain earlier page identities even when unavailable.

## Preserve pending work

Before pausing, the writer reads `task activity --id <job-id>` on the same
Store and assembles `current.session` privately. Bind it to the exact job
and re-read it during validation. Never pass the Store session to the
verifier. The host combines it with the independent observations.

- Set `stored` to the matching `store session-load --id <job-id>` result,
  or null only if activity confirms no session. Never infer absence from a
  failed read.
- Supply `pending` as an ordered list of `{id,field}` entries. Reconstruct
  each original pending input including question and scope privately using
  the same application evidence. Keep prior entries first in stored order,
  then append newly missing questions as in [application filling](application.md).
  Use the exact semantic control ID only when the match is certain. Omit
  the ID to retain an unresolved item. If original pending identities cannot
  be reconstructed, stop and preserve the existing session.
- Supply `checklist` as `{id,action}` entries. Keep the original checklist
  order and repeated codes, followed by new required actions. Only map a
  code to the exact corresponding control. Leave the ID absent for unresolved
  actions without a matching control. Use empty arrays only for empty lists.
- Include the [screening attribution](screening-sources.md#review) as
  `screeningSources` whenever those sources contributed. Recheck its revision
  and permissions before sending. Do not omit a rejected marker.

The controller sends explicit remaining fields and actions. It clears only
items mapped to verified controls. Keep the private session, source text,
question text and references out of logs and owner reports.

## Corrections and handoff

1. Before the first audit the writer opens
   `openReview({directory,draft,attemptRevision,writer,platformFamily,initialize:true})`.
   Use a stable private host directory outside the plugin, Store and repository.
   Keep it bound to the same opaque draft for the entire lifecycle across
   restarts and handoffs. On resume omit `initialize`. Never reset the directory,
   draft identity or count. Missing or damaged records, lost continuity, a
   changed attempt or an unsupported host require Needs Attention.
2. For each paused draft the independent verifier inspects the whole form and
   provides fresh comparison input to `audit(input)` once. Only the writer may
   call `correct({validate,edit})` for a nonempty `correctable` list. The
   `validate` callback rechecks the exact claim, approved sources, authority
   and unchanged rendered state and returns the full current evidence or fails.
   Check the result against the verifier's independent conclusions. Stop on
   disagreement, new disclosure or any change to permission.
3. Require `correction:true` under existing field-specific authority and
   explicit `sensitive:false` and `consent:false`. Leave sensitive answers
   and agreements for the owner. Require `upload:true` for an authorized
   missing requested file. Replacement also needs `replace:true` and
   `remove:true` for that exact slot and document. Run the existing upload
   guards again. Never remove or upload anything under inferred permission.
   Each `edit(id,source,target)` callback must check current authority,
   target identity, current content and editability immediately before that
   edit. Stop on unexpected changes. Re-enumerate conditionals after edits.
4. The writer reserves a whole batch durably before its first edit. Entry
   retries belong to that batch. One initial audit allows at most two batches,
   each followed by another full independent inspection with a new observation
   revision. Reopen the same ledger, pause the writer and invalidate prior
   observations after every batch, even after an interruption. An interrupted
   reservation still counts. Never loop on unchanged evidence or add a third
   batch. Missing permission or an unverifiable result stops corrections.
5. Finish via `handoff({validate,send})`. Use the same exact validation.
   The writer's `send(status,session)` calls the ordinary attempt client in
   [application filling](application.md) with that status and private session,
   including required screening attribution where applicable. Return the
   confirmed status only after `handed_off`. Keep the draft visible. A
   rejected or uncertain handoff requires reconciliation, never a retry
   against unseen state. Never submit.

Report Ready only after a confirmed `awaiting_review` handoff. Otherwise name
Needs Info for missing answers or authority and Needs Attention for browser,
upload or verification issues. Report the verified count and field names,
intentional skips and reasons, each document's status, batches reserved,
confirmed corrections and unresolved fields with the owner's next action.
Use the final report's semantic IDs to identify fields privately. Never
include answers, filenames, identities, document hashes or browser handles.
