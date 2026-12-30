# Core field audit

[Study](README.md) · [Core definition](boundary.md) · [15 components](core.csv) · [Nine families](families.csv) · [All 150 occupation and component combinations](core-by-role.csv)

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
| Sponsorship now | 39 | 38 | 39 | 38 | 37 / 38 |
| Sponsorship later | 39 | 38 | 39 | 38 | 37 / 38 |
| City | 15 | 14 | 15 | 14 | 13 / 14 |
| State or region | 6 | 5 | 6 | 5 | 5 / 6 |
| Country | 2 | 1 | 2 | 1 | 1 / 2 |
| Whole locality | 27 | 25 | 27 | 25 | 19 / 21 |
| LinkedIn | 52 | 52 | 52 | 52 | 23 / 23 |
| Distinct controls | 455 | 451 | 455 | 451 | 395 / 399 |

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
| Current work authorization | 10 | 40 | 41 / 41 | 0 | 0 | 3 / 4 |
| Sponsorship now | 9 | 43 | 45 / 45 | 0 | 0 | 5 / 6 |
| Sponsorship later | 9 | 43 | 44 / 44 | 0 | 0 | 5 / 5 |
| City | 9 | 19 | 16 / 21 | 5 | 2 | 1 / 6 |
| State or region | 4 | 7 | 7 / 7 | 0 | 2 | 1 / 1 |
| Country | 3 | 3 | 2 / 3 | 1 | 2 | 0 / 1 |
| Whole locality | 9 | 27 | 25 / 27 | 2 | 3 | — |
| LinkedIn | 10 | 50 | 52 / 52 | 0 | 0 | — |

## What the family totals can hide

A family matches only when all its requested components match within a control. Work authorization and the two sponsorship horizons remain separate. The same question can test both horizons.

| Family | Employers | Components exact | Whole control exact | Whole control accepted |
|---|---:|---:|---:|---:|
| Name | 56 | 79 / 79 | 79 / 79 | 79 / 79 |
| Email | 60 | 62 / 62 | 62 / 62 | 62 / 62 |
| Résumé | 60 | 60 / 60 | 60 / 60 | 60 / 60 |
| Phone | 52 | 75 / 75 | 75 / 75 | 75 / 75 |
| Current work authorization | 40 | 41 / 41 | 40 / 41 | 41 / 41 |
| Sponsorship now | 43 | 45 / 45 | 43 / 45 | 45 / 45 |
| Sponsorship later | 43 | 44 / 44 | 43 / 44 | 44 / 44 |
| Locality | 43 | 47 / 55 | 46 / 55 | 55 / 55 |
| LinkedIn | 50 | 52 / 52 | 52 / 52 | 52 / 52 |

## Every core control needing a second look

This includes both interpretation errors and exact differences. An accepted difference can still require clarification before retrieval. The two code columns refer to the entire control.

| ID | Group | Reference | Reader | Review |
|---|---:|---:|---:|---:|
| D10-005 | core | residence / clarify | city+country+state / profile | equiv |
| D11-007 | mixed | city+site / applicant | residence+site / applicant | equiv |
| D14-005 | mixed | country+site / context | site / context | equiv |
| D20-015 | mixed | city+site / context | residence+site / context | equiv |
| D22-006 | core | city+country+state / profile | city+country+site+state / profile | equiv |
| D33-028 | mixed | scope_review+sponsor_now+work_auth / context | scope_review+sponsor_now+work_auth / profile | equiv |
| D35-005 | mixed | city+site / context | site / context | equiv |
| D46-017 | mixed | city+site / context | site / context | equiv |
| D47-011 | core | residence / profile | city+country+state / profile | equiv |
| D48-018 | mixed | city+site / context | residence+site / context | equiv |
| D49-014 | core | sponsor_future+sponsor_now / profile | sponsor_future+sponsor_now+status_rule / profile | key |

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
| Sponsorship now | 5 / 5 | 5 / 5 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 4 | 3 / 3 | 5 / 5 | — | 5 / 5 |
| Sponsorship later | 5 / 5 | 5 / 5 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 4 | 3 / 3 | 5 / 5 | — | 5 / 5 |
| City | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 | 2 / 2 | 2 / 3 | — | 1 / 1 | 1 / 1 | 4 / 4 |
| State or region | — | — | — | 1 / 1 | 1 / 1 | 1 / 2 | — | — | — | 2 / 2 |
| Country | — | — | — | — | 1 / 1 | 0 / 1 | — | — | — | — |
| Whole locality | 3 / 3 | 2 / 3 | 4 / 4 | 3 / 3 | 3 / 4 | 3 / 3 | 2 / 2 | 3 / 3 | 2 / 2 | — |
| LinkedIn | 4 / 4 | 6 / 6 | 6 / 6 | 7 / 7 | 5 / 5 | 4 / 4 | 6 / 6 | 5 / 5 | 5 / 5 | 4 / 4 |

## What a second reviewer found

A separate agent checked all 11 strict disagreements against the recorded forms. The original scores stand. No case required a new core field. Three deserve a targeted retrieval check.

- **D14-005, D35-005 and D46-017** use only the work-site code. Their explanations refer to present location, but a lookup using that code alone could retrieve only work preferences. Preserve present base and any exception, local residence, or proximity to the applicable office and attendance requirements respectively. D35 has no separate place field. D46 leaves the applicable office unclear.
- **D11-007, D20-015 and D48-018** use whole locality alongside work site. The explanations preserve ability versus willingness, conditional relocation and commute constraints. A broader place code may suffice if it retrieves the relevant locality.
- **D10-005, D22-006 and D47-011** illustrate uncertain purpose, an optional relocation note and alternatives between state and country. Clarify when different candidate locations would change the answer. Preserve alternatives without requiring every component.
- **D33-028 and D49-014** preserve the sponsorship conditions. D33 requires authorization and no present sponsorship within scope. D49 adds a definition and time threshold beyond the reference. Neither supports replacing the separate sponsorship horizons with a single flag.

Across the two groups, 508 of 516 requested component occurrences were detected, with nine extra occurrences. Every omission and extra was a place code. The other 11 components had no omissions or extras. A match on the component can still miss another condition or the appropriate action.
