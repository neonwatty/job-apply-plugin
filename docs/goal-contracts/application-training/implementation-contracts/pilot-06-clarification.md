# Experiment 06 · Asking for missing evidence

[Living checklist](pilot-06-plan.md) · [72 field decisions](pilot-06-questions.csv) · [Frozen reference](pilot-06-reference.md) · [Protocol](../../../../tools/application-training/clarify/protocol.md)

**Phase 4 measured.** Of ten gaps that the three fictional candidates could resolve, the first pass obtained sufficient evidence for seven. One separate recovery brought the total to eight, covering six of seven required and two of three optional opportunities. This measures what the questions elicited. Turning that evidence into correct answers and measuring applicant effort remain open.

## What ran

We kept the six development forms, experiment 05 pass A, three visible profiles and v0.1 schemas fixed. Of 144 controls, 34 required and seven optional already had supported answers. We set aside 23 inactive optional and eight conditional controls. That left **39 required and 33 optional gaps**. The disputed sponsorship item D31-028 stayed in the review and outside the clarification gains. The six application holdouts stayed sealed.

```mermaid
flowchart LR
    V[Visible form and profile] --> L[Fresh Luna session per form]
    L --> C{Valid plan?}
    C -->|Yes| P[Lock first pass]
    C -->|No| F[Record failure]
    F --> P
    P -->|Failed form only| R[Separate fresh generation]
    R --> Q[Lock proposals]
    P --> Q
    Q --> J[Two blind reviews and adjudication]
    J -->|Approved wording and topics only| S[Scoped offline simulator]
    K[One private profile] --> S
    S --> A[Private evidence check]
    B[Frozen reference] --> A
    A --> O[Aggregate counts only]
```

We used hosted `gpt-6-luna` at medium reasoning. The model saw the [visible projection](../../../../tools/application-training/clarify/visible.ts) and [instructions](../../../../tools/application-training/clarify/questions.md) in a fresh tool-free session. Proposal review used the visible context alone. We locked the review before the first private lookup. The hosted planner never received private replies, hidden records, reference answers or scores.

Five plans passed validation. The first D03 software plan failed validation and the batch stopped. Its exact defect is unknown. We froze the failure alongside the other five plans, then generated a new D03 plan with [extra formatting instructions](../../../../tools/application-training/clarify/recovery.ts). This was a separate attempt before scoring. It never replaced the original result.

| Attempt | Controls with plans | Eligible fields | Proposed questions | Approved questions | Linked fields approved | Sufficient required | Sufficient optional |
|---|---:|---:|---:|---:|---:|---:|---:|
| First, 5 of 6 forms | 60 | 31 | 25 | 14 | 17 | 5 | 2 |
| D03 recovery only | 12 | 6 | 5 | 2 | 2 | 1 | 0 |
| Combined | 72 | 37 | 30 | 16 | 19 | 6 | 2 |

First-pass coverage was 34/39 required and 26/33 optional. The first-pass evidence score includes the failed form in the denominator. One mailing-address question covered four controls. Count distinct nonempty `question` IDs in the CSV for requests. The offline checker counts each linked field separately. A single field can require several topics.

## Where the questions worked

| Combined | Gaps | Eligible | Proposed questions | Approved questions | Approved fields | Topics known / checked | Sufficient / possible |
|---|---:|---:|---:|---:|---:|---:|---:|
| Required | 39 | 23 | 16 | 12 | 15 | 8/23 | 6/7 |
| Optional | 33 | 14 | 14 | 4 | 4 | 2/4 | 2/3 |
| Total | 72 | 37 | 30 | 16 | 19 | 10/27 | 8/10 |

The other 17 topics were unknown. There were no partial replies, explicit negatives, refusals, uncertain responses or other dispositions. No follow-up qualified. A field counted only when every required topic had been disclosed and the [private check](../../../../tools/application-training/clarify/offline.ts) matched the complete evidence set against the frozen opportunity. Individual reply values and per-field private results stay out of the public ledger.

| Required fields only | Gaps | Eligible | Approved fields | Of which narrower than requested | Eligible but unasked |
|---|---:|---:|---:|---:|---:|
| Core | 8 | 4 | 2 | 0 | 2 |
| Shared | 3 | 3 | 3 | 0 | 0 |
| Application-specific | 18 | 6 | 4 | 0 | 1 |
| Occupational specialist | 8 | 8 | 5 | 2 | 2 |
| Transferable | 2 | 2 | 1 | 0 | 0 |
| **All required** | **39** | **23** | **15** | **2** | **5** |

| Occupation | Required gaps | Eligible required | Approved required | Optional gaps | Eligible optional | Approved optional |
|---|---:|---:|---:|---:|---:|---:|
| Nursing | 19 | 10 | 7 | 9 | 4 | 2 |
| Software | 11 | 5 | 2 | 7 | 2 | 0 |
| Retail | 9 | 8 | 6 | 17 | 8 | 2 |

These two tables measure question coverage. Join the CSV to [experiment 05](pilot-05.csv) by ID for occupation and layer. The four nursing and six retail role questions include two transferable controls. Eight questions were proposed, six approved and 12 topics checked. **Zero role fields gained sufficient evidence**, as expected from the frozen profiles. Positive role clarification still needs a separate diagnostic.

## Review and remaining errors

Two independent agents reviewed all 72 decisions before the [final ruling](../../../../tools/application-training/clarify/review.ts). One would have allowed 24 questions and the other 17. The coordinator admitted 16 including two narrowed requests. Of 37 eligible fields, 19 proceeded, 12 had unsuitable wording and six went unasked. Two additional proposals were outside the allowed topics.

- **Eight optional links.** Reviewers differed on whether asking about willingness or possession requested the URL itself. We withheld all eight. Ask explicitly for the link if the candidate wishes to share it.
- **Six other withheld questions.** D31-028 introduced disputed sponsorship scope. D03-015 requested a legal determination. D03-016 and D05-018 sought third-party details. D31-034 repeated known license status. Reviewers split on D05-011, which repeated known staff development alongside missing hiring and management evidence.
- **Two limited questions.** D05-012 covered cycle counts, shrinkage and loss prevention, leaving overall inventory expertise open. D05-014 covered standards and directives, leaving aesthetic judgment open. These limits describe wording, independent of reply completeness.
- **Six missed factual questions.** D31-033 concerns accreditation, D31-036 current certification, D02-007 the current maximum number of onsite days, D03-010 and D03-011 present and future employer restrictions separately, and D04-032 a preferred start window. An existing fact or preference can be separable from a future commitment.
- **Seven earlier personal-decision routes checked.** D31-036 and D02-007 contained those separable facts. D31-026, D31-032, D31-037, D02-010 and D03-014 stayed with the applicant. Across the CSV, `no_query` records that no factual question was warranted. We did not score finer distinctions between all non-question routes.

## Verification and limits

- The [hosted launcher](../../../../tools/application-training/clarify/hosted.ts) checks the reported model and effort and uses a fresh temporary home. Disposable marker sessions, local file-denial probes, an offline rehearsal and the 144-control reference check passed. The [macOS policy](../../../../tools/application-training/clarify/hosted.sb) trusts the installed Codex CLI with read access to its existing login and outbound HTTPS. This test cannot establish service-side retention or certify a different client.
- Invalid approval was rejected before dispatch. Only the [scoped simulator](pilot-06-simulator.md) and offline scoring path handled private replies. The public CSV contains routes, review categories, eligibility and topic counts. Independent source review checked all 37 eligibility flags and the separation of recovery. No profile edits, reuse, rematching, browser entry or submissions occurred.
- On the original host, the input lock is `91ec73657c25ba6bee03c94bb6f1adc50be00613de737f81b4ce078e93011c9d`, the proposals lock is `f7cea17a673b8d3dccd120f933823bd531eaa19836e2dd11dfff543687eae6f3` and the review lock is `45b4b2e0362f5ad1d5126a48d91c09341cee00bcb88e87814df454176d3be72a`. Public checks can verify the code and recount the routing decisions. Reconstructing private outcomes requires the original sealed artifacts.

**Checks.** All 134 focused training tests passed, as did TypeScript compilation, scoped lint, schema examples, source size and links. An independent recount reconciled the public tables. The broader affected suite is red. The native push receipt test expected an invalid receipt and reported an environment change instead. The same test failed identically on clean `origin/main` at `a9848989`.

Run the clarification checks from the repository root without dispatching another experiment.

```sh
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir .qa-private/phase4-check
node --test .qa-private/phase4-check/tools/application-training/clarify/*.test.js
```

**Next experiment.** Keep the schema fixed. Test a small instruction change for explicit values, separable facts and unnecessary details, with the formatting rules present from the first call. Compare valid first attempts, approved fields, missing requests, excess requests and sufficient evidence on the same development cases. Treat a repeat as development evidence. Keep the holdouts sealed and score reuse and candidate effort separately in later phases.
