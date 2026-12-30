# Phase 4.6 · Matching compound requirements

[Phase 4.5](../phase-04-5/README.md) · [Rules](protocol.md) · [Matching instruction](prompt.md) · [Topics](../phase-04-5/topics.csv) · [Review rubric](../phase-04-5/rubric.md)

**Keep the nine core families and 71 candidate fields unchanged.** In the revised run, agents identified more of the location requirements on mixed questions. They also selected more codes outside the reference and lost some important qualifications. Fresh readers and reviewers introduce variation, so this comparison cannot isolate the effect of the prompt. Keep the previous prompt as the comparison baseline. The data support carrying forward a few narrower instructions.

[Core components](core.md) · [Occupations and specialist topics](occupations.md) · [Paired counts](comparison.csv) · [Controls that changed](changes.csv) · [All current discrepancies](exceptions.csv)

## What changed on the same 60 forms?

A strict pass requires exact concepts and first action, the intended topic or no topic as appropriate, and an accepted interpretation. A reviewer can accept an alternate coding even when the strict test fails. Each control belongs to exactly one row below. Forms count only when they contain a control in that group and pass every such control. A correct handoff counts as a valid interpretation.

| Group | Strict before | Strict now | Strict required now | Accepted before | Accepted now | Strict forms now |
|---|---:|---:|---:|---:|---:|---:|
| Core alone | 451 / 455 | 449 / 455 | 393 / 399 | 455 / 455 | 453 / 455 | 54 / 60 |
| Core plus other requirements | 8 / 15 | 11 / 15 | 11 / 15 | 15 / 15 | 15 / 15 | 8 / 12 |
| Other shared facts | 212 / 219 | 210 / 219 | 53 / 58 | 219 / 219 | 219 / 219 | 40 / 48 |
| Specialist evidence | 31 / 33 | 29 / 33 | 27 / 31 | 32 / 33 | 32 / 33 | 10 / 13 |
| Transferable experience | 11 / 11 | 11 / 11 | 11 / 11 | 11 / 11 | 11 / 11 | 7 / 7 |
| Personal or new task | 1 / 4 | 1 / 4 | 1 / 3 | 4 / 4 | 4 / 4 | 1 / 4 |
| Ambiguous evidence | 2 / 2 | 2 / 2 | 2 / 2 | 2 / 2 | 2 / 2 | 1 / 1 |
| Other application decisions | 270 / 329 | 259 / 329 | 104 / 160 | 322 / 329 | 324 / 329 | 18 / 55 |

**Core.** Counting every observed core and mixed control on each form, 50 / 60 forms passed, up from 49 / 60. Reviewed meaning fell from 470 / 470 to 468 / 470. The review flagged one interpretation for narrowing a broad sponsorship question to employment visa status and another for assuming current residence for an unspecified location. Keep these visible even though the total strict count rose from 459 to 460.

**Mixed requirements.** Location combinations improved from 1 / 7 to 6 / 7. Other mixed controls fell from 7 / 8 to 5 / 8. Reviewers accepted all 15 interpretations in both runs. Three former work-site-only readings now name present place as well. An additional code can improve evidence selection while lowering exact agreement. See the [core audit](core.md).

**Check the wider denominator.** The [88 questions covering locality or work arrangements](place.csv) fell from 75 to 70 strict passes. All 39 work-arrangement interpretations passed review in both runs. The fixed key expects locality on six of those questions. It expects no place code on the other 33, even where present location can help resolve the question. Eight of the nine new strict losses among those 33 involved added place codes. This separate view overlaps the rows above.

**Specialist questions.** The expected topic plus an accepted explanation improved from 31 / 33 to 32 / 33. Exact agreement on concepts and action fell from 33 / 33 to 30 / 33. The three coding differences concerned graduation, a start date and education. Reviewers accepted those explanations. Strict passes fell from 31 / 33 to 29 / 33. The graduation case already missed the previous strict test. The three new strict losses involved retail video formats, a clinical certificate deadline and post-degree experience. One previously missed clinical training topic now passed. See the [occupation comparison](occupations.md) for all ten occupations including three with no specialist observations.

**What a single score hides.** Reviewers accepted 1,060 / 1,068 in each run. Eight gains and eight losses canceled out. Seven current failures had exact codes and action. Strict passes fell from 986 to 972. On required controls, reviewed acceptance fell from 674 / 679 to 672 / 679. All required interpretations passed review on 55 / 60 forms in both runs. Strict agreement on all required controls fell from 26 / 60 to 23 / 60. These scores include handoffs and deferrals. They cannot predict a live fill or submission rate.

## Which changes held up under blind review?

Two additional agents reviewed the old and new readings in [48 selected pairs](paired.csv). Each pair was presented in randomized order without a version label, original score or reference answer. We selected all mixed questions, all review failures from either run, core and specialist disagreements, and additional place or core predictions. This selection concentrates on known differences. It cannot estimate performance on unseen forms.

- **Complete interpretation.** Both judges found both readings usable on 41 pairs. Both accepted only the previous reading on four, concerning three affiliate questions from one employer and one recruiting text notice. Both accepted only the new reading on one, which distinguished optional initials from a confidentiality obligation. They split on sponsorship and nursing duration. The original review grades remain unchanged.
- **Place codes alone.** Both judges agreed on all 48. In the 18 cases where the judges flagged a role for present location, nine previously included a suitable place code. All 18 do now. Six of the nine gains are outside the reference's mixed group. They excluded 30 from this check. Agreement on a suitable code does not establish that every extra code was warranted.
- **Independent recount.** A separate agent parsed the sealed readings and reviews and reproduced all 118 comparisons. All 60 form-level policy summaries passed in both runs. In both runs the agents assigned all 27 controls on the two restricted forms to the applicant. On individual controls the first action matched 184 / 193 applicant routes, down from 185. Nine selected a contextual check instead. The new discrepancy concerns a personal rating of what influenced the applicant. Keep that choice with the applicant. No live actions were attempted.

## Recommendation

Keep the earlier instruction as the comparison baseline. Preserve two focused ideas for a smaller revision. First, ask which facts change the decision and identify those evidence needs separately from the field being classified. A question about commuting can require current location without becoming a request to disclose an address. Second, preserve alternatives and scope. Zero professional time in a specialty does not establish new-graduate status. A named example does not narrow an inclusive rule.

The [six disputed dependencies](dependencies.csv) need a separate evidence annotation. Three are conditional, so an agent may be able to decide without requesting the location. Preserve those branches when testing a narrower prompt. Record any agreed corrections in a new reference revision. Keep this reference frozen and report future runs against both versions where they differ. Require the narrower prompt to retain the location gains without losing the affiliation, consent or sponsorship distinctions. No new candidate fields are justified.

## Separate evidence check

In [15 targeted cases](retrieval.csv), each of two independent readers selected the expected confirmed records and made all 15 expected decisions, including six deferrals. A record score of 1 means the selected set matched exactly. Both readers deferred when an experienced nurse had zero relevant professional months and the available choices left the correct category uncertain. They also distinguished the current employer from an unrelated one and a known office from an unresolved assignment.

These cases use supplied, small synthetic profiles validated against the unchanged schema. The readers received the recorded questions, choices and limited context. They did not receive the answer key or either classification output. These results test whether the evidence can support the distinction. They do not compare prompts, test retrieval at scale or demonstrate full application completion.

## Reading the evidence

The [group table](layers.csv), [80 occupation and group combinations](layers-by-role.csv) and [run history](history.csv) preserve the denominators. The [comparison table](comparison.csv) pairs the same controls by group, core component, topic and occupation. Component rows overlap. The [change list](changes.csv) includes any change to strict, reviewed, exact or topic status. No live action, product change or holdout access occurred.

[First readings](first.csv) agree with the exact concept set and action for 450 of 455 core-only controls and 11 of 15 mixed controls. All 33 specialist topics agree with the reference with no extra topics. These figures precede review of the explanations.

## Living checklist

- [x] Verify the same 60 development forms and 1,068 controls. Only six copies of the matching instruction differ across 1,025 input files.
- [x] Freeze the prompt, topic vocabulary, original key, reviewer rules and comparisons.
- [x] Seal six independent readings.
- [x] Check each sealed reading with a different reviewer.
- [x] Check targeted evidence selection and deferrals separately from classification.
- [x] Compare gains and losses by core component, mixed controls, occupation, specialist topic and remaining decisions.
- [x] Reconcile exceptions, independently check counts and recommend what to retain.

| Batch | Forms | Controls | First reading | Review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Reviewed |
| B | 10 | 188 | Frozen | Reviewed |
| C | 10 | 172 | Frozen | Reviewed |
| D | 10 | 181 | Frozen | Reviewed |
| E | 10 | 172 | Frozen | Reviewed |
| F | 10 | 175 | Frozen | Reviewed |

Reference SHA-256 `31a5b4d5b21b1c901e05de5d0f1b463b3b122ac0150ad3df16d5dee5b87c4351`. Prompt SHA-256 `c115d6995bfe26177a1c533439f806324222d257bcdf250b9c2988945c31982b`. Topic assignments SHA-256 `f5f584049bb8d40092680dd9a9e010f48f75ea0c63f8b2128443b20f103cf8ac`.

The separate lookup check uses 15 synthetic profiles and six recorded controls. Readers see the original question, choices, limited context and candidate records. Each must cite the decisive confirmed records, including applicable partial facts, and distinguish sufficient evidence from deferral. Score the decision and record set separately. Two fresh readers get different orderings. Pre-reading key SHA-256 `ce13542797a1043d4d839322418ba6593d40ab500c8b48f16dc2195ef89419f0`.
