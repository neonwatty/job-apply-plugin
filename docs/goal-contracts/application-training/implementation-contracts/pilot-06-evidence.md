# Experiment 06 · Evidence recovered after clarification

[Living checklist](pilot-06-plan.md) · [Field decisions](pilot-06-questions-v5.csv) · [Frozen reference](pilot-06-reference.md) · [Validation study](pilot-06-validation.md) · [Protocol](../../../../tools/application-training/clarify/evaluation.md)

**Treating punctuation as a warning recovered two extra fields in each pass.** With the revised validator, the primary pass obtained sufficient evidence for **2 of 10** recoverable fields. A fresh repeat reached **8 of 10**. A failed nursing plan makes the biggest difference in coverage. The process still needs to handle that failure reliably before testing profile updates.

## What changed on the same responses

Both runs used the same six archived development forms and three synthetic profiles. Each form started in a fresh hosted `gpt-6-luna` session at medium reasoning. The original prompt, inputs, schemas, eligibility and simulator stayed fixed. We checked the same first drafts under both validators. Each approved question reached the offline simulator once per linked control and topic within a pass.

| Measure | A · strict first | A · revised first | B · strict first | B · revised first |
|---|---:|---:|---:|---:|
| Plans reaching review | 3/6 | 5/6 | 5/6 | 6/6 |
| Gaps on those forms | 38/72 | 64/72 | 60/72 | 72/72 |
| Approved questions | 8 | 15 | 17 | 20 |
| Approved field occurrences | 8/37 | 15/37 | 20/37 | 23/37 |
| Required evidence sufficient | 0/7 | 0/7 | 4/7 | 5/7 |
| Optional evidence sufficient | 0/3 | 2/3 | 2/3 | 3/3 |
| **All evidence sufficient** | **0/10** | **2/10** | **6/10** | **8/10** |

Three additional plans reached review because of the punctuation change. They covered 38 field occurrences across both passes. Reviewers approved three of nine flagged requests and seven of ten neighboring requests without warnings. No first draft that passed the old validator failed the revised one. The strict columns include only the first drafts accepted by both validators. We did not run the old repair path.

```mermaid
flowchart LR
    F["12 fresh first drafts"] --> S{"Validate the same response twice"}
    S -->|Both accept| C["8 plans"]
    S -->|Punctuation warning| W["3 additional plans"]
    S -->|Structural error| R["1 bounded repair"]
    R -->|Same error| B["1 failed plan retained"]
    C --> V["Blind review of 55 questions"]
    W --> V
    V -->|Withhold| H["20 questions"]
    V -->|Approve| P["35 questions covering 38 field occurrences"]
    P --> J["Scoped offline evidence check"]
    J --> A["A · 2 of 10"]
    J --> D["B · 8 of 10"]
```

## Why the passes differ

In A, D01 grouped several fields under one non-question decision. The one fresh repair repeated the error. This blocked eight fields, six eligible for clarification. In B the plan passed on the first attempt. **One mailing-address question covered four required fields.** Both revised first-attempt scores were unchanged after repair.

We compared the approved topic sets and revisions. All 15 fields approved in A were also approved in B. B added five approvals on D01, two optional links on D31 and a pay request on D03. Four of the five additional required approvals therefore came from one address. These counts describe which requests reached the simulator. Individual replies stay private.

| Work and coverage, after review | A | B |
|---|---:|---:|
| Distinct questions proposed | 26 | 29 |
| Withheld, including two ineligible requests per pass | 11 | 9 |
| Distinct questions approved | 15 | 20 |
| Approved questions per fully supported field | 7.5 | 2.5 |
| Eligible controls on failed plans | 6 | 0 |
| Eligible controls left unasked on valid plans | 7 | 7 |
| Eligible controls with withheld requests | 9 | 7 |
| Approved controls, including two narrower scopes per pass | 15 | 23 |
| Topics checked | 18 | 27 |
| Known / unknown topic outcomes | 2 / 16 | 9 / 18 |

The failed, unasked, withheld and approved control counts sum to 37 eligible fields per pass. Count distinct nonempty `question` IDs within each pass for candidate effort. Each field linked to a grouped request has a separate row. Evidence requires every topic and the frozen conversion check. No partial reply qualified for a follow-up. This experiment measured potential question burden and sufficient evidence. Actual candidate time, correct rematching and completed applications remain unmeasured.

## Where questions were missing

Six eligible questions went unasked in both passes. They concern affiliate employment history, program accreditation, current certification, a firm weekly onsite limit, and employer restrictions now and in the future. Each pass missed one more pay question. A omitted the software compensation request. B omitted the retail range. A asked about the retail range without specifying the annual basis and currency, so that question was withheld.

The following tables show approved fields divided by eligible fields. Join the [ledger](pilot-06-questions-v5.csv) to the [application inventory](pilot-05.csv) by field ID. Across each pass there were 39 required gaps and 33 active optional gaps. The [previous matcher](pilot-05.md) supported 34 of 73 required fields. The frozen key credits one more disputed sponsorship item, which remains an open gap and is ineligible for clarification. Eligibility is broader than the ten opportunities with sufficient hidden evidence.

| Field group | A | B |
|---|---:|---:|
| Core required | 0/4 | 2/4 |
| Shared required | 0/3 | 3/3 |
| Application-specific required | 2/6 | 2/6 |
| Occupation-specific required | 4/8 | 4/8 |
| Transferable required | 1/2 | 1/2 |
| **All required** | **7/23** | **12/23** |
| **Optional** | **8/14** | **11/14** |

| Occupation | A required | B required | A optional | B optional |
|---|---:|---:|---:|---:|
| Nursing | 2/10 | 6/10 | 0/4 | 3/4 |
| Software | 1/5 | 2/5 | 1/2 | 1/2 |
| Retail | 4/8 | 4/8 | 7/8 | 7/8 |

The four nursing and six retail role fields span the occupation-specific and transferable rows. Five received approved requests in each pass. Zero had sufficient evidence, as expected from the frozen negative cases. Positive role recovery needs separate examples.

## Review and verification

- The [controller](../../../../tools/application-training/clarify/evaluation.ts) verified the frozen inputs and locked all attempts before review. Two independent readers saw only anonymized proposals, visible context and scope rules. They agreed on which questions to allow in all 55 cases and on exact topics in 54. A third reader checked disputed scope and borderline wording. Where the third reader would have withheld a financial request about general performance, the coordinator allowed the separate profit-and-loss topic only. The [adjudication](../../../../tools/application-training/clarify/evaluation-review.ts) records the differences before lookup.
- The final review withheld nine requests both readers would have admitted. Five asked about willingness to share a link. Four repeated documented training or inventory duties alongside new questions. Both retail financial requests were limited to full profit-and-loss management because neither specified aggressive performance targets. Both merchandising requests were limited to standards and directives.
- A separate audit checked eligible IDs, declared topics and disjoint groups before scoring. An incorrect review digest blocked dispatch. The scoped simulator checked exact replies and one-use behavior locally. No hidden reply entered a model session or the public ledger. No profile changes, rematching, live applications or holdout access occurred.
- This is a repeatability check on the same development cases. The [earlier first pass](pilot-06-clarification.md) recovered seven of ten fields. This pair provides no stable estimate of performance on unseen forms.

| Record | Digest |
|---|---|
| Inputs | `5d3c16b319ab2195665acabc62f3622a7e8138e4ab24d2bc23a34692491cccc8` |
| Proposals | `9de0068b99cef552fce124bdfe1d41e6057c48f568fa1d40943929bc7977ff4c` |
| Review | `1884ac364c013a4d573947f723e8c87fefb7edb9c8c3ecd57aa7ce4144aeacc6` |
| Aggregate receipt | `4a93fc36bc28f11e1c7a266c0c81c65cdc1daf541c440ba899528041aab735a9` |

The [tests](../../../../tools/application-training/clarify/evaluation.test.ts) check the public ledger anywhere. On the original host they also verify the frozen inputs, exact proposals, review, dispatch and aggregate receipt without repeating a lookup. All 167 focused checks passed. The two public ledger tests also passed in a directory with just the public schemas and CSV inputs. TypeScript, scoped lint, source size, schema examples, links and installed package checks passed. The affected suite remains red on the native push receipt test. The same failure reproduced on clean `origin/main` at `a9848989`. The test expected an invalid receipt message and received an environment-change message.

**Next experiment.** Keep the schema and prompt fixed. Test whether a single grouped non-question can be safely expanded into one decision per unique field while preserving its route, null question and every other row. Revalidate the whole plan. Reject ambiguous groups and any other structural errors. Compare across all six development forms before addressing the repeated omissions. Keep Phase 5 on hold.
