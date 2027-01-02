# Experiment 06 · Phase 4.1 clarification comparison

[Checklist](pilot-06-plan.md) · [Baseline](pilot-06-clarification.md) · [Original decisions](pilot-06-questions.csv) · [Revised decisions](pilot-06-questions-v2.csv) · [Comparison rules](../../../../tools/application-training/clarify/repeat.md)

**Keep the original instructions.** The revised version elicited enough evidence for **1/10** recoverable fields on first attempts, down from **7/10**. It asked better questions about optional links. It also produced two invalid plans and eight questions outside the permitted scope. Hold Phase 5 until the required fields are reliable.

## First attempts across all six forms

| Measure | Original first | Revised first | Original including recovery |
|---|---:|---:|---:|
| Valid plans | 5/6 | 4/6 | 6/6 |
| Gaps with a plan | 60/72 | 52/72 | 72/72 |
| Eligible fields lost to invalid plans | 6 | 12 | 0 |
| Eligible fields left unasked on valid plans | 4 | 0 | 6 |
| Distinct questions proposed | 25 | 33 | 30 |
| Distinct questions approved | 14 | 21 | 16 |
| Rejected questions | 11 | 12 | 14 |
| Of those, outside eligible scope | 1 | 8 | 2 |
| Eligible fields with an approved question | 17/37 | 21/37 | 19/37 |
| Of those, narrower than the full field | 2 | 5 | 2 |
| Required fields with sufficient new evidence | 5/7 | 0/7 | 6/7 |
| Optional fields with sufficient new evidence | 2/3 | 1/3 | 2/3 |
| **All fields with sufficient new evidence** | **7/10** | **1/10** | **8/10** |

The earlier counts of six omissions and 14 rejections included a separate D03 recovery. We compared the first attempts directly and preserved the recovery result for context. No revised attempt was retried. The original mailing address grouped four fields in one request. Every new request concerned a single field.

```mermaid
flowchart LR
    A["6 fresh Luna sessions · 72 gaps"] --> B{"Valid plan?"}
    B -->|D01 and D03| C["20 gaps lost · 12 eligible"]
    B -->|4 forms| D["52 gaps with a plan"]
    D --> E["19 without a request · none eligible"]
    D --> F["33 questions reviewed independently"]
    F --> G["12 withheld · 8 ineligible and 4 unsuitable"]
    F --> H["21 admitted · 16 full and 5 limited"]
    H --> I["25 topics checked offline"]
    I --> J["1 optional field supported · 0 required"]
```

## What changed on the four comparable forms

D31, D02, D04 and D05 produced valid plans in both runs. Their 52 open fields include 15 eligible required fields and ten eligible optional fields. Counting only these forms isolates changes in question coverage from the loss of D01. The original private receipt combines five forms. It cannot establish a separate evidence score for these four, and we did not reopen the original lookup.

| Questions and linked fields | Original | Revised |
|---|---:|---:|
| Proposed requests | 22 | 33 |
| Required fields with full approval | 7 | 6 |
| Required fields with limited approval | 2 | 5 |
| Optional fields with full approval | 2 | 10 |
| Rejections on eligible fields | 10 | 4 |
| Requests on ineligible fields | 1 | 8 |
| Eligible fields left unasked | 4 | 0 |

- **Gains.** Eleven fields gained approval. Seven requests now explicitly sought the URL. The others asked for a preferred start window, accredited graduation, missing management duties and referral status without naming another person.
- **Losses.** One previously approved question on these forms lost approval. The salary question omitted the annual period and tied the request to the advertised range. Two independent reviewers differed on this one of 33 questions. The coordinator withheld it. Across all six forms, D01 accounted for six more lost approvals.
- **Narrower scope.** Five retail questions covered only part of the form requirement. Two fell from full to limited coverage. One asked about high-volume leadership without total management tenure. Another covered profit and loss responsibility without consistent performance against targets. The inventory question also covered fewer topics than before.
- **Overreach.** Review stopped eight ineligible requests involving missing location choices, a conditional relocation field, age, an authorization declaration, ambiguous sponsorship, a commuting commitment and a personal exercise. Four otherwise eligible requests repeated license status, bundled present certification with a future promise, asked for an attendance commitment or left the pay period unclear.

## Where coverage changed

These counts measure approval to ask a question. A limited approval counts once. A failed plan earns zero. The denominator includes every eligible field, even on failed forms.

| Required layer | Eligible | Original approved | Revised approved | Revised limited | Eligible lost to invalid plans |
|---|---:|---:|---:|---:|---:|
| Core | 4 | 2 | 0 | 0 | 4 |
| Shared | 3 | 2 | 0 | 0 | 3 |
| Application-specific | 6 | 3 | 3 | 0 | 1 |
| Occupational specialist | 8 | 5 | 6 | 3 | 0 |
| Transferable | 2 | 1 | 2 | 2 | 0 |
| **Required** | **23** | **13** | **11** | **5** | **8** |
| Optional, unrated | 14 | 4 | 10 | 0 | 4 |

| Occupation | Original required | Revised required | Original optional | Revised optional |
|---|---:|---:|---:|---:|
| Nursing | 7/10 | 4/10 | 2/4 | 2/4 |
| Software | 0/5 | 0/5 | 0/2 | 0/2 |
| Retail | 6/8 | 7/8 | 2/8 | 8/8 |

The two invalid plans account for **all seven eligible core and shared requirements**. The validator discarded those responses without saving the failing rule. We cannot identify the exact defect or separate prompt effects from run-to-run variation on this single comparison.

## Evidence and integrity

The [controller](../../../../tools/application-training/clarify/repeat.ts) verified the original visible packets, model, effort, validator and program versions. Each hosted `gpt-6-luna` session at medium reasoning received the same visible packet with [revised instructions](../../../../tools/application-training/clarify/questions-v2.md). The [original instructions](../../../../tools/application-training/clarify/questions.md) remain unchanged. The 144-control reference reproduced exactly and both isolation rehearsals passed.

Two independent agents reviewed the locked wording before lookup. They agreed on 21 approvals including five topic limits and 11 rejections. A separate review confirmed all grants against the public policy. A wrong approval failed before dispatch. The [locked adjudication](../../../../tools/application-training/clarify/repeat-review.ts) authorized one offline measurement. The simulator returned one known and 24 unknown topics. No partial reply qualified for follow-up. All 12 topics checked across eight occupational fields lacked evidence, consistent with the original negative cases. No model received a private reply or hidden candidate record. No unauthorized disclosure was observed.

These results measure available evidence after review. The study made no profile changes, filled no forms and measured no time savings. The six holdouts remain sealed. This is one development comparison. The public tables support a recount of questions, scope and review outcomes. Private evidence totals require the original host.

| Original-host record | Digest |
|---|---|
| Input lock | `32da5a1d02ebab4649165ea715f613d74f9e8920186b84b586f8bdace237bc4c` |
| Locked attempts | `b18db89246b0d34a2e61505ee43b5db36b7d624fd8a9bbb62f4ba8e15b7dcf63` |
| Review approval | `11bd088add5af2fb38cdfd3f25e8ead25b5d8b3afae352be22c9e334052ccd0f` |

## Verification

All 138 focused checks passed, including the [comparison tests](../../../../tools/application-training/clarify/repeat.test.ts). The original host verified the locks, CSV, approval and receipt without another lookup. An independent public recount confirmed the six-form and four-form tables. TypeScript compilation, scoped lint, links, source size and fixed-schema examples passed. The affected suite remains red. The native push receipt test expected an invalid receipt but observed an environment change. The identical failure reproduced on clean `origin/main` at `a9848989`.

Run the comparison checks without issuing a model request or contacting the simulator.

```sh
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir .qa-private/phase41-check
node --test .qa-private/phase41-check/tools/application-training/clarify/repeat.test.js
```

## Decision

Retain Phase 4 as the baseline. Before another wording experiment, record which structural rule failed without retaining candidate values. Test one bounded repair on validation errors, preserving first-attempt scores. Then test the explicit optional URL instruction in isolation. Require valid plans on all six forms, no out-of-scope disclosures and preservation of required coverage before considering a change. Keep candidate updates and rematching separate.
