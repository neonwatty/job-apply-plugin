# B · Implement the candidate extractor

[Pilot results](pilot-01.md) · [Implementation sequence](implementation-plan.md) · [Contract](candidate.md) · [Fixed schema](../application-collection/schema-01/candidate.schema.json) · [Proposal](candidate.proposal.example.json) · [Reviewed example](candidate.example.json)

**Goal.** Extract evidence-backed proposals, measure what the applicant would have to correct and supply the matcher with a reviewed profile. Preserve an explicit no, an unknown and a refusal as different states.

**Owner B** can work without any employer form. Assigned `allowed_files` under `tools/application-training/` are `skills/candidate-extractor/SKILL.md`, `candidate.ts`, `review.ts` and `candidate.test.ts`. Use the [shared setup](implementation-plan.md#0--shared-work). The coordinator owns the private inputs and scoring key.

```mermaid
flowchart TD
    S[Authorized evidence] --> E[Candidate skill]
    E --> V{Validate proposal}
    V -->|Invalid| R[Bounded repair]
    R -->|Budget left| E
    R -->|Exhausted| X[Block this extraction]
    V -->|Valid| Q[Score original proposal]
    Q --> O{Review exact changes}
    O -->|Approved for reuse| P[Reviewed snapshot]
    O -->|One use| T[Temporary snapshot]
    O -->|Uncertain or stale| H[Hold affected facts]
    T --> M[Match in scope]
    P --> M
```

## Build in this order

- [x] **B1 · Pin one source set.** Use the [shared request](README.md#shared-handoff). Record source kind, revision, date and resolvable locators. Bind the target profile and expected base revision or explicit absence. For a managed résumé, also bind its identity, content, request and base fact revisions. Keep the file selection separate from its text.
- [x] **B2 · Write the skill.** Extract from the authorized source alone, following the v0.1 field dictionary and [scope rules](README.md#shared-scope). Preserve record identity, precision, evidence ownership and uncertainty. Return candidate facts and role evidence. New values are proposals. Omit unsupported claims or mark unknown. Keep prior corrections and the answer key outside the extraction prompt.
- [x] **B3 · Implement `validateProposal(request, sources, body)`.** Use shared parsing and schema validation. Reject self-confirmation, duplicate IDs across both arrays, impossible dates, bad bounds, wrong horizon, unsupported source kind, missing record or broken locator. Check credential intervals, quantities and units when stated. Review evidence support independently. A pointer to an unrelated passage can satisfy structural checks.
- [x] **B4 · Implement `reviewProposal(base, draft, review)` in memory.** Require a review bound to the exact draft and unchanged base. Apply only selected, supported facts. Leave unrelated entries and explicit clears intact. Record source and provenance for corrections. Omission cannot delete an item. A stale base or conflicting update blocks dependent use. A replacement document invalidates evidence tied to that revision.
- [x] **B5 · Isolate one-use answers.** Separately test one application-only reply and a reusable, explicitly approved amendment. Use a fresh temporary profile ID with citable facts for a one-use reply. Bind to the base, form, recipient and purpose. Discard on expiry, drift or exit. An unsure or declined answer becomes a hold for the pending request, including repeats. Keep these exercises outside the résumé-only comparison.
- [x] **B6 · Run blind.** One fresh reader per fictional résumé produces a draft. Score before review. A different reviewer may accept or withhold proposed items using the source, without adding omitted facts, repairing values or consulting the answer key. Record necessary corrections separately. Reuse the resulting snapshot at both employers. Full offline permission applies to supported reviewed facts.

## Focused acceptance tests

| Check | Required outcome |
|---|---|
| Approve the three example proposals without changes | The reviewed result equals the published snapshot exactly. Directly returning that snapshot from the skill fails. |
| Explicit current sponsorship no, no future claim | Preserve boolean false and leave future open. Reject a quoted boolean, missing horizon or scope inherited from the target job. |
| Two jobs and an address, records reordered | Keep employer, dates and address components tied to their source records. Reject an orphan country component. |
| Incomplete date or a team result | Retain stated precision and ownership. Do not invent a year or credit the individual with the whole result. |
| A correction arrives after dispatch or after review | Detect drift including an absent base becoming present. Preserve the correction and unrelated fields. |
| Reply approved only for employer A | Resolve that scope once. The original profile at employer B stays unchanged. Reuse requires a separate decision. |

## Definition of done

**Implementation.** [Focused checks](implementation-plan.md#verification-commands) pass. Unreviewed, stale or out-of-scope values cannot enter the reviewed input. No durable profile, PDF, résumé preference or browser draft changes. A later Store adapter must verify the dispatch-time fact revision at write time. The current [résumé workflow](../../../../src/workspace-core/resume-facts.ts) needs its own integration check for that property.

**Evidence.** Score all three source sets against the independently frozen references. The [prior comparison](../application-collection/schema-01/interfaces-01/README.md#b--reading-the-candidate) had 65 typed targets and 30 role checkpoints. Reconcile any reference changes. Report supported and missed facts, unsupported additions, wrong scope or attribution, lost precision, invalid citations and edits needed per candidate. Count extra supported claims separately. A false confirmation, lost correction, one-use leak or unsupported value reaching the matcher blocks expansion.
