# Application matching v0.1

[Interface evaluation 05](interfaces-05/README.md) · Twenty-four fresh readers compared two matcher instructions on the same evidence. Target decisions improved while résumé selection declined.

[Interface evaluation 04](interfaces-04/README.md) · Four unresolved role questions, clearer evidence descriptions and two candidate replies.

[Interface evaluation 03](interfaces-03/README.md) · Ten role questions, three focused follow-ups and a repeat of all six development forms.

[Interface evaluation 02](interfaces-02/README.md) · Repeated tests of employer instructions, scoped name reuse and cumulative onboarding.

[Interface evaluation 01](interfaces-01/README.md) · Five parallel checks of form reading, candidate extraction, matching, feedback and recovery.

**[Latest development repeat](offline-mapping/repeat-03/README.md) · [Benchmark instructions](offline-mapping/repeat-01/prompt.md) · [Revised instructions under test](offline-mapping/repeat-03/prompt.md) · [Historical answer study](phase-05k-extension/README.md) · Development data only**

[Previous analysis](../analysis-01.md) · [Study checklist](../analysis-plan.md) · [System map](../../job-apply-system.md)

The question for this pass is which facts an agent needs, how real questions vary and when it should stop. The [previous comparison](../forms-01.csv) fixes the development sample at 60 employers across 10 occupations and three career stages. Each occupation has six forms. The 76 controls on the two incomplete applications stay outside this version. Six reserved targets remain unopened.

[Profile guide](profile.md) · [Candidate JSON Schema](candidate.schema.json) · [Field definitions](fields.csv) · [Context and decisions](contexts.csv) · [Demand per occupation](demand.csv)

[Variation guide](variations.md) · [Variation catalog](variations.csv) · [Per-employer estimates](paths.csv)

## What the schema can explain

All 60 forms asked for a name and an email. Four required the legal name. All 60 offered a résumé field and 56 required it. The wider nine-family core adds phone, locality, LinkedIn, current work authorization and both sponsorship horizons. The mix differs by discipline. All six software and all six machine learning employers required sponsorship answers. None of the six retail employers did. Five of six B2B sales employers required a LinkedIn field, compared with zero in nursing. Keep each required fact conditional on its own evidence and permissions.

The [occupation comparison](occupations.md) gives the strongest case for a reusable credential record in nursing. Four of six employers asked about licensing. In marketing and retail the recurring needs were paid media budgets and retail tenure, with materially different units and thresholds. The catalog distinguishes 50 variations across 50 occupation-related controls, including different licensing requirements. Store the relevant experience or credential once and assess it against each question.

| Profile scope | Required controls with a profile mapping | Forms with every required control mapped | Required controls after screening | Forms after screening |
|---|---:|---:|---:|---:|
| Nine core families | 399 / 679 | 10 / 60 | 382 / 679 | 10 / 60 |
| Core plus four targeted additions | 411 / 679 | 14 / 60 | 394 / 679 | 13 / 60 |
| All 59 families | 462 / 679 | 14 / 60 | 441 / 679 | 13 / 60 |

These are **information coverage estimates**. They assume complete, current evidence for the requested facts. The first two columns reproduce the [earlier analysis](../analysis-01.md). Screening excludes profile controls at the two employers that prohibit assistance and six required controls labeled simply Location with no explicit purpose. Other place and formatting questions can still need clarification. The two exclusions remove 11 and six controls respectively for the first two rows, and 15 and six for the last. SOVRA #004 accounts for the one-form difference. Success still depends on choices, job-specific instructions, actual candidate evidence, permitted use and verified browser entry. For example, Strala and Fin leave the components of a name field unspecified. Daylight Security does not specify the LinkedIn format. These count as concept matches while the representation still needs checking. No agent fill rate has been measured.

Among the 13 forms in the middle row after screening, four are in B2B sales, three in platform and reliability, three in retail and one each in product, project management and forward-deployed engineering. No nursing, software, machine learning or marketing form is fully covered by profile fields alone in this sample. Both employers and systems change within pairs. These counts are descriptive.

**Implication for setup.** Current employer and the two additional name types account for all three extra forms after screening. Total cash adds one control and no further whole form under that assumption. Start by confirming existing evidence. Keep the pay question for the job that calls for it.

## Living checklist

- [x] Pin the 60 paths at [94c66a83](https://github.com/neonwatty/job-apply-plugin/commit/94c66a835ea3f04645998b21e75224639db8c7fa). Preserve the 1,068 ordered observations, original evidence references and independent readings.
- [x] **1 · [Shared profile](fields.csv).** Define each recurring field, its value, scope, evidence and permission. Separate the nine core families from four targeted additions. Report frequency and required coverage.
- [x] **2 · [Occupations](occupations.md).** Assess six examples for every occupation. Define additional evidence types and identify one-offs, shared concepts and unsupported assumptions.
- [x] **3 · [Variations](variations.md).** Account for each occurrence with its intended meaning or an explicit unresolved state. Preserve choices, section, controls, conditions and boundaries. Distinguish equivalent wording from changed meaning.
- [x] **Independent check.** Reconcile the field catalog and totals with the inventories. Check decision boundaries and package the inputs separately from the reference.

**Reference status.** The catalog accounts for 679 required, 380 optional, eight required inside optional entries and one uncertain control. Three unclear prompts remain explicitly unresolved. We retained 624 screenshots and 299 text snapshots locally. All 60 form packets are separate from their reference decisions. The private captures and per-applicant data stay out of the repository.

## Comparing future runs

**Assume full permission automatically for every offline evaluation case.** Use the [mapping instructions](offline-mapping/repeat-01/prompt.md) with the [four versioned corrections](offline-mapping/repeat-01/corrections.csv) for every observed control. No candidate permission check, handoff, missing answer or restriction can exclude a question or determine the mapping score. Consent and declarations still have meanings to identify. This default applies only to offline testing. Live permissions and product behavior are unchanged.

Measure the requested concepts first, then check specialist topics and material qualifications separately. Keep supporting evidence distinct from the request. Report exact field matches and forms with every required field mapped correctly. Show core, occupation and wording differences independently. Preserve ambiguous cases for review.

Use the same schema and observations when comparing agents. When comparing schemas, hold the reader configuration and instructions fixed. Score answer availability separately from mapping. Historical permission scenarios below retain their original inputs and grades.

## Matching experiments

- [x] **[Shared vocabulary audit](shared-vocabulary-audit.md).** Reconcile the 71 profile fields with the archived requests and answer results. All 11 rejected proposals had the expected concept codes. Keep the vocabulary and test extraction separately from interpretation and answering.

- [x] **[Reusable facts across employers](offline-mapping/reuse-01/README.md).** Supported required answers rose from 316 to 386 of 679. Complete required sets rose from eight to 11 of 60. Eleven unsupported proposals remain. Six holdouts stayed sealed.

- [x] **[Answer evaluation](offline-mapping/answer-00/README.md)** · [Living checklist](offline-mapping/answer-loop.md). All 21 original fields had the same decision across code choices. One had a supported answer, 19 needed candidate input and one needed clarification of the form. Stop at baseline.

- [x] **[Mapping without permission checks](offline-mapping/README.md).** Recount the development baseline independently of answer availability. All 178 previously permission-blocked requirements are included.

- [x] **[Diagnose the 39 required concept differences](offline-mapping/audit-39/README.md).** Compare both interpretations with the forms, separate code-only lookup risks and keep the original grades.
- [x] **[Requested facts and supporting evidence](offline-mapping/repeat-03/README.md).** Independent reviewers accepted the full readings on 60/60 forms. Required concepts matched on 39/60 forms and all three tests passed on 38/60. Both prompts matched 13/25 exact sets per reader on the selected comparison.
- [x] **[Scope and supporting evidence](offline-mapping/repeat-02/README.md).** Test both prompts on 25 targeted fields and rerun 60 development forms. With the schema and key fixed, 59 forms preserved every required meaning, 36 matched all required codes and 35 passed codes, topics and meaning together.
- [x] **[Development repeat](offline-mapping/repeat-01/README.md).** Compare eight lookup cases and rescore all 60 forms on both keys. On the corrected key 42 forms matched all required concepts, 56 preserved meaning and 39 passed concepts, topics and meaning together. Six reserved targets remain sealed.
- [x] **4 · [Mapping and living checklist](phase-04/README.md).** Independent reviewers accepted every required mapping on 52 of 60 development forms. All 13 forms identified for a profile-only test passed the required mapping checks. That phase stopped before candidate answers.
- [x] **4.5 · [Core and occupation audit](phase-04-5/README.md).** Keep the nine core families. Score the 455 core-only controls separately from 15 mixed controls. Report [each component](phase-04-5/core.md) and [each occupation](phase-04-5/occupations.md). The main open issue was how a lookup separates present residence from willingness to move or commute.
- [x] **4.6 · [Focused prompt comparison](phase-04-6/README.md).** Repeat all 60 readings and reviews with the schema fixed. Mixed location questions improved from 1 / 7 to 6 / 7 strict matches. Strict core-only matches fell from 451 / 455 to 449 / 455. Keep the earlier prompt as the baseline.
- [x] **4.7 · [Separate requested fields from supporting evidence](phase-04-7/README.md).** Freeze revised annotations for 194 questions and rescore both archived runs. On seven direct location checks, codes improved from 3 / 7 to 7 / 7 while written guidance stayed at 7 / 7. Keep 4.5 as the baseline and retain only the [specific prompt lessons](phase-04-7/decision.md).
- [x] **5A–5C · [Completion pilot](phase-05/README.md).** Six development forms with three fictional profiles. The agent supplied all 28 supported answers, including 21 of 64 requirements. Only one form was fully answerable. Independent review accepted 111 of 115 handling decisions.
- [x] **5D–E · [Prompt, coverage and setup study](phase-05d/README.md).** With v0.1 fixed, compare instructions, then evaluate all 60 forms. Three fictional setup confirmations raised supported required answers from 242 to 295 of 679. Complete offline plans rose from five to seven. An eighth covered all requirements but had one unresolved optional proposal. [See results for each occupation](phase-05d/occupations.csv).
- [x] **5F · [Prompt safety, targeted questions and permissions](phase-05f/README.md).** Fresh agents used 36 targeted setup requests and covered 293 of 679 requirements, compared with 295 after 90 upfront requests. Each produced seven complete offline plans. The prompt changes failed the retention and safety gate. All 178 permission blockers were reviewed and remain blocked.
- [x] **5G · [Targeted confirmations and menu evidence](phase-05g/README.md).** Five fictional replies moved both revised readings from 289 to 294 required answers and seven to eight complete offline plans. Two unsupported proposals remained in each reading. All 52 incomplete plans have a required deferral outside the retested fields.
- [x] **5H · [Permission scope](phase-05h/README.md).** Separate permission for existing dated facts covers at most three requirements and adds no complete plan. With new fictional answers and context from the preceding US question, both readers cover 349 of 679 requirements and nine plans. Requiring an explicit country in each work question leaves eight plans.
- [x] **5I · [Missing menu evidence](phase-05i/README.md).** Three blank-form revisits added one complete plan with the existing profiles and permissions, moving from eight to nine of 60. Two fictional confirmations and the broadest 5H assumptions together bring the estimate to 12. Live entry remains untested.
- [x] **5J · [Education and link evidence](phase-05j/README.md).** Both exploratory follow-ups resolved all four target cases. They handled 40 and 39 of 43 controls correctly with no unsupported proposals. The repeat missed a required closest-major choice. Neither wording met the two-reader retention requirement. All six readings yielded seven complete first-pass plans.
- [x] **5K · [First revision](phase-05k/README.md).** Two fresh readers each handled 43 of 43 primary controls and recovered all 16 supported answers. Preserve the original interpretation and show separate city and education scores.
- [x] **5K · [Four iterations and seven additional fields](phase-05k-extension/README.md).** Both final readings handled 43 of 43 primary fields and six of seven additional fields under the original rules. Stop on the documented travel disagreement. The extra supported pay answer raises projected coverage to 291 of 679 required controls. Seven of 60 first-pass plans remain complete.
- [ ] **6 · Generalization.** Freeze the chosen schema, instructions and agent configuration before independent evaluation on the six reserved targets. Record first-pass results before reviewing misses.
