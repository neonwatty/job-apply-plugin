# Diagnostic audit of 39 required concept differences

[Mapping baseline](../README.md) · [Original differences](../differences.csv) · [Mapping task](../prompt.md)

**Most differences came from how readers expressed the same meaning.** Across 26 development forms, 34 of 39 different code sets preserved the request when the written check and form instructions were included. Four cases point to the answer key and one needs a clearer instruction to the agent. None of the 39 demonstrates a need to expand the schema.

| Required differences by requested information | Valid alternative | Reference correction | Prompt clarification | Schema gap | Total |
|---|---:|---:|---:|---:|---:|
| Profile only | 7 | 0 | 0 | 0 | 7 |
| Profile and application context | 5 | 1 | 0 | 0 | 6 |
| Application context only | 22 | 3 | 1 | 0 | 26 |
| **Total** | **34** | **4** | **1** | **0** | **39** |

[Inspect all 39 cases](cases.csv). All four core-only differences were defensible. Five of the six mixed location differences were alternatives. One reference narrowed the geographic area. No required specialist control missed the general concept. The missing clinical training topic on D33-041 was a separate topic error and remains outside these 39.

## What to correct first

These are recommendations. The keys, reader instructions, schema and measured scores stay frozen.

| Reference | Observed issue | Proposed correction |
|---|---|---|
| D05-015 | The employer explicitly separates base salary from a bonus. | Map the requested target range to base pay. Keep the advertised range separate from the applicant's. |
| D31-032 | A development plan is selected from six choices. | Replace the writing task with a plan selection. Leave the number of selectable options open. |
| D33-023 | The field asks about ability to follow a workplace policy. | Treat this as a screening question. The form has a separate certification. |
| D48-018 | The form asks about the surrounding area. The reference specifies residence in the county. | Keep the wider area and the commute requirement distinct. A strict boundary could exclude a person living just outside it. |

**One prompt clarification concerns the scope of employment agreements (D20-024).** The agent referred to current and prior restrictions without specifying which could affect the new job. That could include expired or unrelated agreements. Both initial reviewers accepted the check. The full question and an independent follow-up confirmed that the effect on the new role matters. This is a risk in how the instruction is expressed. No applicant answer was tested.

## Where codes alone could lose context

On eight fields both reviewers flagged a possible loss if only the predicted codes reach the next agent. One more field, D36-018 on availability for a fixed period, drew a single flag. These overlap the diagnoses above. Whether those risks would lead to wrong answers remains untested.

- D14-005, D35-005 and D46-017 need a current-location check alongside a work arrangement. D47-011 needs a city and either a state or a country.
- D02-008 and D02-009 need original writing as well as an assistance restriction. D37-018 carries the restriction at the form level.
- D33-025 requires a department as well as dates and a role.

**Recommended next test.** On those eight cases, compare what an agent looks up using codes alone against what it looks up with the accompanying checks and applicable form instructions. Score missing and unnecessary lookups separately before considering a schema change.

## Differences by occupation

Each occupation has six development forms. Required counts include every required field. The last three columns show the diagnoses for the audited subset.

| Occupation | Required | Audited | Alternative | Reference | Prompt |
|---|---:|---:|---:|---:|---:|
| Software engineering | 61 | 6 | 6 | 0 | 0 |
| Machine learning | 78 | 8 | 8 | 0 | 0 |
| Platform and reliability | 50 | 1 | 1 | 0 | 0 |
| Forward-deployed engineering | 58 | 2 | 2 | 0 | 0 |
| Product management | 67 | 4 | 4 | 0 | 0 |
| Marketing | 90 | 10 | 8 | 1 | 1 |
| B2B sales | 42 | 1 | 1 | 0 | 0 |
| Project management | 75 | 2 | 2 | 0 | 0 |
| Retail | 52 | 2 | 1 | 1 | 0 |
| Nursing | 106 | 3 | 1 | 2 | 0 |
| **Total** | **679** | **39** | **34** | **4** | **1** |

## Living checklist

- [x] Reconcile the 39 required differences against the frozen development inputs. Keep the separate specialist topic mismatch outside this audit.
- [x] Verify the first 39 masked assessments from three independent reviewers.
- [x] Verify 39 additional assessments from three fresh reviewers, with the source labels shuffled independently.
- [x] Assign three further evidence checks on disputed decisions, scope and related controls.
- [x] Compare all 78 assessments and record a diagnosis for each field in the [case ledger](cases.csv).
- [x] Resolve the three split decisions against archived help and form-wide instructions.
- [x] Independently reconcile the final ledger, all 78 votes, risk flags and diagnoses. Preserve the original scores and all six holdouts.

## Decision rules

Assess what each question asks and what evidence would resolve it. Full offline permission applies automatically. Ignore the availability of answers, grants and routing choices. Check the codes together with the written explanation. Separately flag where relying on the codes alone might lead to the wrong evidence. A difference in wording or granularity alone does not establish a failure.

- **Valid alternative** means both interpretations preserve the request and its material qualifications.
- **Prompt failure** means the reference is supported and the reader's interpretation loses or invents material meaning that the vocabulary can express.
- **Reference error** means the archived key needs correction under the existing vocabulary. Flag any independent reader error alongside it.
- **Schema gap** requires a specific distinction that the vocabulary plus its accompanying check cannot express.

If the evidence is insufficient, keep the case unresolved. Restrict this audit to diagnosis. Leave changes to prompts, vocabulary or scores for a separate decision.

## How to read the ledger

The sample contains every required row in the [baseline difference list](../differences.csv) with unequal concept sets. It excludes optional controls and differences in topic alone. The 640 exact matches were outside this audit, so their meaning has not been reassessed here. The baseline remains **640 of 679** exact required concept sets and **34 of 60** forms with every required set matched.

Six fresh readers worked in two groups of three. Each reviewer assessed 13 cases against archived form evidence. For each field, the key and prediction were presented with their written checks in independently randomized A/B positions. Reviewers could consult the blank form, vocabulary and archived views. The ledger translates their choices back to the original sources. Each row records both judgments and the number of reviewers who flagged a possible issue using just the predicted codes.

The reviewers agreed on **36 of 39** decisions. Both accepted the pair in 32 and both preferred the prediction in four. Three additional reviewers inspected 17 selected fields with the full application context, including all three disagreements. The final review also checked the 22 remaining fields and challenged the proposed corrections. For adjudication we consulted the full form policies, dictionary definitions and supporting context in the frozen reference. The original votes remain in the ledger.

- **D14-005.** Preserve the actual office list and exceptions when checking the five-day requirement. The summary relies on the help for office names. Neither shorthand is sufficient by itself.
- **D37-018.** The agent's full-form instruction explicitly includes all entries under the assistance restriction. The field-level note by itself could lose that scope.
- **D48-018.** One reviewer took county residence as shorthand for the wider area. The reference repeats the narrower boundary in both scope notes. We recommend a correction because a person outside the county could still be in the area.

Two other cases illustrate why the final evidence check mattered.

- **D49-014.** Both initial reviewers preferred the prediction. The short reference check reads like an open list. Its linked context explicitly enumerates the employer's covered actions, and the [sponsorship definitions](../../fields.csv) require checking the employer's definition across both time periods. Retain the prediction's explicit reminder as a useful alternative. The [historical review](../../phase-04-5/exceptions.csv) flagged the shorter key and the scope problem on D20-024.
- **D38-022.** A follow-up reviewer questioned whether the explanation implied multiple selections. The affirmative option itself groups one or more qualifying categories. The reader listed that response alongside a negative response and a decline. We accepted it as shorthand for one choice. A future check should make the single selection explicit.

The ledger uses the [occupation codes](../../phase-04-5/occupations.csv) and [original layers](../../phase-04-5/boundary.md). The additionalCheck flag identifies the 17 fields escalated before final review. View identifiers are local to each form. A prediction-only vote favors the agent over the reference. Code risk votes count only concerns about the predicted codes in isolation. Raw observations, screenshots, review notes and assignments remain private.
