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
4. In a trusted local process invoke the installed
   `node "<plugin-root>/apps/companion/readiness-packet.mjs" --review` with
   ephemeral JSON on standard input, or use its `buildReviewedPacket` export.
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
  `page,key,generation,observationRevision,role,required,accessible,valid` and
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

## Decision

Require `audit.passed`, `readiness.status` equal to `ready`, and a returned
`readinessInput`. Recheck document continuity, source and claim revisions
immediately before handoff. Discard stale results. Only the original writer
can perform [ordinary handoff](application.md). Missing facts need owner input.
For missing authority, failed uploads, incomplete verification or discrepancies,
preserve the draft and report the specific unresolved action. No submission.
