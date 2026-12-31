# Job Apply workflow state machine

[System map](job-apply-system.md) · [Extraction](#2-extract-and-validate) · [Matching](#3-match-one-control) · [Feedback](#4-resolve-a-gap) · [Verification](#5-fill-and-verify) · [Recovery](#6-handoff-and-recovery) · [Delivery](#7-delivery) · [Architecture decision](#8-architecture-decision)

**Proposed TypeScript design.** One host agent reads evidence, talks to the applicant and operates the browser. Job Apply checks each result and returns the next allowed action. A new turn can continue from saved progress. The host must be active to perform work and must recheck live state before any external action.

The [implementation contracts](implementation-contracts/README.md) specify the handoffs in steps 2 and 3. The diagrams are views of one workflow. Phase names describe control flow. The saved job statuses stay unchanged. The existing Store, attempt broker and submission guard remain authoritative. The [offline pilot](implementation-contracts/pilot-01.md) implements both extractors and the deterministic matcher. Production routing and browser behavior remain outside the study. The [earlier evaluation](application-collection/schema-01/interfaces-05/README.md) ran offline with agent matchers.

## 1. Run and attempt

```mermaid
stateDiagram-v2
    [*] --> Setup
    Setup --> Queue : Confirmed
    Setup --> Stopped : Unresolved
    Queue --> Preflight : Approved
    Preflight --> Attempt : Claimed
    Preflight --> Advance : Parked before claim
    Preflight --> Reconcile : Claim unclear
    Attempt --> Handoff : Ready or blocked
    Attempt --> Interrupt : Stop or drift
    Interrupt --> Stopped : Preserve and reconcile
    Handoff --> Advance : Released
    Handoff --> Reconcile : Conflict
    Reconcile --> Advance : Verified and free
    Reconcile --> Stopped : Unresolved
    Advance --> Queue : Active and eligible
    Advance --> Stopped : Finished or revoked
    Queue --> Stopped : No eligible job
    Stopped --> [*]
```

- **Setup.** Read the current run. If needed, extract the selected résumé using step 2, review the proposed facts and confirm the exact draft. Pin the résumé, facts, jobs and order. Reuse an unchanged confirmed profile. Additional material may be processed only within its authorized scope.
- **Queue.** A manual start selects a mode and exact work. Guided checks the browser profile, posting, existing draft and account before selection. A gate can [park an unclaimed job](../../../skills/job-apply/references/account-readiness.md#park-and-continue). Autofill covers one job. Campaign uses only the next eligible job reported by active progress. No substitutions.
- **Preflight.** Check for prior delivery and existing claims. Never restart a reviewed or uncertain submission as ordinary intake. Select the exact job revision and acquire one claim using the returned Ready revision. Stop and reconcile a live or expired claim or a lost claim response before another start. Verify the intended profile even for accountless forms. Higher modes verify within the claim before entry. Keep sign-in, challenges and verification manual in this design.
- **Attempt.** Steps 2–5 can repeat as the form changes. End with step 6. Ordinary filling stops at Review. Step 7 is a separate owner decision. A campaign never submits.

**Interrupts take priority.** On pause, stop, revocation, expiry or run drift, stop new browser actions. Invalidate the outstanding operation. An action in flight may already have taken effect. Preserve the draft, reconcile or safely hand off any claim, then stop the driver. A changed managed résumé or fact revision requires run closure and fresh selection. A confirmed block on one job can leave the rest of an approved queue eligible.

## 2. Extract and validate

Use this loop independently for form evidence and candidate material. Run it again only when its inputs change or a repair is allowed.

```mermaid
flowchart TD
    Read[Extract from pinned input] --> Test{Check JSON and references}
    Test -->|Stale| Reload[Discard and reconcile]
    Test -->|Invalid| Limit{Repair allowed?}
    Limit -->|Yes| Fix[Return error and evidence]
    Fix --> Read
    Limit -->|No| Block[Stop and record blocker]
    Test -->|Valid| Evidence{Supported?}
    Evidence -->|No| Gap[Keep uncertainty explicit]
    Evidence -->|Yes| Kind{Result}
    Gap --> Kind
    Kind -->|Form| Form[Validated controls and requests]
    Kind -->|Profile| Draft[Review proposed changes]
    Draft -->|Selected and current| Profile[Reviewed profile]
    Draft -->|Withheld items| Prior[Preserve previous facts]
    Draft -->|Expired or stale| Reload
```

| Extractor | Agent returns | After validation |
|---|---|---|
| Application | Ordered controls with source views, literal wording, instructions, options, conditions and separate requested keys, scope and logic | Keep unresolved interpretations explicit. Send all observed controls to step 3 so inactive ones have an explicit disposition. An unseen control or option calls for inspection. |
| Candidate | Typed facts and role evidence with source pointers, dates, status and scope | Stage proposed facts for owner review. Commit only the approved changes against the revisions originally read. An unknown fact stays unknown. |

**One repair protocol.** Code checks JSON syntax, the versioned schema, unique references, valid links, types and cross-record consistency. Give the same skill its prior output, error path, expected rule, schema version and relevant source excerpt or view. For example, an invalid required-state value goes back to the form reader. A genuinely unreadable required marker calls for inspection. Never invent a value to make a validator pass.

**Proposed bounds.** Allow the initial extraction and at most two automatic repairs for the same logical input. Carry counters across chat turns and replacement request IDs. Stop earlier on a repeated error at the same path with unchanged evidence. A changed source invalidates the result. Recheck authority before restarting. Allow one automatic refresh per drifting input in an attempt. A second drift requires reconciliation.

**On exhaustion.** Keep pre-save repairs inside the open request. Close a still-current résumé request as failed with its exact revision and allowed reason. Use the [existing request retry](../../../src/workspace-core/extraction-requests.ts) for an explicitly restarted failed or stale request. A form failure goes to step 6.

**Protect user edits.** [Scoped completion](../../../src/workspace-core/resume-facts.ts) currently reads the latest fact revision when saving. The proposal also checks the base fact revision seen before extraction, including explicit absence, inside the write transaction. On drift, discard the delayed result and reconcile with the owner.

Schema checks cannot prove all visible controls were captured or a claim is true. Retain evidence pointers for independent comparison. The [candidate schema](application-collection/schema-01/candidate.schema.json) is experimental. The [form contract](implementation-contracts/application.md) distinguishes a required control inside an optional record from a required record.

## 3. Match one control

The two validated inputs and a fixed context meet in the [deterministic matcher](implementation-contracts/matcher.md). Code evaluates a small set of supported operations over [shared fields](application-collection/schema-01/fields.csv) and [context codes](application-collection/schema-01/contexts.csv). The matcher receives validated records. Its output describes a decision for each control without changing the browser or the profile.

```mermaid
flowchart LR
    Field{Match one control} -->|Inactive or optional gap| Skip[Explain skip]
    Field -->|Form detail missing| Inspect[Inspect and re-extract]
    Field -->|Candidate fact missing| Ask[Clarify in step 4]
    Field -->|Personal decision or unsupported| Defer[Defer with reason]
    Defer -.->|Eligible unsupported request only| Interpret[One cited interpretation]
    Interpret -->|New evidence validated| Field
    Interpret -->|Unresolved| Hold[Stay deferred]
    Field -->|Settled| Proposal[Propose value or file]
```

1. Resolve applicability and restrictions first. A conditional field with an unknown trigger remains open. Check jurisdiction, employer, time, record identity, source revision and fact state. A known `false` is usable. Missing, stale, conflicting and explicitly uncertain facts cannot silently become `false`.
2. Use exact keys, [supported format conversions](implementation-contracts/matcher.md#format-a-settled-result) or an explicit supported combination. For “now or in the future,” either applicable yes settles an OR. No requires two applicable negatives. With only a current no, request the future fact. Preserve the employer’s polarity and exact option. A selected file can be identified before its size is checked.
3. Give each occurrence one disposition. Propose an answer, inspect, ask or defer. Record an allowed skip separately. A known answer with missing use authority needs permission to use it. Never infer consent. The controller can route a deferred narrative or unsupported operation to the agent for one evidence-based interpretation if allowed. The matcher never calls the agent. Revalidate its output before matching. It cannot approve its own answer or manufacture a candidate fact.

Allow one targeted inspection per unresolved detail. When inspection or interpretation adds no evidence, stop that loop. Park unresolved required work, explain permitted optional blanks and verify the rest. A missing key alone never causes an automatic question to the applicant.

## 4. Resolve a gap

Group requests only when the fact, scope and applicable jobs agree. Derive the list from pending references, blockers, checklist items and optional Review decisions. Route résumé corrections to setup and manual steps to the owner. Show which decisions are still needed.

```mermaid
flowchart TD
    Gap[Missing required fact] --> Park[Save blocker and confirm release]
    Park -->|Single job or end of pass| Ask[Ask about the specific gap]
    Ask -->|Reply| Check{Validate reply}
    Ask -->|Unsure or declined| Stay[Leave open]
    Check -->|Partial| Follow{Follow-up available?}
    Follow -->|One narrower question| Ask
    Follow -->|Spent| Stay
    Check -->|Stale or conflicting| Hold[Reconcile edits]
    Check -->|Usable| Save{Save approved?}
    Save -->|No| Once[This use only]
    Save -->|Yes| Persist[Save scoped change]
    Persist -->|Conflict| Hold
    Persist -->|Accepted| Resume[Recheck eligibility]
    Once --> Resume
```

Guided and single-job Autofill report a blocker after a confirmed handoff. A reply never grants browser authority. A [temporary profile](implementation-contracts/candidate.md#feedback-and-privacy) carries one-use information only for its authorized application. Retain information only with the applicant’s approval and stated scope, duration and source. Check permission for every later use separately. Never overwrite a correction with a delayed extraction. A material change to a résumé or résumé facts requires a separately reviewed draft and new run. A suggested résumé amendment is never an automatic file edit.

A partial answer can justify one narrower follow-up per unresolved request. Explicit uncertainty stops questioning until there is new evidence. Distinguish personal decisions, sensitive disclosure and permission to retain information. Sensitive pending answers return to the actual control for live reconfirmation. Optional gaps can wait for Review. During Campaign, queue the gap and finish the authorized pass before presenting one grouped list. Never wait for the owner while holding a claim.

## 5. Fill and verify

```mermaid
flowchart TD
    More{Next step?} -->|Write or upload| Gate{Authorized and current?}
    More -->|Non-final navigation| Gate
    Gate -->|No| Park[Hand off or reconcile]
    Gate -->|Yes| Write[Act and read back]
    Write -->|Verified| More
    Write -->|Proven failure| Repair{Safe alternate left?}
    Repair -->|Yes| Refresh[Reobserve affected controls]
    Repair -->|No| Park
    Write -->|Pending or unverifiable| Park
    Write -->|Form changed| Refresh
    More -->|Required blocker| Park
    Refresh --> Match[Return to steps 2 and 3]
    More -->|No action left| Audit{Readiness passes?}
    Audit -->|Yes| Review[Hand off for Review]
    Audit -->|First correctable gap| Refresh
    Audit -->|Unresolved| Park
```

- Inspect existing values, skips and remaining actions first. An already complete draft can reach the final audit without any new write.
- Before an action, recheck the visible posting, intended profile and live control against current authority. Guided requires the applicable post-readiness pass. Autofill and Campaign recheck authorization at each action group. Campaign checks each saved answer through the broker. A changed scope invalidates the affected proposal and approval.
- Stop before any explicit or implied assent, including an upload or navigation that accepts terms. A timed grant or stored preference cannot approve it. Apply the [live consent rules](../../../skills/job-apply/references/consent-intents.md). Hand off unresolved decisions.
- Verify each write against the actual control, including after transitions and uploads. Check file type, size and identity before upload and acceptance afterward. A redacted or unreadable result leaves verification open. A failed text or choice entry allows one safe alternate for that control.
- An upload retry requires an explicit rejection, the same ready widget and a fresh [original-name check](../../../skills/job-apply/references/browser.md). Retry once at most. A stalled or pending upload never qualifies.
- Navigate only clearly non-final controls and verify arrival at the intended step. Accumulate earlier steps. If new requirements appear or earlier values clear, invalidate affected decisions and recheck. Keep verified unrelated entries. If a corrected audit fails again on that gap, hand off. Stop if a dependency oscillates or the observed step repeats without progress. Never use Submit as a test.
- Require current inventory, verified active requirements, accounted optional fields, confirmed attachment state, no unresolved validation errors or actions and an untouched final control. Require the [Store readiness checks](../../../skills/job-apply/references/readiness.md) too. Form completeness is still an agent observation.

## 6. Handoff and recovery

```mermaid
flowchart TD
    End[End of attempt] --> Commit{Saved and released?}
    Commit -->|Unknown| Read[Check activity and claim]
    Read -->|Unresolved| Stop[Preserve draft and stop]
    Commit -->|Rejected| Check{Repairable on same claim?}
    Check -->|Yes, once| Retry[Rebuild evidence at step 5]
    Check -->|No| Read
    Read -->|Confirmed released| Outcome
    Commit -->|Yes| Outcome{Saved job state}
    Outcome -->|needs_info| Wait[Park for resolution]
    Outcome -->|awaiting_review| Review[End filling]
    Wait --> Queue[Check authority before advancing]
    Review --> Queue
    Wait -.->|Explicit resume| Fresh[Fresh preflight in step 1]
    Review -.->|Approved restart| Fresh
    Review -.->|Owner chooses delivery| Send[Step 7]
```

The solid queue path is independent of later owner actions on a parked draft. An interrupted or revoked run stops after reconciliation. Confirm a durable handoff using the original post-acquisition attempt revision. Reconcile the recorded status, blockers and release before advancing. Never guess release after a timeout or refresh a stale revision just to force a write. A correctable rejection such as `optional_field_review_required` retains the claim. Revisit the listed controls on that attempt and rebuild the evidence once. If a broker is lost, the claim remains until the owner authorizes an exact [expired-claim reset](../../../skills/job-apply/references/recovery.md) to `needs_info`. Preserve any delivery hold.

| Event | Next allowed action |
|---|---|
| Required blocker, manual gate or exhausted repair | Preserve tab, entries, pending fields and attachment. Save `needs_info` with a value-free checklist and release before waiting. |
| Successful Review | Save `awaiting_review` and release. Consume a one-job Autofill grant only on this durable handoff. |
| More jobs | Continue only a separately authorized Guided batch or an active Campaign with an eligible next job. Re-read progress and stop when authority ends. |
| Non-sensitive pending answer | Resolve only an explicitly confirmed, accepted answer against current job, session and answer revisions. Remaining blockers keep the job parked. A Ready result alone cannot authorize resumption. |
| Sensitive, manual or use-once resolution | On explicit resume, repeat Guided browser, account and draft checks before selection. Acquire a fresh claim and check authority. A sensitive reference can remain pending into the new attempt. Clear it only after verified live resolution or proof the question is gone. |
| Owner wants to edit a reviewed job | Check for delivery, preserve the draft and use [review restart](../../../skills/job-apply/references/recovery.md). Invalidate old approval and rebuild current readiness. |
| Lost process or late result | Read the Store and broker first. Discard duplicates and stale outputs. Inspect the browser before deciding whether an action happened. Reconcile possible submission through step 7. |

Derive both pending references and the [remaining-action checklist](../../../skills/job-apply/references/application.md#durable-to-do-checklist-for-a-needs-attention-handoff) from the same control inventory. Each outstanding action belongs in one place. Preserve multiplicity. Before dispatch, flag unmapped actions or more than 32 checklist entries. Rebuild if possible, otherwise stop and reconcile the claim. Compare the saved checklist against open controls after release. Never silently truncate or claim Review.

## 7. Delivery

Delivery is an optional, separate workflow after Review. The native submission guard owns the approval, attempt, expiry and delivery evidence. Filling workers cannot send.

```mermaid
flowchart TD
    Review[Verified Review] --> Choice{Owner decision}
    Choice -->|Wait| Keep[Stay at Review]
    Choice -->|Personal send| Owner[Wait for owner confirmation]
    Choice -->|Agent send| Guard{Guard outcome?}
    Guard -->|First claim denied| Keep
    Guard -->|Claim unclear| Hold[Hold and inspect]
    Guard -->|Claim issued| Last{Final recheck?}
    Last -->|Pass| Click[One click for this claim]
    Last -->|Fail| Uncertain[Record uncertainty]
    Click -->|Receipt| Record[Reconcile outcome]
    Click -->|No proof| Uncertain
    Owner -->|Confirmed| Record
    Owner -->|Unclear| Hold
    Uncertain --> Hold
    Hold -->|New receipt| Record
    Hold -->|Eligible interruption| Recover[Recheck full draft and preview]
    Recover -->|Fresh approval| Retry{Retry claim?}
    Retry -->|Issued| Last
    Retry -->|Missing| Pause[Remain on hold]
    Recover -->|Blocked| Pause
    Record -->|Applied| Applied([Applied])
    Record -->|Drift| Pause
```

Follow the [submission protocol](../../../skills/job-apply/references/submit-after-approval.md). Only the top-level agent with the global switch enabled, current preview and exact owner approval may request a claim. Check destination, fingerprint, revisions, prior delivery and claim deadline immediately before clicking. A claim mismatch or timeout after acquisition is uncertain even if the click was never observed. An unknown claim response or evidence of any previous attempt requires a hold and guard inspection before any further action. A denied retry stays on hold. Reassess only when new evidence arrives. An absent confirmation cannot by itself justify a retry.

- **Manual verification.** Record uncertainty first. Keep the original draft open for the owner. Recheck the same posting for explicit delivery evidence on return. Bind any late receipt to the original claim. Completing an email code prompt alone cannot establish delivery or qualify for retry.
- **One guarded recovery.** Require an expired first uncertain attempt, no delivery evidence, the same posting and draft, and an interruption accepted by the [existing guard](../../../skills/job-apply/references/submit-after-approval.md#recover-one-interrupted-application). An explicit missing-field rejection permits only the authorized correction of one empty text or single-choice field. For an interrupted post-click CAPTCHA only, the owner must clear it. The guard requires the applicable permission, a matching draft with only the permitted filename restoration if needed and explicit duplicate-risk acceptance.
- **No automatic resend.** Reobserve the full form, verify any permitted change, preview again and obtain fresh exact retry approval. Recheck for receipts and obtain a fresh submission claim. A second unresolved attempt stays on hold. No third agent attempt. A receipt with revision drift requires reconciliation, never another click.

## 8. Architecture decision

**Start with plain TypeScript.** The Codex session runs a skill when the plugin requests language or browser work. A pure function, `transition(state, event)`, returns the next state and at most one requested action. A tool verifies revisions and authority before it accepts results or permits an action. The host runs the skill. A chat message or requested action cannot prove a write succeeded.

```mermaid
sequenceDiagram
    participant A as Codex session
    participant T as TypeScript tools
    participant S as Job Apply Store
    A->>T: Request next step
    T->>S: Check revisions and reserve first operation
    S-->>T: Current request and ID 1
    T-->>A: Extract using schema and ID 1
    A->>T: Return form JSON with ID 1
    T->>T: Validate structure and evidence links
    T->>S: Check revisions and consume ID 1 once
    opt Current and repairable
        S-->>T: Reserve repair and issue ID 2
        T-->>A: Error path, rule, evidence reference and ID 2
        A->>T: Return repaired JSON with ID 2
        T->>T: Revalidate result
        T->>S: Check revisions and consume ID 2 once
    end
    S-->>T: Report accepted or rejected transition
    alt Valid and current
        T-->>A: Decisions and next permitted action
    else Stale, duplicate or exhausted
        T-->>A: Stop and reconcile or hand off
    end
```

This example shows one possible repair. The same bounded check applies after every repair. Each dispatch gets its own operation ID within the same request. Consume an accepted result and reserve any next operation together. Stale or duplicate results cannot spend a second attempt. An uncertain reservation requires status reconciliation before dispatch. If the session ends, an authorized session can ask for the next step again. No background agent is assumed.

| Boundary | Responsibility |
|---|---|
| TypeScript | Choose the transition, validate structures and references, evaluate supported rules, count attempts and return an explicit reason when blocked. |
| Agent skills | Read and repair extractions from evidence, explain gaps, collect replies and report browser observations. A single session can perform these roles. |
| Existing owners | The Store keeps canonical facts, jobs and sessions. The broker owns filling claims. The submission guard owns delivery attempts. |

**Proposed continuation.** Keep a versioned, value-free reference to pending work only where an existing record cannot represent it. Bind the phase, operation ID, source and expected revisions, last error identity and consumed budget to the exact job or extraction request. Reserve the attempt before dispatch. Accept the matching result once. Use closed error codes and opaque IDs. Keep values and labels out of the [live control inventory](../../../src/contracts/workspace/claim-session-readiness.ts). Clean up temporary extracts and one-use replies on every exit. Reobserve when evidence is gone. Never replay browser actions from saved state.

**Why this choice.** Each attempt has one active write path. Both extractors use the same repair rules. Existing [claims](../../../src/workspace-core/claims.ts), [pending-answer resolution](../../../src/workspace-core/pending-answers.ts) and [résumé fact handling](../../../src/workspace-core/resume-facts.ts) already own most durable transitions. The installed [Store and CLI](../../../docs/runtime-support.md) run without an npm install. Any new runtime dependency would need a packaging plan.

**Independent review.** The reviewer examined the workflow before and after seeing this design. They preferred plain TypeScript because an attempt has one active action at a time. Their review added three safeguards. Preserve budgets across replacement requests, reconcile lost claim responses, and reject late results after a pause. A separate review checked the current intake and delivery rules. The library decision is a design recommendation. No competing implementations have been benchmarked.

**When to reconsider.** [XState parallel states](https://stately.ai/docs/xstate/v5/parallel-states) make coordinated interruption of multiple active branches easier to express. Prototype it if two independently waiting branches need shared cancellation, or if two reproducible event-order bugs survive the same recovery tests. Compare the same traces, packaging and recovery behavior. [Restored actors can restart invocations](https://stately.ai/docs/xstate/v5/persistence). Keep external effects behind the existing guards in either design.

## 9. Acceptance traces for implementation

These are proposed checks. No new runtime behavior ships with this design.

| Trace | Evidence required |
|---|---|
| Malformed form JSON, then corrected | Same source, one repair, valid inventory, no candidate question. A repeated identical error blocks. |
| Unreadable required marker | Inspect the live form. If still unknown, preserve the draft and hand off. |
| Candidate correction arrives during extraction | Reject the delayed commit against the fact revision read at dispatch, including explicit absence. Show the correction intact. |
| Current sponsorship no, future missing | Ask once about the future in the applicable scope. A one-use reply leaves a second employer unchanged. |
| Selected résumé with unknown size | Match the file. Check size before upload. Require proof of acceptance afterward. |
| Upload clears a verified field | Recheck dependent controls and repair at most once. Masked readback cannot count as verified. |
| Blocked job followed by an eligible job | Preserve the first draft, reconcile the exact remaining actions and confirm release before starting the next job. A rejected handoff stops advancement. |
| Paused between dispatch and result | Reject the late result as a transition, inspect possible side effects and require fresh authority. |
| Interrupted after a write | Restore by observation. Reject duplicate result events. Never dispatch a second write without evidence of failure and authority. |
| Review changed or permission expired | Invalidate stale intent. No final click. A consumed submission claim goes to reconciliation. |
| Missing receipt after click | Record uncertainty. Check for prior delivery. Only the exact guarded one-retry path can lead to another click. |

Measure extraction fidelity, correct answers, avoidable questions, unresolved work and actual browser verification separately. Use development evidence only. Leave all six holdouts sealed.
