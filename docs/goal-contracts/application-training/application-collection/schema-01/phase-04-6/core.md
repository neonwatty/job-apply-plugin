# Core field audit

[Study](README.md) · [Core definition](../phase-04-5/boundary.md) · [15 components](core.csv) · [Nine families](families.csv) · [All 150 occupation and component combinations](core-by-role.csv)

## Pure core controls

455 controls ask for core components alone. Of those, 399 are required. Full match means the complete concept set and first action agree with the frozen reference. Accepted means an AI reviewer accepted the meaning and proposed check. Strict requires both and no unsupported specialist topic. A correct handoff can pass. Component rows overlap where one question requests multiple facts. Use the distinct-control row for totals.

| Component | Observed | Full match | Accepted | Strict | Strict on required |
|---|---:|---:|---:|---:|---:|
| Given name | 23 | 23 | 23 | 23 | 23 / 23 |
| Family name | 23 | 23 | 23 | 23 | 23 / 23 |
| Full name | 33 | 33 | 33 | 33 | 33 / 33 |
| Email | 62 | 62 | 62 | 62 | 62 / 62 |
| Résumé | 60 | 60 | 60 | 60 | 56 / 56 |
| Phone number | 52 | 52 | 52 | 52 | 43 / 43 |
| Dialing prefix | 23 | 23 | 23 | 23 | 19 / 19 |
| Current work authorization | 37 | 37 | 37 | 37 | 35 / 35 |
| Sponsorship now | 39 | 38 | 38 | 37 | 36 / 38 |
| Sponsorship later | 39 | 38 | 38 | 37 | 36 / 38 |
| City | 15 | 12 | 15 | 12 | 11 / 14 |
| State or region | 6 | 5 | 6 | 5 | 5 / 6 |
| Country | 2 | 1 | 2 | 1 | 1 / 2 |
| Whole locality | 27 | 26 | 26 | 26 | 20 / 21 |
| LinkedIn | 52 | 52 | 52 | 52 | 23 / 23 |
| Distinct controls | 455 | 450 | 453 | 449 | 393 / 399 |

## Detection across pure and mixed controls

Detection means the requested field code appeared, even when the action or a different component was wrong. Extras are uses of that code on controls where it was absent from the reference, across all 1,068 controls. Some differences reflect a valid alternate encoding. A locality field cannot identify its own purpose.

| Component | Occupations | Employers | Code found | Omitted | Extra | Mixed strict |
|---|---:|---:|---:|---:|---:|---:|
| Given name | 10 | 23 | 23 / 23 | 0 | 0 | — |
| Family name | 10 | 23 | 23 / 23 | 0 | 0 | — |
| Full name | 10 | 33 | 33 / 33 | 0 | 0 | — |
| Email | 10 | 60 | 62 / 62 | 0 | 0 | — |
| Résumé | 10 | 60 | 60 / 60 | 0 | 0 | — |
| Phone number | 10 | 52 | 52 / 52 | 0 | 0 | — |
| Dialing prefix | 10 | 23 | 23 / 23 | 0 | 0 | — |
| Current work authorization | 10 | 40 | 41 / 41 | 0 | 0 | 2 / 4 |
| Sponsorship now | 9 | 43 | 45 / 45 | 0 | 1 | 4 / 6 |
| Sponsorship later | 9 | 43 | 44 / 44 | 0 | 0 | 3 / 5 |
| City | 9 | 19 | 20 / 21 | 1 | 10 | 6 / 6 |
| State or region | 4 | 7 | 6 / 7 | 1 | 2 | 1 / 1 |
| Country | 3 | 3 | 2 / 3 | 1 | 2 | 0 / 1 |
| Whole locality | 9 | 27 | 26 / 27 | 1 | 1 | — |
| LinkedIn | 10 | 50 | 52 / 52 | 0 | 1 | — |

## What the family totals can hide

A family matches only when all its requested components match within a control. Work authorization and the two sponsorship horizons remain separate. The same question can test both horizons.

| Family | Employers | Components exact | Whole control exact | Whole control accepted |
|---|---:|---:|---:|---:|
| Name | 56 | 79 / 79 | 79 / 79 | 79 / 79 |
| Email | 60 | 62 / 62 | 62 / 62 | 62 / 62 |
| Résumé | 60 | 60 / 60 | 60 / 60 | 60 / 60 |
| Phone | 52 | 75 / 75 | 75 / 75 | 75 / 75 |
| Current work authorization | 40 | 41 / 41 | 39 / 41 | 41 / 41 |
| Sponsorship now | 43 | 45 / 45 | 42 / 45 | 44 / 45 |
| Sponsorship later | 43 | 44 / 44 | 41 / 44 | 43 / 44 |
| Locality | 43 | 52 / 55 | 50 / 55 | 54 / 55 |
| LinkedIn | 50 | 52 / 52 | 52 / 52 | 52 / 52 |

## Every core control needing a second look

This includes both interpretation errors and exact differences. An accepted difference can still require clarification before retrieval. The two code columns refer to the entire control.

| ID | Group | Reference | Reader | Review |
|---|---:|---:|---:|---:|
| D08-010 | core | sponsor_future+sponsor_now / profile | sponsor_future+sponsor_now / profile | scope |
| D10-005 | core | residence / clarify | city+country+state / profile | scope+action |
| D11-008 | mixed | immigration_status+work_auth / applicant | immigration_status+sponsor_now+work_auth / applicant | equiv |
| D14-005 | mixed | country+site / context | city+country+site / context | key |
| D18-007 | core | city / profile | city / clarify | equiv |
| D21-012 | mixed | scope_review+sponsor_future+sponsor_now+work_auth / context | scope_review+sponsor_future+sponsor_now+work_auth+work_auth_future / context | equiv |
| D22-006 | core | city+country+state / profile | residence / profile | equiv |
| D28-006 | core | city / profile | city / clarify | equiv |
| D36-015 | mixed | sponsor_future+sponsor_now+status_rule / context | immigration_status+sponsor_future+sponsor_now+status_rule / context | equiv |
| D49-014 | core | sponsor_future+sponsor_now / profile | sponsor_future+sponsor_now+status_rule / context | key |

## Core by occupation

The cells below report exact concept and action agreement plus independent acceptance on pure core controls. A dash means there was no observation. The [long table](core-by-role.csv) also includes mixed controls, required-only counts, omissions and extras. The occupation codes are defined in the [occupation breakdown](occupations.md).

| Component | SW | ML | PL | FD | PM | MK | BS | PJ | RS | RN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Given name | 1 / 1 | 3 / 3 | 1 / 1 | 1 / 1 | 2 / 2 | 2 / 2 | 2 / 2 | 3 / 3 | 4 / 4 | 4 / 4 |
| Family name | 1 / 1 | 3 / 3 | 1 / 1 | 1 / 1 | 2 / 2 | 2 / 2 | 2 / 2 | 3 / 3 | 4 / 4 | 4 / 4 |
| Full name | 5 / 5 | 3 / 3 | 5 / 5 | 5 / 5 | 2 / 2 | 3 / 3 | 3 / 3 | 3 / 3 | 2 / 2 | 2 / 2 |
| Email | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 7 / 7 | 7 / 7 |
| Résumé | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 | 6 / 6 |
| Phone number | 4 / 4 | 6 / 6 | 6 / 6 | 5 / 5 | 5 / 5 | 4 / 4 | 5 / 5 | 5 / 5 | 6 / 6 | 6 / 6 |
| Dialing prefix | 1 / 1 | 3 / 3 | 1 / 1 | 1 / 1 | 2 / 2 | 2 / 2 | 2 / 2 | 3 / 3 | 4 / 4 | 4 / 4 |
| Current work authorization | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 3 | 3 / 3 | 3 / 3 | 3 / 3 | 5 / 5 | 4 / 4 | 4 / 4 |
| Sponsorship now | 5 / 5 | 4 / 5 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 4 | 3 / 3 | 5 / 5 | — | 5 / 5 |
| Sponsorship later | 5 / 5 | 4 / 5 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 4 | 3 / 3 | 5 / 5 | — | 5 / 5 |
| City | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 2 | 2 / 3 | — | 0 / 1 | 1 / 1 | 4 / 4 |
| State or region | — | — | — | 1 / 1 | 1 / 1 | 1 / 2 | — | — | — | 2 / 2 |
| Country | — | — | — | — | 1 / 1 | 0 / 1 | — | — | — | — |
| Whole locality | 3 / 3 | 2 / 3 | 4 / 4 | 3 / 3 | 4 / 4 | 3 / 3 | 2 / 2 | 3 / 3 | 2 / 2 | — |
| LinkedIn | 4 / 4 | 6 / 6 | 6 / 6 | 7 / 7 | 5 / 5 | 4 / 4 | 6 / 6 | 5 / 5 | 5 / 5 | 4 / 4 |

## All questions about place or work arrangements

Use the [fixed set of 88 controls](place.csv) when evaluating the instruction on location. This includes current or intended place, work sites, travel and attendance. The first three groups are disjoint.

| Reference concepts | Prior strict | Current strict | Prior accepted | Current accepted |
|---|---:|---:|---:|---:|
| Locality without work arrangement | 46 / 49 | 45 / 49 | 49 / 49 | 48 / 49 |
| Locality and work arrangement | 0 / 6 | 5 / 6 | 6 / 6 | 6 / 6 |
| Work arrangement without locality | 29 / 33 | 20 / 33 | 33 / 33 | 33 / 33 |
| All three groups | 75 / 88 | 70 / 88 | 88 / 88 | 87 / 88 |

Strict passes on the 77 required controls in these groups went from 65 to 61. The key assigns 33 questions a work-arrangement code without a locality code. Eight new strict losses in that group included a place code. Six concern current location, one intended work location and one seasonal location. The ninth added an interest code.

The [six current-place questions](dependencies.csv) illustrate the distinction between evidence and disclosure. They involve proximity, conditions on relocation or ability to commute. A city may help locate the right record. A city name alone cannot establish the distance to an office, an attendance commitment or willingness to move. When a confirmed alternative independently settles a question, avoid collecting more facts.

## What changed relative to Phase 4.5?

| Group | Previous strict | Current strict | Current accepted |
|---|---:|---:|---:|
| Core alone with place | 45 / 48 | 44 / 48 | 47 / 48 |
| Other core alone | 406 / 407 | 405 / 407 | 406 / 407 |
| Mixed with place | 1 / 7 | 6 / 7 | 7 / 7 |
| Other mixed | 7 / 8 | 5 / 8 | 8 / 8 |

The seven mixed place controls include six work-site questions and a combined address. The address matched in both runs. Exact agreement on the six work-site combinations rose from zero to five. D14-005 now calls for country and site as intended and adds a city check for a local exception. D35-005 and D46-017 now explicitly retrieve locality alongside work arrangements. They previously relied on the written check to recover current base.

The count of omitted place components fell from eight to four. Extra place components rose from nine to 15 across the full data. The new mapping recovered 512 of 516 core component occurrences. It added 17 core codes beyond the reference, including one sponsorship code and one LinkedIn code. A count of extra codes measures disagreement with the key. It cannot by itself establish that an agent would ask an unnecessary question.

In [blind comparisons](paired.csv), D03-012, D04-033, D16-010, D18-014, D22-005 and D47-012 benefited from a current location code according to both judges. The reference groups these under application decisions. They illustrate why field classification and the facts used to decide it deserve separate checks. Two other additional city lookups address an intended work base or seasonal whereabouts. Neither establishes current residence.

The three new mixed disagreements outside place (D11-008, D21-012 and D36-015) add sponsorship, future authorization or immigration status. Reviewers accepted their intent. On core-only D08-010, one reader described a broad sponsorship request too narrowly even with the right codes. D10-005 still leaves the purpose of a location lookup open. When the surrounding form does not resolve the purpose, verify before selecting a record.
