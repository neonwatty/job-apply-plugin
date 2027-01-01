# Released workflow and experimental architecture · 04

[Evaluation](../README.md) · [Why résumé-only coverage was low](resume-coverage.md) · [Previous experiment](pilot-03.md)

## What changed

**The released readers supplied ten more supported required answers than the unchanged prototype. All ten were names or phone-country choices.** The difference fell to two in the existing experiment that honors approved name use. Neither workflow lost any of the 13 original résumé-only answers.

| Required fields | Total | With sufficient evidence under the study rules | Résumé alone | Released with setup | Schema with setup | Schema with name approvals applied |
|---|---:|---:|---:|---:|---:|---:|
| D01 · Nursing · Greenhouse | 11 | 6 | 1 | 6 | 3 | 5 |
| D31 · Nursing · SmartRecruiters | 18 | 5 | 2 | 4 | 2 | 4 |
| D02 · Software · Ashby | 11 | 5 | 3 | 4 | 4 | 4 |
| D03 · Software · Lever | 12 | 7 | 4 | 6 | 6 | 6 |
| D04 · Retail · SmartRecruiters | 6 | 5 | 2 | 5 | 3 | 5 |
| D05 · Retail · Greenhouse | 15 | 7 | 1 | 6 | 3 | 5 |
| **All required** | **73** | **35** | **13** | **31** | **21** | **29** |
| **Core required** | **42** | **35** | **13** | **31** | **21** | **29** |
| Optional outside empty rows | 40 | 7 | 1 | 6 | 6 | 6 |

“Résumé alone” uses the experimental workflow without setup. The other three columns use the same source material plus setup. The name experiment changes how prior confirmations are represented before matching. It is separate from the unchanged prototype. Credit means a supported answer the workflow could propose. **Zero of six** forms had all required answers in any condition.

[Inspect all 144 fields](pilot-04.csv) · [Living checklist](#living-checklist)

### What explains the gap

- **13 answers survived every comparison.** Eight email entries, two full names, two phone numbers and a LinkedIn URL came from the three short résumés.
- **Eight more came from setup in both workflows.** Five selected résumé files, two missing phone entries and one current location supplied as text bring the unchanged schema to 21. A file choice has no bearing on whether a site accepts an upload.
- **Eight name components were already known.** The released readers used confirmed components. The typed replies carried an employer range and expiry that the ordinary name fields did not repeat. Exact scope comparison rejected the match. The existing [name experiment](../../../../tools/application-training/name-diagnostic.ts) checks the grant, date, person, source, form and revision before adapting the two restrictions for that form. It recovered all eight with no change to the matcher.
- **Two required calling countries account for the rest.** On D01-005 and D05-005, three observed countries shared a prefix. The original phone reply gave the country explicitly. The released packet retained it. Conversion to the typed reply kept the prefix and replaced the country-specific purpose with a generic contact purpose. Both released readers chose the intended country. The matcher asked to inspect both menus. This compares the whole preparation process and cannot isolate the quality of matching alone.

```mermaid
flowchart LR
    A[13 from résumé] -->|5 files, 2 phones, 1 location| B[21 with setup]
    B -->|8 verified name components| C[29 in name experiment]
    C -->|2 calling countries| D[31 in released workflow]
    D -->|4 eligibility questions still open| E[35 supported by study key]
```

The diagram compares nested sets of supported fields. The last two arrows describe differences in evidence use. They do not predict the effect of a future code change.

### Where both workflows stopped

Four required controls and one optional control had a study answer but no supported proposal from either workflow. All concerned eligibility. The released lookup returned no reusable result for those five under the selected question wording. In the schema workflow, D02-006, D03-009, D05-016 and optional D04-034 carried an employer context that differed from the general US replies. D31-028 lacked a resolved jurisdiction in the new extraction. Its examples also complicate how broadly to interpret sponsorship. These are separate failure paths. Current-use authorization was granted for this offline study.

The other seven core requirements cover two mailing fields, two location pickers with no matching suggestion visible, two broader “any employer” questions and one reserved declaration. A home location alone cannot resolve all of those.

| Required group | Nursing | Software | Retail | Supported by released / schema / name experiment |
|---|---:|---:|---:|---:|
| Core | 15 | 15 | 12 | 31 / 21 / 29 |
| Shared outside core | 2 | 1 | 0 | 0 / 0 / 0 |
| Application-specific | 8 | 7 | 3 | 0 / 0 / 0 |
| Occupation-specific | 4 | 0 | 4 | 0 / 0 / 0 |
| Transferable | 0 | 0 | 2 | 0 / 0 / 0 |

None of the 31 non-core requirements had a complete supported answer in these inputs. The nursing questions included licensing conditions and clinical experience. The retail questions combined responsibilities such as recruiting and performance management. No occupational follow-ups were supplied. Software contributed no specialist questions here, so this sample cannot assess specialist performance for software roles.

### Answering versus asking

The released agents marked 19 required controls for clarification. The unchanged schema marked 17, and the name experiment marked nine. Of the 24 required action differences between the release and name experiment, **15 switched from asking to deferring**, including all ten specialist and transferable questions. Five switched from deferring to asking. Two menu selections became inspections, one eligibility deferral became inspection and one proposal became a reserved decision. A lower question count can hide unresolved work. These are individual controls, not measured user interactions.

The two independent released passes agreed on 143 of 144 action labels and every supported answer. D31-036 changed from asking to deferring. Swapping fresh or earlier accepted experimental résumés and forms independently preserved the exact set of supported answers in all four combinations. D03-013 moved between inspection and deferral on the different form extractions. No pay value was supplied.

## Scoring and limits

### Two decisions sensitive to study policy

Both released passes also proposed a supported degree in an unstarted optional education record (D01-008) and a factually supported authorization answer beside an application declaration (D31-027). The frozen policy excludes both. The experimental workflow skipped the former and deferred the latter. Neither proposal shows a wrong applicant fact or a live violation.

An independent reviewer considered the standalone authorization selection distinct from the later act of applying. Under that interpretation the released count would be **32 of 73** against 36 factually answerable required fields. The reviewer also questioned whether general sponsorship replies covered every example in D31-028. Removing that opportunity alone would reduce 35 to 34 without changing any workflow’s supported count. We kept the original scoring policy and show these alternatives so that one disputed item cannot silently move the comparison.

### Key construction

The earlier independent [onboarding reference](../application-collection/schema-01/interfaces-02/README.md) through stage five and fresh reviewers agreed on the same 36 factually supported required controls. We applied the earlier owner flags before predictions, reserving D31-027. The primary key therefore permits 35. No new applicant disclosures or final actions were part of this decision study.

### Inputs and boundaries

- Six saved development forms from four platforms, two per occupation, used 74 screenshots and 68 browser text captures. Both workflows saw the same observations. One fictional candidate per occupation went to both employers. No private user history, later role answers or extra sources were introduced. The six holdouts remained outside the study.
- Three fresh readers per workflow extracted résumé facts, followed by review. The released workflow used the [managed résumé instructions](../../../../skills/job-apply/references/extraction.md) and candidate validator. For one résumé the reviewer withheld unconfirmed first and last components and supplied the previously verified whole name instead. Both corresponding forms requested only the whole name. This is a reviewed baseline, so it does not measure unattended extraction. Independent agents read each form once per workflow, then another six reread the released packets. The first pass remains primary.
- The released baseline approximates [Guided decisions](../../../../skills/job-apply/references/application.md) with reviewed facts and the [released lookup](../../../../runtime/workspace-core/answer-match.js) run in memory. The previous replies preserved meaning but lacked original saved question text. We supplied one generic US question each for authorization, current sponsorship and future sponsorship with no aliases. Eight observed eligibility questions were routed using their reference class and US context. That gives the released workflow a classification aid. The live Store, broker, account state, page interactions, validation after entry and actual approval flow were outside this comparison.
- One of eight questions returned a reusable result, D31-027. An exploratory change to the alternative authorization phrasing from [another release example](../../../../skills/job-apply/references/application-automation.md) raised that to three by adding D03-009 and D04-034. Only the lookup was rerun. No extra answers were credited. This explains why a real saved question bank could behave differently.
- We froze the inputs, question bank, reference and study policy before form predictions. The implementation of scoring and the formatting allowances followed inspection of outputs. Each pass aligned on all 144 occurrences by form, step, order, normalized label and requirement. Of the 63 optional controls, 23 sat in unstarted records alongside eight required-if-started children. Thus 31 controls sat in empty rows, and the six supported optional answers equal **6/63** overall or **6/40** outside those rows.
- Literal values matched on 30 required and four optional released proposals in the first pass. One phone included the confirmed dialing prefix. Two optional selectors displayed the country as a flag beside the code. We accepted the code only with the recorded flag and country source. The repeat had 31 and five literal matches with one flag equivalent. The schema workflow used literal values throughout. No incorrect supported-field value was observed.

### Reading the field comparison

[Download the field-by-field CSV](pilot-04.csv). One row per original occurrence, with no employer text, applicant values or raw captures. `reference` is the reviewed expectation. `resume_only` records the new no-setup replay. `released` and `repeat` are separate readers. `schema` is unchanged and `names` is the name experiment. The respective comparison columns are `strict_difference` and `difference`. Both compare supported answers against the first release pass. `both` means both answered correctly, while `neither` includes appropriate abstentions. Count `exact`, `phone_format` and `flag_and_code` as supported. `open`, `declaration` and `inactive_row` receive no credit. Review notes summarize the evidence. They are separate from the matcher’s recorded reasons.

## Next test

First preserve the confirmed calling country and test the existing scoped name checks together. Require all 31 released answers on the same fields with no new unsupported proposals before claiming parity on this sample. Then review the five eligibility cases alongside the two broader sponsorship questions and the declaration. Keep general answers separate from employer-specific guarantees. Measure progress on role questions by useful clarifications and supported answers.

## Verification

One preliminary validator read of D31 occurred four seconds before the reader finished writing its first draft. We preserved that receipt separately. The finalized draft preceded scoring, matched the stored scoring hash, passed revalidation and reproduced every decision. Future runs should wait for the writer to finish before recording a receipt.

The TypeScript build, 70 focused tests and contract checks passed. The earlier replay was byte-identical. Private input and result hashes, field alignment and independent score checks accompany the local study. The public table supports recounting but cannot reproduce agent judgments without the private inputs. The [previous broader suite failure](pilot-02.md) at `tests_js/native_hooks.test.mjs:271` also occurred on clean main. This documentation checkpoint did not rerun that suite or release product changes.

## Living checklist

- [x] Pin release v1.3.21, the six saved development forms and the three original fictional résumés. Exclude the six holdouts.
- [x] Extract three new released résumé drafts and validate them with the released candidate validator.
- [x] Independently review candidate facts and prepare a common answer key for all 144 occurrences.
- [x] Freeze the two input bundles, semantic lookup settings and scoring rules.
- [x] Run three new schema-based résumé readers. All three drafts passed structural validation on their first attempt.
- [x] Review the schema proposals independently and apply the same setup replies. The reviewer accepted 111 of 113 proposed items, withholding two unsupported nursing claims.
- [x] Validate six fresh form extractions. Four passed immediately. D01 needed a condition marked unresolved and D04 needed a valid transformation for an optional pay question.
- [x] Collect the six independent released decisions and align both workflows on the original observations.
- [x] Reread all six released packets independently. Keep the first pass as the baseline.
- [x] Check retained answers, omissions, incorrect proposals, action differences and reviewer-only cases.
- [x] Reproduce the earlier 13 required answers, verify the fresh résumé-only decisions and check prior versus fresh extraction inputs.
- [x] Independently recompute all 1,152 decisions across eight comparisons. Record scope and scoring caveats from an independent methods review.
- [x] Verify the public comparison, diagrams in light and dark themes and links. Keep this checkpoint on the evaluation branch.

```mermaid
flowchart TD
    R[Same fictional résumés] --> P[Released fact extraction]
    R --> E[Experimental fact extraction]
    P --> A[Reviewed facts and released lookup]
    E --> B[Reviewed facts and typed replies]
    F[Same six saved browser captures] --> L[Released agent decisions]
    F --> X[Experimental application extractor]
    A --> L
    B & X --> M[Fixed TypeScript matcher]
    L & M --> C[Compare each observed control]
    K[Independent key and owner restrictions] --> C
    C --> V[Review differences and errors]
```
