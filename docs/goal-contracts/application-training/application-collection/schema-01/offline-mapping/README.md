# Field mapping with full offline permission

[Study index](../README.md) · [Reusable facts](reuse-01/README.md) · [Answer evaluation](answer-00/README.md) · [Living checklist](answer-loop.md) · [Latest comparison](repeat-03/README.md) · [Previous repeat](repeat-02/README.md) · [First repeat](repeat-01/README.md) · [Benchmark instructions](repeat-01/prompt.md) · [Baseline instructions](prompt.md) · [All counts](scores.csv) · [Every code or topic difference](differences.csv)

**The agent matched the exact concepts for 455 of 462 required profile-only questions (98.5%).** Across all types of required questions it matched 640 of 679 (94.3%). All required concepts matched on 34 of 60 forms.

These are new counts from the [archived Phase 4.5 mappings](../phase-04-5/README.md) on 60 development forms. The original readers mapped every field before receiving candidate answers or grants. We rescored their predictions without considering routing, permission, available candidate data or ability to fill a form. No new agent predictions or live entries were made. The [later answer study](../phase-05k-extension/README.md) measured a different task. Its 291 supported answers are not a mapping score.

[Diagnostic audit of the 39 required code differences](audit-39/README.md) · [Case ledger](audit-39/cases.csv)

## Where does the schema fit?

| Target in the original reference | Exact required concept sets | Forms matching every required set in the group |
|---|---:|---:|
| Profile codes only | 455 / 462 | 54 / 60 |
| Both profile and application codes | 4 / 10 | 4 / 10 |
| Application codes only | 181 / 207 | 25 / 44 |
| All required fields | 640 / 679 | 34 / 60 |

Counting both rows with at least one profile code gives 459 of 472 required questions and 49 of 60 forms with all of those questions matched exactly.

A profile code describes reusable candidate information. Application codes include decisions, consent, evidence checks and questions about a particular opportunity. A question classified entirely with application codes can still need profile evidence to answer. Forms count once per group when they have a required field in it.

- All six differences in the combined group concerned worksite and location. Three predictions omitted the city or country code. Three used residence in place of city. [Independent reviewers](../phase-04-5/core.md) accepted the meaning of all six. The three worksite-only predictions could miss a lookup if the next agent reads only the codes. [Check whether the location is requested or supporting evidence](../phase-04-7/README.md) before expanding the schema.
- The seven profile-only disagreements concerned locality, name components, education and sponsorship. For example, the agent supplied education level where the reference called for the degree.
- Of the [178 required fields](../phase-05f/permissions.csv) previously counted as permission blockers in the answer exercise, **all 178 were evaluated and 159 matched exactly**. This subset overlaps the groups above. It adds no extra fields to the denominator.

## Core and occupational evidence

The nine core families accounted for 395 exact mappings in 399 required core-only fields. For required specialist questions all 31 matched the general concepts, and 30 also matched the specialist topic. One reader missed the clinical training topic. Requiring both codes and topic yields 639 of 679 required fields. Across all 1,068 observations the corresponding counts are 1,014 for concepts alone and 1,013 including topic.

The [score table](scores.csv) reports all ten occupations, their core, mixed and specialist results, and the [eight original layers](../phase-04-5/boundary.md). The original mixed layer combines core and noncore concepts. The target split above instead checks which dictionary contains each code. A zero denominator means no observations.

## Repeat the measurement

1. Assign the [mapping task](prompt.md) with the vocabulary and blank development observations. Full permission is automatic. Keep keys, earlier results and the six holdouts separate from readers.
2. Freeze predictions. Compare unordered sets of requested codes by field reference. Count omissions, extras and unmapped fields as differences. Count every reference once. Score specialist topics separately. No permission or handoff decision enters either calculation.
3. Check material meaning independently, including qualifiers, conditions and any ambiguity. Keep disagreements about the reference visible. Exact code agreement alone cannot establish that the interpretation is correct, or that a candidate supplied the answer.
4. Report the field and form counts separately. For the archived comparison, group each original set by membership in the two dictionaries and use the original required flags. Cross-check all 60 form totals against the [first readings](../phase-04-5/first.csv) and each discrepancy against the [exception list](../phase-04-5/exceptions.csv). Replacing permission, routing and answer metadata in memory left every mapping result unchanged.
