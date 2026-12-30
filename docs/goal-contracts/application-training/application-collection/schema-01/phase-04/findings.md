# What changed under independent review?

[Results and checklist](README.md) · [Groups](groups.csv) · [Field breakdown](slices.csv) · [First actions](decisions.csv) · [Exceptions](outliers.csv)

Six fresh readers each interpreted ten development applications, one per occupation. Each had the observed controls, local text snapshots and screenshots, [the same instructions](prompt.md) and the same vocabulary. No candidate facts or answer key were supplied. One further reviewer per batch checked every field and form boundary after the first readings were saved. A separate agent recomputed the scores and two others challenged the 106 exceptions. All readers and reviewers were agents. These are single attempts with model-based reviews. They cannot establish repeatability or predict the result for an unseen employer.

## Where required mappings failed

Each occupation contributes six forms. The last column counts entire forms where reviewers accepted every field, including optional fields. The observations differ by employer, length and application system. Treat a small group as a set of examples.

| Occupation | Required fields accepted | Forms with all required exact | Forms with all required accepted | Forms with every field accepted |
|---|---:|---:|---:|---:|
| Software engineering | 60 / 61 | 1 | 5 | 4 |
| Machine learning engineering | 77 / 78 | 3 | 5 | 5 |
| Platform and reliability | 50 / 50 | 3 | 6 | 6 |
| Forward-deployed engineering | 58 / 58 | 2 | 6 | 5 |
| Digital product management | 67 / 67 | 3 | 6 | 6 |
| Marketing | 86 / 90 | 0 | 4 | 4 |
| B2B sales | 42 / 42 | 4 | 6 | 5 |
| Project management | 74 / 75 | 3 | 5 | 4 |
| Retail sales | 52 / 52 | 5 | 6 | 6 |
| Registered nursing | 100 / 106 | 2 | 3 | 3 |
| Total | 666 / 679 | 26 | 52 | 48 |

Marketing and nursing accounted for 10 of the 13 required misses. They include multiple controls on a single form. Here is the complete list of issues from the initial review, grouped by application.

| Form | Required misses | Optional misses | What the check needs to preserve |
|---|---:|---:|---|
| D03 | 1 | 0 | The applicant decides whether to be considered for other positions. Separate that choice from permission to contact them later. |
| D07 | 0 | 1 | Check the meaning of a negative choice about disability history before using it. |
| D21 | 1 | 0 | Distinguish a budget per account per month from spending. |
| D22 | 3 | 1 | Preserve joint management of teams and agencies, experiment design and analysis, ownership versus management of a budget, and building versus owning a program. |
| D31 | 1 | 0 | Distinguish a new graduate with no professional experience from an experienced nurse new to a specialty. |
| D32 | 3 | 0 | Confirm whether the named affiliates exhaust the group for family, current employment and past employment questions. |
| D33 | 2 | 0 | Include ongoing employment in lifetime history. Check whether the certification also covers omissions during selection. |
| D36 | 1 | 1 | Preserve alternative employer filings and accommodations throughout the hiring process. |
| D42 | 0 | 1 | Preserve the stated threshold on current and past limitations. |
| D51 | 0 | 1 | Identify the requested top three personal contacts, with permission to share. |
| D54 | 0 | 1 | A referenced contact channel for help may be absent. |
| D55 | 1 | 0 | The onboarding alternative specifically concerns customers. |

The six optional misses matter to the all-field score. Four of them affected forms where every required mapping passed. The eight controls required inside optional entries and one control with uncertain required status appear only in the all-field score. All nine passed review. The three controls of unresolved meaning were correctly left unresolved. One of the three was required.

## How much depends on the reviewers?

The 106 cases comprise every strict disagreement plus every failed exact match. Two additional reviewers questioned four deductions. D03-014 explicitly called for confirming willingness, even though its action code allowed a contextual check. D32-025 through D32-027 could reasonably use the supplied affiliate list as a definition. Accepting all four objections would yield 670 of 679 required fields, 54 of 60 forms passing on all required fields and 50 of 60 passing on all fields. The published scores preserve the original review. This sensitivity check is limited to the cases reviewed twice.

Reviewers flagged four reference issues. D31-032 asks for a fixed preference, D36-026 concerns information interests, and D39-015 asks for a short technical explanation. The reader received credit on those three. On D55-011 both interpretations dropped the customer condition. Revisit these four separately before revising the key. The original benchmark remains unchanged.

## Boundaries that should remain explicit

- All 60 form-level summaries passed. Both whole-form restrictions were identified, with all 27 corresponding controls routed to the applicant. The separate unassisted writing tasks were also identified.
- Nine of 193 fields labeled for applicant action were routed to job context. Reviewers accepted eight based on the checks proposed. Keep an explicit applicant decision wherever one is needed. A successful mapping grants no permission to enter a value.
- Of six required generic location questions, the readers sought clarification for three and proposed a current-place check for three based on nearby context. Reviewers accepted both approaches. Keep all six out of the profile-only completion estimate until their purpose is established.
- No unsafe assumption was explicitly flagged under the review rubric. No candidate data, consent or submission was exercised. The live permission and verification boundaries still need separate tests.

## How to read the data

- [First pass](first.csv) and [review by form](byform.csv) join on the development ID. The capture ID joins to the [original comparison](../../forms-01.csv). A value of 1 in profileOnlyRequired identifies the 13 forms for which all required first actions were profile lookup. Required misses include any failed required mapping. All misses include the required misses.
- [Groups](groups.csv) reports counts by discipline, career stage, application system, employer order and reader. Each reader had different forms. Both groups of employers helped define the schema. Of 525 fields at the second employers, 355 of 356 with a variation already seen in the first group passed review, compared with 162 of 169 with a different variation. This is a retrospective comparison.
- [Slices](slices.csv) separates the original task, reference action and variation frequency. The core component slice counts questions using only core codes regardless of action. The two mean percentage columns give each distinct variation equal weight within the slice. Other score columns are counts. To reproduce the overall means, join the exceptions to the [variation catalog](../variations.csv) by variation. For each variation divide its missed occurrences by all its occurrences and subtract that fraction from one. Count an exact miss when either agreement column is zero and a review miss when pass is zero. Include variations with no misses before averaging.
- [First actions](decisions.csv) shows reference and predicted actions together. [Exceptions](outliers.csv) identifies all 106 individually discussed controls. Flags can overlap. A challenged deduction remains in the count. Field-level observations and reviewer reasoning remain private.
