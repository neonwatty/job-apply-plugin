# Experiment 06 · Phase 4.2 clarification and repair

[Checklist](pilot-06-plan.md) · [Previous comparison](pilot-06-clarification-v2.md) · [Paired decisions](pilot-06-questions-v3.csv) · [Frozen trial rules](../../../../tools/application-training/clarify/trial.md)

**The one-repair limit recovered two of seven invalid plans.** With the extra URL instruction, the simulator supplied sufficient evidence for six of ten possible gains, all through repaired plans. The original prompt yielded zero gains in this run. Keep it as the control and hold Phase 5. Neither version met the six-form target.

## What the failures tell us

```mermaid
flowchart LR
    A["12 fresh Luna sessions"] --> V{"Original validator"}
    V -->|5 valid| R["Blind wording review"]
    V -->|7 invalid| D["Record rule and path"]
    D --> F["5 question mark errors and 2 key errors"]
    F --> T["One fresh repair per failure"]
    T -->|2 valid| R
    T -->|5 invalid| X["Stop and count failure"]
    R --> Q["Admit only approved questions"]
    Q --> S["Disjoint offline evidence checks"]
    S --> E["First attempts and repair gains"]
```

The [diagnostic](../../../../tools/application-training/clarify/diagnosis.ts) records the first broken rule and a JSON pointer. The [repair](../../../../tools/application-training/clarify/repair.ts) sends the original visible input, invalid response and corrective instruction to a fresh session. No raw invalid response is retained. We revalidate the entire replacement and review its questions before any evidence lookup. Each first attempt still counts.

| Form | Original first → repair | URL first → repair |
|---|---|---|
| D01 nursing | Top-level keys → grouped non-question at row 2 | Top-level keys → valid |
| D31 nursing | Question mark at row 12 → same rule and path | Valid |
| D02 software | Valid | Valid |
| D03 software | Question mark at row 7 → same rule and path | Question mark at row 7 → same rule and path |
| D04 retail | Valid | Valid |
| D05 retail | Question mark at row 10 → same rule and path | Question mark at row 10 → valid |

Row indices start at zero. The question rule requires exactly one question mark at the end. The code does not distinguish a missing, extra or misplaced mark. Four of five unsuccessful repairs repeated the same rule at the same path. The successful D05 repair preserved all 13 independently valid rows. For the successful D01 repair, no comparison was possible because the first response lacked a usable row array. We cannot diagnose the discarded failures from earlier experiments retroactively.

## Evidence from the paired run

| Measure | Original first | Original with repair | URL first | URL with repair |
|---|---:|---:|---:|---:|
| Valid forms | 2/6 | 2/6 | 3/6 | 5/6 |
| Gaps with a valid plan | 18/72 | 18/72 | 38/72 | 60/72 |
| Eligible controls lost to plan failure | 30 | 30 | 22 | 6 |
| Eligible controls left unasked on valid plans | 3 | 3 | 5 | 5 |
| Eligible controls with unsuitable wording | 4 | 4 | 0 | 4 |
| Eligible controls approved, including limited requests | 0/37 | 0/37 | 10/37 | 22/37 |
| Distinct requests proposed | 4 | 4 | 12 | 25 |
| Distinct requests approved | 0 | 0 | 10 | 19 |
| Requests outside eligible scope, all withheld | 0 | 0 | 2 | 2 |
| Approved optional link requests | 0/9 | 0/9 | 6/9 | 8/9 |
| Required evidence sufficient | 0/7 | 0/7 | 0/7 | 4/7 |
| Optional evidence sufficient | 0/3 | 0/3 | 0/3 | 2/3 |
| **Total evidence sufficient** | **0/10** | **0/10** | **0/10** | **6/10** |

The original prompt previously achieved [seven of ten on first attempts](pilot-06-clarification.md). This fresh run of the same prompt had four invalid forms and no admissible requests on the two valid forms. There was no reason to query private evidence for that group. This variability limits what one paired run can establish. Question coverage can be recounted from the public files. Evidence totals and reviewer agreement rely on the original evaluation records.

**Direct URL comparison.** Only D02 and D04 were valid in both groups. All four comparable links were on one retail application. The original prompted for willingness four times. The extra sentence produced four explicit URL requests, all approved. The improved wording is worth retesting. The difference in overall evidence cannot be attributed to this sentence. The URL version also asked about disputed sponsorship and an applicant-authored motivation statement. Both were withheld.

**Evidence versus question counts.** One address request covered four fields. The URL version's first ten approved questions reached ten controls and ten unknown topics. The two recovered forms added nine approved questions covering twelve controls and fifteen topics, six known and nine unknown. No partial reply qualified for a follow-up. The score counts only complete authorized evidence matching the frozen reference. We did not rematch, fill applications, update profiles or measure effort saved.

## Coverage by layer and occupation

Counts are approved controls over eligible controls. Limited requests count once. The original run had zero approvals in every group, both before and after repair.

| Field group | URL first | URL with repair |
|---|---:|---:|
| Core required | 0/4 | 2/4 |
| Shared required | 0/3 | 2/3 |
| Application-specific required | 1/6 | 1/6 |
| Occupational specialist required | 1/8 | 4/8 |
| Transferable required | 0/2 | 1/2 |
| **All required** | **2/23** | **10/23** |
| Optional | 8/14 | 12/14 |

| Occupation | URL first | URL with repair | Required with repair | Optional with repair |
|---|---:|---:|---:|---:|
| Nursing | 4/14 | 10/14 | 6/10 | 4/4 |
| Software | 0/7 | 0/7 | 0/5 | 0/2 |
| Retail | 6/16 | 12/16 | 4/8 | 8/8 |

Of the eight specialist and two transferable controls, five received approved questions and none gained full evidence, consistent with the frozen negative cases. The missing factual questions on the successful URL plans concerned employer and affiliate history, accreditation, exam and license restrictions, current certification and the firm weekly attendance limit.

## Separate formatting check

After the paired results were locked, a [structure-only check](../../../../tools/application-training/clarify/format-probe.ts) appended the original Phase 4 formatting reminder to the original prompt on the same six forms. It specifies one ID for each non-question, null for its question, one terminal question mark for each request, no line breaks and complete ID coverage. It used the same validation and repair limit in new sessions. The reminder matched the historical supplement digest.

**Five of six passed immediately.** D01 failed on top-level keys and the one repair grouped non-questions. No question-mark failures appeared here. This separate diagnostic retained digests and counts only. It did not admit any questions, access hidden replies or contribute to the paired evidence results. It ran after seeing the failure pattern. Treat it as a lead for replication.

## Review and safeguards

- The [paired controller](../../../../tools/application-training/clarify/trial.ts) used hosted `gpt-6-luna` at medium reasoning. It verified the exact original prompt and sanitized input for each form. Only the URL sentence varied. Each generation used a new tool-free session. Both isolation rehearsals passed and the Phase 2 reference reproduced across all 144 controls.
- Two reviewers received the seven valid plans under randomized labels without the variant or repair stage. They agreed on 27 of 29 requests. A third reviewed D05-011, D05-012 and D05-015. We withheld the repeated staff development and general inventory requests and the unsupported claim that the listing stated an annual pay period. All three rejected the general inventory wording. Phase 4 had allowed a narrower scope for that identical wording. This illustrates a review inconsistency across experiments. Keep the original verdict in its own ledger.
- D05-010 covered management of profit and loss without consistent performance against aggressive targets. D05-014 covered standards and directives without aesthetic judgment. D05-018 asked for a third party's identity and was withheld. The [review lock](../../../../tools/application-training/clarify/trial-review.ts) bound all rulings to the exact wording. An independent review checked eligibility and grouping. Invalid approval was rejected before lookup.
- Only the offline simulator and checker handled authorized replies. There were no observed unauthorized disclosures. We kept the six holdouts sealed, the schemas fixed and private results aggregated. The public CSV has two sets of 72 rows. Count distinct nonempty question IDs per variant. Rows marked `repair` are failures for first-attempt scoring. The private simulator counts grouped requests per control.
- An independent public recount agreed with the coverage tables. The 151 focused checks passed, including validation, single-repair boundaries, row preservation, the public recount and the original-host receipt. The broader affected suite remains red on the native push receipt test. Clean `origin/main` at `a9848989` reproduced the environment-change message where the test expected an invalid receipt.

| Original-host record | Digest |
|---|---|
| Paired input | `ff152694559a53c53665fa2ead67324af71d200a9d1181f7cb0bd96735adde0c` |
| Locked proposals | `a8a4137037ba496e924900308027f073c583536fca3c99cf490477bf70c7d791` |
| Review approval | `81377a4c304befae78b2d34ea3791c1367e544a9b480c97f071b7af4c2c175c6` |
| Separate format probe | `64da881985ec34b27dceb1573b93f5165da0a9561b5f73dbe755be1f8fd19dac` |

These commands verify the clarification tests without launching a model or requesting private replies. Receipt checks run only on the original host.

```sh
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir .qa-private/phase42-check
node --test .qa-private/phase42-check/tools/application-training/clarify/*.test.js
```

## Next decision

The prompt change still leaves one unusable form and two requests outside scope. The matched URL result comes from one retail form. Keep the original as the comparison baseline. The next experiment should test whether correcting only a flagged question can preserve the other valid rows, with the clearer formatting reminder from the outset. Keep malformed or unreviewed requests away from the simulator. Compare first attempts and repairs separately, repeat the matched runs and verify required evidence before moving to candidate updates.
