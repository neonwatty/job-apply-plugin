# Experiment 06 · Repairing grouped decisions

[Checklist](pilot-06-plan.md) · [Field decisions](pilot-06-questions-v6.csv) · [Previous results](pilot-06-evidence.md) · [Protocol](../../../../tools/application-training/clarify/split.md)

**No grouping error recurred in the two fresh passes.** The new repair added zero measured evidence. Both passes reached review on all six forms, one after the existing Luna retry. We can verify how the repair behaves in controlled checks. Its effect on naturally occurring errors remains open.

## The repair boundary

```mermaid
flowchart TD
    L["One Luna draft"] --> V{"Validate entire plan"}
    V -->|Valid| R["Independent question review"]
    V -->|One grouped non-question| S["Expand IDs in order with the same route and null question"]
    S --> C{"Entire plan now valid?"}
    C -->|Yes| R
    C -->|No| E["Use original error and draft for retry only"]
    V -->|Other repairable failure| E
    E --> B{"Retry still available?"}
    B -->|Yes| M["One fresh Luna repair"]
    M --> V
    B -->|No| H["Count failed plan"]
    V -->|Integrity or unclassified failure| X["Stop before scoring"]
    L -->|Transport failure| X
    M -->|Transport failure| X
    R --> P["Lock approved topics and score once offline"]
```

[The repair](../../../../tools/application-training/clarify/split.ts) handles one row with a null question and a shared route of `defer`, `inspect` or `applicant`. It never splits a real question, changes the route or supplies a missing decision. The original validator must accept the whole expanded plan. Any other defect, including a second grouped non-question, preserves the original failure and the original repair request.

[Focused tests](../../../../tools/application-training/clarify/split.test.ts) cover two and three IDs across all three routes, question wording and warning positions, mixed failures and retry limits. Separately, we combined each adjacent pair of same-route non-questions in the valid plans, one pair at a time. All **36/36** transformations recovered the exact original parsed decisions and warnings. These checks generated no candidate questions or evidence credit.

The original D01 failure from Phase 4.4 cannot be replayed. We retained its digest and failure code and discarded the rejected draft. The retained error code cannot establish that grouping was its only defect.

## Evidence from the new runs

Both runs used the six development applications and three synthetic candidates from [Phase 4.4](pilot-06-evidence.md). Each form started in a fresh, tool-free hosted `gpt-6-luna` session at medium reasoning. We kept the prompt, input packets, schemas and eligibility fixed. Pass A was primary. Pass B measured repeatability. Both validators gave the same decision on all 13 responses, counting the one model retry.

| Measure | A first | A after retry | B first and final |
|---|---:|---:|---:|
| Forms reaching review | 5/6 | 6/6 | 6/6 |
| Gaps covered by valid plans | 60/72 | 72/72 | 72/72 |
| Distinct questions proposed | 20 | 22 | 29 |
| Distinct questions approved | 9 | 11 | 15 |
| Questions withheld | 11 | 11 | 14 |
| Eligible fields on failed plans | 6 | 0 | 0 |
| Eligible fields unasked on valid plans | 9 | 10 | 7 |
| Eligible fields with unsuitable requests | 10 | 10 | 9 |
| Eligible fields approved | 12/37 | 17/37 | 21/37 |
| Topics checked | 15 | 20 | 25 |
| Known / unknown topics | 6 / 9 | 6 / 14 | 8 / 17 |
| Required evidence sufficient | 4/7 | 4/7 | 5/7 |
| Optional evidence sufficient | 2/3 | 2/3 | 2/3 |
| **Total evidence sufficient** | **6/10** | **6/10** | **7/10** |

A first response for the retail form D04 had incorrect top-level keys. One model retry recovered the plan. It added two approved questions for five optional fields. All five topics were unknown. No failed plans remained. B needed no retry. Neither pass produced a partial reply that qualified for a follow-up.

One address question covered four fields and one links question covered four more in each pass. Counting distinct approved requests gives **11 for six recoveries** in A and **15 for seven** in B. The ledger uses the same question ID for all fields in a group. One out-of-scope request in A and five in B were withheld.

## Coverage by group

The [ledger](pilot-06-questions-v6.csv) reports eligible and approved controls. Join it to [experiment 05](pilot-05.csv) by ID for occupation and layer. The counts below include the recovered plan and narrower approvals. An approved question may yield no usable evidence. The 39 required gaps include the disputed sponsorship field, which stays ineligible. There are 33 active optional gaps.

| Group | A approved / eligible | B approved / eligible |
|---|---:|---:|
| Core required | 2/4 | 2/4 |
| Shared required | 2/3 | 2/3 |
| Application-specific required | 1/6 | 2/6 |
| Occupational specialist required | 4/8 | 4/8 |
| Transferable required | 1/2 | 0/2 |
| **All required** | **10/23** | **10/23** |
| **Optional** | **7/14** | **11/14** |

| Occupation | A required | B required | A optional | B optional |
|---|---:|---:|---:|---:|
| Nursing | 5/10 | 5/10 | 1/4 | 4/4 |
| Software | 1/5 | 1/5 | 0/2 | 1/2 |
| Retail | 4/8 | 4/8 | 6/8 | 6/8 |

The ten role questions span four nursing and six retail controls. Five received approved questions in A and four in B. All ten are [insufficient-evidence cases](pilot-06-reference.md). Neither run incorrectly credited a role recovery.

## The recurring gap

We compared the two passes here with the [previous two passes](pilot-06-questions-v5.csv), using the same eligibility list and counting actual asks on valid final plans. Five required fields went unasked all four times.

| Missing distinction | Controls |
|---|---|
| Employment at an affiliate | D31-029 |
| Accreditation of the nursing program | D31-033 |
| Current certification, separate from a future promise | D31-036 |
| Employer restrictions now and in the future, separate from general sponsorship | D03-010 and D03-011 |

The source of the nursing opportunity (D31-030) also went unasked in both new passes. Across all four runs, ten of 23 eligible required controls never received an approved question. Five of those ten did receive a request at least once, but the wording failed review. These figures describe recurring question failures. Eligibility alone cannot predict which answers the candidate can supply.

**Next experiment.** Retain the split as an experimental safeguard. Test one general instruction to review what each required field still needs before deferring. Ask only for the missing fact, preserving its scope and units. Use no example answers or form IDs. Compare paired fresh runs on evidence recovered, repeated omissions, unsuitable requests and applicant burden. Keep the schemas fixed, the six holdouts sealed and Phase 5 paused.

## Review and audit trail

- The [controller](../../../../tools/application-training/clarify/split-run.ts) checked input and code locks before generation. It recorded the stage of the last attempt separately from success. A missing plan always counts as failed in the [review ledger](pilot-06-questions-v6.csv), even if a repair was attempted.
- Two independent agent reviewers assessed every proposed question and non-ask with anonymous labels. They agreed on 42 of 51 distinct requests. A third reviewer examined disputed wording. The [final rulings](../../../../tools/application-training/clarify/split-review.ts) limit one general performance question to full profit-and-loss management, consistent with Phase 4.4. The other assumed target attainment and was withheld. Both merchandising requests were limited to standards and directives. Questions repeating known coaching, inventory or licensure information were withheld.
- A single punctuation warning in A covered one approved group of four optional links. B had two warnings, both withheld on meaning. Reviewers also withheld pay requests with missing units, link invitations seeking willingness alone and requests for another person's details.
- A separate public recount checked eligibility, group membership and disjoint stages before offline lookup. A wrong review digest blocked dispatch. Only approved questions and topics entered the simulator. Hidden replies stayed local. No live applications, profile writes, holdout access or rematching occurred. Submission readiness remains unmeasured.
- The controller checks that recorded split positions can reconstruct a grouped plan and recover the exact parsed output. Rejected raw text cannot be recovered from its digest. If a future natural split occurs among several identical adjacent routes, retain a separate digest of the original parsed grouping to verify its position independently. There were no such splits here.

| Record | Digest |
|---|---|
| Inputs | `b5207b3b1d8bb891d84875d88a58e5a1befcb6c05ec85e8cffcc02f9a1a1413c` |
| Proposals | `8173fb60262c3372fc8514d5ca8717b8b0fc090d75981dd0539575bb4fe29bed` |
| Review | `654ba28565a08122802a950705ee19b118716a2a1adef628b8c5fcd7acda3727` |
| Aggregate receipt | `a99423734bd4c3da4d4ba5b86baa14ab9ca9dc30cc61cdbdfe06882ca0a9dcd3` |

[Ledger tests](../../../../tools/application-training/clarify/split-run.test.ts) verify the public counts and recurring gaps. On the original host they also check the locks, attempts, round trips, field scopes and aggregate receipt without repeating a lookup. All 176 focused checks passed. Three public checks also passed in a directory containing only public CSV and schema inputs. TypeScript, scoped lint, size, schema, link and installed package checks passed. The affected suite remains red on the native push receipt test. The same failure reproduced on clean `origin/main` at `a9848989`. The test expected an invalid receipt message and received an environment-change message.
