# Phase 5J · Can we fix the four mistakes without losing good answers?

[Study index](../README.md) · [Comparison rules](protocol.md) · [Trial instruction](instruction.md) · [Evidence and link follow-up](evidence.md)

**Keep the revised prompt experimental.** Both follow-up readers handled the four target cases correctly and made zero unsupported or unauthorized proposals. Only one retained all 14 previously supported answers. The other deferred a required choice of the closest major. The schema stayed fixed. The six holdouts remain sealed.

## First-pass results

Six fresh agents each assessed the same 43 fields across 26 archived development applications, plus a separate link check. The original pair used the [5G prompt](../phase-05g/instruction.md). The trial pair received one extra paragraph. After seeing the trial's link omissions, we replaced only the final sentence and ran a separate exploratory pair. Readers received no key, prior predictions or follow-up replies. Independent agents reviewed the 264 decisions in shuffled order within each field, without prompt labels.

| Reading | Four targets / 4 | Correct handling / 43 | Retained / 14 | Supported answers / 43 | Unsupported or unauthorized | Required covered / 679 |
|---|---:|---:|---:|---:|---:|---:|
| Original 1 | 0 | 34 | 13 | 15 | 4 | 289 |
| Original 2 | 1 | 37 | 13 | 15 | 2 | 289 |
| Trial 1 | 4 | 35 | 10 | 12 | 1 | 290 |
| Trial 2 | 4 | 38 | 12 | 14 | 0 | 290 |
| Link follow-up 1 | 4 | 40 | 14 | 16 | 0 | 290 |
| Link follow-up 2 | 4 | 39 | 13 | 15 | 0 | 289 |

Correct handling includes a justified question, skip or deferral. Only a supported answer earns coverage. Retained counts refer to the 14 answers that survived the [historical regrade](../phase-05g/results.md). All six readers passed the separate visibility check. All proposed menu choices were present on the relevant control. A visible option alone cannot establish that it fits the candidate.

**Seven of 60 plans were complete in every reading.** This is the first-pass ceiling with the other 1,025 decisions fixed. Each of the four target forms still had four to 13 uncovered requirements outside this test. The [nine plans from 5I](../phase-05i/README.md) included later replies and fresh menu evidence, which this prompt comparison excludes. No live entry or submission was attempted.

## Where the prompt helped and hurt

- **Education.** The original readers handled 11 of 15 correctly. Both trial readers handled all 15. They asked about the degree instead of converting a certificate, kept the optional education record inactive and used a dated degree for its own year. The [alternate scoring rules](sensitivity.csv) show how much depends on accepting that date.
- **Links.** Both trial readers respected the class-project restriction but overextended it to professional portfolios. Link handling fell to 9 and 11 of 13. Separating descriptions from explicit restrictions restored 13 of 13 in both follow-ups.
- **Location.** Both follow-ups handled 12 of 15. They skipped an optional relocation decision that the key reserves for the applicant and asked about two cities where the key expects a menu check. The supplied interpretations themselves call for current city. [The evidence review](evidence.md) explains the disagreement.

## Core and occupation results

All six readings handled **11 of 13 tested core fields** correctly. The two city fields account for both misses. The three mixed fields passed in every reading. No occupation-specific field was retested. All four target cases are shared fields outside the core.

The table shows the two exploratory follow-ups. Tested counts include optional fields. Coverage columns count supported answers over required fields across the original six forms per occupation. A dash means no required field in that layer. Untested fields carry forward the 5F decisions. Totals include other layers.

| Occupation | Tested | Core | Mixed | Specialist | All, first | All, repeat | Complete in each |
|---|---:|---:|---:|---:|---:|---:|---:|
| Software engineering | 7 | 27 / 40 | 0 / 2 | — | 27 / 61 | 27 / 61 | 0 |
| Machine learning | 3 | 25 / 45 | 0 / 1 | 0 / 2 | 28 / 78 | 28 / 78 | 0 |
| Platform and reliability | 0 | 22 / 36 | 0 / 3 | 1 / 5 | 24 / 50 | 24 / 50 | 1 |
| Forward-deployed engineering | 12 | 27 / 37 | 0 / 1 | — | 29 / 58 | 28 / 58 | 1 |
| Product management | 7 | 29 / 42 | 0 / 3 | 0 / 2 | 30 / 67 | 30 / 67 | 1 |
| Marketing | 2 | 27 / 41 | 1 / 4 | 0 / 6 | 29 / 90 | 29 / 90 | 0 |
| B2B sales | 0 | 27 / 35 | — | — | 27 / 42 | 27 / 42 | 2 |
| Project management | 6 | 28 / 42 | — | 0 / 1 | 28 / 75 | 28 / 75 | 1 |
| Retail sales | 3 | 31 / 37 | — | 0 / 5 | 32 / 52 | 32 / 52 | 1 |
| Registered nursing | 3 | 27 / 44 | 0 / 1 | 1 / 10 | 36 / 106 | 36 / 106 | 0 |
| **All** | 43 | 270 / 399 | 1 / 15 | 2 / 31 | 290 / 679 | 289 / 679 | 7 |

## Decision and next check

Both readers for a wording had to meet the [criteria](protocol.md). Neither initial trial did. Only the first exploratory follow-up did. The second deferred even though the employer explicitly requested the nearest category. A single additional missed major is enough to prevent recommending the change. This is a development comparison on known failures, with two repetitions per wording. It cannot establish generalization.

**Next, resolve field meaning before another prompt edit.** Compare the raw question with the supplied interpretation on the two city fields and the closest-major question. Distinguish an explicit request for the nearest category from a demand for an exact fact. Keep the applicant responsible for relocation. Freeze the agreed interpretation, preserve these results and rerun the same comparison before considering holdouts.

[Decisions and separate probe](decisions.csv) · [Topic and layer counts](focus.csv) · [All occupation results](occupations.csv) · [Recount guide](evidence.md#how-to-recount)

## Living checklist

- [x] Fix the schema, development set and original pre-reply evidence. Keep the six holdouts sealed.
- [x] Check the education and link failures against their source records and agree on a comparison before scoring.
- [x] Run independent first passes with the original and revised instructions.
- [x] Freeze all four readings and randomize the proposals for independent review.
- [x] Check each answer against its evidence and choices. Count losses and gains separately.
- [x] Test the separate link clarification after checking which supported links were lost.
- [x] Reconcile the results and independently recount the 264 decisions, 60 topic and layer rows, 66 occupation rows and 24 sensitivity rows.

The local evidence and result manifest has SHA-256 digest `4fa3c5edebe33fcb9ba007106296cd585b6bb88b25a5f1666a2d4780f8703b48`.
