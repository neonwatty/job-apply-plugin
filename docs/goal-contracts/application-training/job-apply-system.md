# Job Apply system map

[Workflow state machine](job-apply-state-machine.md) · Follow the transition rules, repair loops and independent architecture review.

[Evaluation](README.md) · [Interfaces](#interfaces) · [Matching](#matching) · [Feedback](#feedback) · [Recovery](#recovery) · [Delivery](#delivery) · [Parallel checks](#parallel-checks)

**Three records connect the proposed system.** The application form records what the employer asks. The candidate profile holds reusable knowledge. The attempt links each question to a decision and records whether the browser retained the answer.

```mermaid
flowchart TD
    Material[Candidate material] --> C[Extract, validate and confirm]
    Views[Browser views] --> A[Extract and validate form]
    C --> P[Candidate facts]
    A --> F[Ordered controls and requests]
    P --> M{Deterministic match}
    F --> M
    M -->|Ask| Ask[Park and clarify]
    Ask --> Reply[Validate reply and reauthorize]
    Reply --> M
    M -->|Answer| Act[Authorize, fill and verify]
    M -->|Inspect| Recheck[Inspect and re-extract]
    M -->|Defer| Hold
    M -->|Skip| Skip[Record reason]
    Act -->|Changed form| Recheck
    Recheck --> M
    Act -->|Blocked| Hold[Preserve draft and release]
    Act -->|Ready| Review([Stop at Review])
    Review -.->|Separate owner decision| Delivery[Verify delivery or hold]
    classDef record fill:#def3ef,color:#063e3d,stroke:#248179
    class P,F,Review record
```

The user selects the job, managed résumé and permitted actions. One agent in Codex or Claude Code can perform several roles. ChatGPT support is proposed. The profile also serves [job search and gap assessment](agent-tasks.md).

## Interfaces

The [implementation contracts](implementation-contracts/README.md) define the two JSON inputs and one decision per observed control, including inactive controls. The form reader returns observation and interpretation in one response.

Agents extract evidence and interpret requests. TypeScript validates both records, resolves supported operations over shared keys and identifies gaps. The product enforces revisions, permissions and readiness. The proposed handoffs use the [study vocabulary](application-collection/schema-01/shared-vocabulary-audit.md) of [71 candidate fields](application-collection/schema-01/fields.csv) and [26 context codes](application-collection/schema-01/contexts.csv). [Occupation topics](application-collection/schema-01/phase-04-5/topics.csv) guide evidence lookup.

| Producer → consumer | Minimum information handed over | What stays separate |
|---|---|---|
| Form reader → interpreter | From ordered text snapshots and screenshots, return each control’s ID, step, group, wording, instructions, type, required state, conditions, options and source view. | Keep the parent ID, row optionality, field requirement within a row and trigger separate. Flag sampled menus and unseen states. |
| Interpreter → matcher | Reference the original control. Return requested concepts, polarity, alternatives, time and scope. | Mark each qualifier explicit, inherited with a citation, or unresolved. Keep guesses out of the original question. |
| Profile extraction → candidate review → matcher | Extract from authorized résumés, profiles and saved answers. Return reviewed facts with record ID, value, status, scope, dates and a pointer into the source revision. | Distinguish unknown, false, explicitly absent and conflicting. Preserve candidate corrections when sources change. |
| Matcher → attempt | Per control, cite the facts and propose an exact value or choice. Otherwise name the gap, who can resolve it and the next action. | A proposal alone establishes neither permission to enter the answer nor successful entry. |
| Attempt → filling agent | Pass only the permitted action, exact current control, proposed answer or selected file revision and applicable approval. | Recheck the actual form and permission before acting. Keep unsupported or blocked decisions out of the write list. |
| Filling agent → Store | Report verification states, upload acceptance, validation, blockers and optional skips against the current attempt and observation revisions. | The live inventory contains only control ID, role and required flag. Keep labels, values and evidence out of it. |

**How the pieces join.** Track one decision per control occurrence in a job attempt. Pin the form, vocabulary, profile and source revisions. Link each private occurrence to the live control ID and observation revision. Two fields labeled “Email” can share a fact and still require separate verification. The existing Store owns durable job and profile updates.

**When something changes.** Recheck decisions and earlier controls that depend on a changed answer, scope, option or condition. Renew affected approvals. If the Store rejects a stale update, reread and reconcile. Preserve unrelated facts and draft entries. A [change to the selected résumé or its facts](../../../skills/job-apply/references/intake.md) stops the whole run. Close that run and reconfirm the replacement before restarting.

## Matching

```mermaid
sequenceDiagram
    participant F as Form
    participant P as Profile
    participant M as TypeScript matcher
    participant A as Attempt
    F->>M: Validated controls and requests
    P->>M: Reviewed profile and cited gaps
    A->>M: Fixed context and revisions
    alt Inactive control or allowed optional gap
        M->>A: Skip with reason
    else Known fact but option unseen
        M->>A: Inspect the control
    else Evidence settles the request
        M->>A: Answer with citations and limits
    else Candidate can supply a missing fact
        M->>A: Ask for that detail
    else Already unsure or decision required
        M->>A: Defer and name what could resolve it
    end
```

**Proposed handoff.** The controller supplies the inputs together. The pure matcher performs no lookup outside those inputs. Keep partial evidence with the unresolved field. A supported negative can settle a question. A description that leaves the requested judgment open still needs a decision. The [instruction comparison](application-collection/schema-01/interfaces-05/README.md) measured decisions from agents. Its scores cannot establish how well the proposed function performs.

All 11 rejected proposals in the [development audit](application-collection/schema-01/shared-vocabulary-audit.md) had the expected codes. For example, a “no” about sponsorship today leaves future sponsorship open. The [phone menus](application-collection/schema-01/phase-05i/README.md) looked identical. D52 needed the agent to inspect the options. D29 needed the candidate to confirm the calling country.

**Preserve rules with their source.** Link section instructions and later validation messages to the affected controls. A requirement for unaided writing routes the question to the candidate. A notice about how an employer processes data serves a different purpose. Keep both in the form. Retain a pointer to the original menu when choices are sampled.

## Feedback

```mermaid
flowchart TD
    Ask[Ask for missing details] --> Reply[Candidate reply or correction]
    Reply -->|Unsure or declined| Open[Keep the gap open]
    Reply -->|Specific response| Check{Grounded and in scope?}
    Check -->|Partial, once| Probe[Ask about the missing fact]
    Probe --> Reply
    Check -->|Still unresolved| Open
    Check -->|Yes| Local[Confirm for this use]
    Local -.->|Separate permission to save| Rev{Revision current?}
    Rev -->|Yes| Save[Update approved facts]
    Rev -->|No| Hold[Reconcile with owner]
    Local --> Temp[Temporary profile]
    Temp --> Match[Recheck affected decisions]
    Save --> Match
    Save -.->|If relevant| Edit[Propose a résumé edit]
    Edit -->|Separate approval| Version[New document revision]
```

“Use GitHub here” resolves one Website field. “Use GitHub wherever a portfolio is accepted” can become a scoped preference. Keep [pending questions](../../../skills/answer-memory/references/answers.md) separate. Save only the change the candidate approves, with its source and expected revision. Check sensitive retention and later use separately.

If a reply covers only part of a question, ask for the specific missing fact. If the candidate is unsure, leave it open and identify what could resolve it. Preserve who did the work, the candidate’s own assessment and the limits of any result. The [role comparison](application-collection/schema-01/interfaces-03/README.md) tested one follow-up each on three selected replies.

An application-only reply stays out of the next employer’s inputs. A reusable reply must cover the new question, purpose, employer and date. An ordinary given name leaves a preferred name unknown.

A confirmed project detail can support a proposed résumé bullet. The candidate reviews the edit and separately chooses whether to use the new file in a future run. Past submissions stay unchanged.

## Recovery

```mermaid
flowchart TD
    Plan(Check permission) -->|Allowed| Write(Fill and read back)
    Write -->|Proven entry failure| Refresh(Reassess affected fields)
    Refresh -->|One repair| Plan
    Write -->|All checks pass| Review([Stop at Review])
    Write -->|Cannot verify| Park[Keep draft and report gap]
    Plan -->|Blocked| Park
    Park -->|Released and authorized| Next([Next eligible job])
```

**Selected file.** The matcher can identify a selected résumé revision before the agent knows whether its size and format meet this employer’s rules. Check those constraints before upload, then verify acceptance separately. A file selection alone cannot clear Review.

**Known answer, failed entry.** If an upload clears LinkedIn, restore the approved link at most once and verify again. The [browser rules](../../../skills/job-apply/references/browser.md) allow one safe alternate entry when a write fails. If the value stays masked and cannot be verified, or a repair fails, report a browser blocker. Keep the known answer.

**Missing required answer.** Preserve the draft and hand off as `needs_info` before waiting. Resume only after resolution, explicit reselection and a fresh authorized attempt. A reply alone grants no authority to restart. Continue only with the next independently approved Guided batch job or the next eligible job in an [active approved campaign](../../../skills/job-apply/references/application-automation.md).

**Ready for review.** The [Store checks](../../../skills/job-apply/references/readiness.md) fresh observations across steps. Verify active requirements, confirm uploads, explain optional blanks and clear outstanding actions and validation errors. Stop if any requirement is unclear. Confirm the final button is available and untouched. For either [handoff](../../../skills/job-apply/references/application.md), check Store acceptance and claim release.

## Delivery

```mermaid
flowchart TD
    Review([Review]) -->|Owner sends| Owner[Owner reports outcome]
    Review -->|Agent approved| Guard(Check exact draft)
    Guard -->|Matching claim| Send(Recheck before click)
    Guard -->|Denied before claim| Stop[Return to owner]
    Guard -->|Claim status unclear| Hold
    Send -->|Still matches| Click[One final click]
    Send -->|Cannot confirm| Hold[Hold for reconciliation]
    Click --> Result{Delivered?}
    Owner --> Result
    Result -->|Confirmed| Done([Applied])
    Result -->|Uncertain| Hold
```

Filling workers stop at Review. Agent submission requires the [submission guard](../../../skills/job-apply/references/submit-after-approval.md), the owner setting, exact approval, matching job and document revisions and a fresh draft fingerprint. Record the portal receipt when the agent submits or explicit owner confirmation when the owner submits. A stale job revision requires reconciliation even with a receipt. A lost claim response requires guard inspection before any further action.

Never resend automatically. After an uncertain send, [check for prior delivery](../../../skills/job-apply/references/recovery.md). An explicit missing-field rejection or a qualifying interrupted post-click CAPTCHA can permit [one guarded recovery](../../../skills/job-apply/references/submit-after-approval.md#recover-one-interrupted-application). Follow the [delivery branches](job-apply-state-machine.md#7-delivery) for the separate interruption conditions, full recheck and fresh approval.

## Parallel checks

The [offline pilot](implementation-contracts/pilot-01.md) connects both skills, independent review and the same TypeScript matcher on all four input combinations. See the [implementation plans](implementation-contracts/implementation-plan.md) for worker responsibilities, the four input combinations, required checks and the decision to expand the study.

[Interface evaluation 05](application-collection/schema-01/interfaces-05/README.md) found fewer premature answers but more withheld file selections. Keep the revision experimental. Test whether the matcher can identify a selected file while leaving size validation to the upload step.

[Interface evaluation 04](application-collection/schema-01/interfaces-04/README.md) separates restating existing evidence from asking the candidate for new information. It also tracks whether uncertainty survives the handoff.

[Interface evaluation 03](application-collection/schema-01/interfaces-03/README.md) tests targeted questions on four nursing and six retail requirements. It separates supported answers, partial replies, explicit uncertainty and the cost of a follow-up.

[Interface evaluation 02](application-collection/schema-01/interfaces-02/README.md) follows the same development cases through instruction, reuse and onboarding comparisons.

[Interface evaluation 01](application-collection/schema-01/interfaces-01/README.md) records the five workstreams. The same 13 of 73 answers survived all four input combinations. The next action varied on 11 controls. Keep answer accuracy and the decision to ask, inspect or defer separate.

Use the [six development forms](application-collection/schema-01/shared-vocabulary-audit.md#proposed-next-checks) for three candidates, each at two employers. Freeze the vocabulary, ordered views, one candidate revision per pair and independently reviewed expectations. Keep the six holdouts sealed.

| Work that can proceed independently | Evidence to collect |
|---|---|
| A · Form extraction | Give agents only ordered views. Count missing, invented and misgrouped fields, wrong requirements, lost choices and forms with every requirement recovered. |
| B · [Candidate extraction](knowledge-extraction.md) | Reassess the [fictional résumés](synthetic-v1/profile-v1/README.md) against the current vocabulary. Count supported facts, unknowns guessed, citation errors and corrections lost. |
| C · Matching | Use reviewed inputs. Score usable answers, rejected guesses and gaps by cause. Separately check the nine country cases and ten questions combining facts with context. |
| D · Feedback | Replay the same clarification as use-once and as scoped reuse. Check the second employer, an out-of-scope request, a stale revision and an unapproved document edit. |
| E · Recovery | Trace cleared fields, new steps and unverified uploads in recorded evidence. Check bounded repairs, claim release and authorization to resume. Live browser verification and delivery each need separate approval. |

**Join the results.** Run the same matcher four ways. Start with both reviewed inputs, replace only the form, replace only the profile, then replace both with agent extractions. Count gains and losses by occurrence, report core and each occupation separately, and count forms with every required answer supported. Report browser-verified reviews and confirmed deliveries separately. Independent review precedes integration.

**Maintaining this map.** Use fenced Mermaid here for future Job Apply flows. Update the diagram, handoff and check together when behavior changes. Link experiments to the relevant heading and keep measurements in the study.
