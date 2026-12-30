# What changed in the repeat?

[Decision and checklist](README.md) · [Baseline](../README.md) · [Every form](forms.csv) · [Every issue in either run](exceptions.csv)

## Why exact agreement fell

Both readings routed all 27 controls on the two applicant-only applications to the person. The repeat attached a human-only code to more individual fields. On 23 of those 27 fields, this extra code alone accounted for an exact mismatch, compared with seven in the baseline. On D37 alone, 17 previously exact mappings stopped matching. For example, the email field went from a single email code to email plus the form restriction. The handoff stayed the same. Across the other 59 forms exact matches increased by five. Keep the unadjusted score for comparisons.

| Scored against the same key | Baseline | Repeat |
|---|---:|---:|
| Exact concepts | 1,003 | 990 |
| Exact first action | 1,026 | 1,032 |
| Both exact | 979 | 967 |
| Both exact on required fields | 607 | 601 |
| Every required field exact on the same form | 26 | 26 |
| Every observed field exact on the same form | 18 | 19 |
| Exact matches that missed a condition in review | 17 | 6 |

Reviewers accepted 99 of the 101 different mappings in the repeat. They flagged five reference issues. On D20-023 both the reader and reference missed a condition, so the repeat received no credit. The remaining four were accepted. The key is unchanged.

## Which forms changed?

Four forms gained a pass across every required field. Three lost it. Of the prior 52 passes, 49 passed again. All 13 forms previously identified as possible profile-only completions passed on their 71 required mappings in both runs. None of those results ensures that a real candidate has all the necessary information or permission to use it.

| Required-field result | Form | Occupation | Decisive distinction |
|---|---|---|---|
| Gained | D21 | Marketing | Peak monthly budget for one account versus actual spending |
| Gained | D32 | Nursing | Any affiliate versus only named affiliates in three history checks |
| Gained | D36 | Machine learning | Which employer immigration filings qualify |
| Gained | D55 | Project management | Customer onboarding versus onboarding in general |
| Lost | D05 | Retail | Whether named short video formats are required or merely illustrative |
| Lost | D20 | Marketing | At least one screening check applies, and the physical precedes employment |
| Lost | D37 | Machine learning | A human handoff was correct, but the reader mentioned an unavailable menu option |

Four more forms still had at least one required miss. D03 and D31 repeated a prior issue. One concerns the applicant's choice about consideration for other jobs, the other distinguishes zero months in a specialty from no nursing experience. D22 and D33 recovered prior misses but introduced new ones around separate advertising platforms and the scope of hiring checks. The one optional miss in the repeat concerned a qualification for veteran status on D07.

## Where are the errors?

| Group | Controls | Baseline errors | Repeat errors |
|---|---:|---:|---:|
| Variation at several employers | 771 | 4 | 2 |
| Variation at one employer | 297 | 15 | 6 |
| Required fields | 679 | 13 | 7 |
| Optional fields | 380 | 6 | 1 |
| Required within optional entries or uncertain status | 9 | 0 | 0 |

The first two rows and the last three are separate breakdowns of the same 1,068 controls. Each occupation contributes six forms. With equal weight for each of the 390 variations, the reviewed score went from 95.77% to 98.41%. Exact agreement by the same measure went from 83.72% to 83.75%. The development set informed both the vocabulary and the new prompt.

## Where did reviewers agree?

The initial reviewers saw the reference and the labeled reader output. Only this second comparison concealed which run produced each reading. Two additional agents each examined the same 50 field pairs independently. These included all 25 fields that failed either review and 25 randomly selected cases that passed both, matched on occupation, requirement and action where possible. The agents saw the observed controls and source evidence. Each pair was randomly ordered for each agent. Run labels, previous grades, the reference and the instruction change were hidden.

| Initial comparison | Cases | Both reviewers accepted only the repeat | Both accepted only the baseline | Both accepted both readings | Reviewers differed |
|---|---:|---:|---:|---:|---:|
| Fixed | 17 | 7 | 0 | 5 | 5 |
| Regressed | 6 | 0 | 0 | 5 | 1 |
| Missed twice | 2 | 0 | 0 | 2 | 0 |
| Sample of retained passes | 25 | 1 | 0 | 24 | 0 |

The seven consistently supported fixes included five marketing questions, one question about disability history and one about nominating contacts. In a nursing field accepted on both initial readings, the paired reviewers favored the version that explicitly described seeking feedback. The second review used a selected sample and lacked the reference. It provides a check on interpretation. The original reviews determine the full-set scores.

In particular, the paired reviewers accepted both readings for a field where the repeat mentioned an unavailable choice. The recorded menu still matters. Keep the conservative grade, retain the underlying evidence and confirm real choices before selecting anything.

## Frozen repeat readings

All 1,068 IDs were returned once with a valid vocabulary and an action. [Exact results by form](first.csv) are frozen before semantic review. Concept sets matched on 990 fields and first actions on 1,032. Both matched on 967, including 601 of 679 required fields. On 26 of 60 forms every required field matched exactly.

## Data and methods

Six fresh agents each interpreted ten development forms, one per occupation, using the inherited Codex setting. Each reader received only the assigned observations, source views, instructions and vocabulary. Six other agents each inspected one sealed batch, including controls that matched the reference. A further agent independently reproduced the counts from both runs. The comparisons use a single pass per form, with no estimate of ordinary variation between runs. The readers saw recorded forms without candidate answers. They made no live visits.

- [Transition counts](transitions.csv) and [individual forms](forms.csv) track what passed twice, improved, regressed or missed twice. The labels are kept, gained, lost and missed. Other fields comprise optional, within-entry and uncertain requirements.
- [First readings](first.csv) and [review by form](byform.csv) join by form ID. [Groups](groups.csv) separates occupations, stages, platforms, paired employer order and reader batches. [Slices](slices.csv) breaks down the field counts and variation averages.
- [Exceptions across runs](exceptions.csv) contains every control that failed either review. [Repeat disagreements](outliers.csv) includes every mismatch with the key plus flagged exact matches. Its challenged column is reserved for individual appeals as in the baseline. The separate paired comparison has its own [results](paired.csv). Before and after mean that only the baseline or only the repeat reading passed. Split means the two reviewers differed.
- [Action comparison](decisions.csv) shows reference and predicted first actions. Appropriate deferral counts as a successful interpretation. No mapping authorizes a disclosure, consent, submission or restricted task.
