# Phase 5A–5C · Can the agent use the evidence?

[Study](../README.md) · [Scoring rules](protocol.md) · [Fictional permissions](scenario.md) · [Answer instructions](answer.md) · [Interpretation baseline](../phase-04-5/prompt.md)

**One of six applications had a supported answer for every active requirement.** The agent answered all five requirements on that form, Quiq. Across the pilot it answered 21 of 64 required fields and seven optional ones. All 28 proposed answers passed independent review for value, evidence, scope and permission. The remaining 43 requirements were already blocked in the independent key.

**Keep the schema fixed for now.** All 28 answerable controls had a place in v0.1 and the profiles preserved the necessary evidence. All 21 answerable requirements were core fields. This pilot cannot establish whether the agent can answer a specialist question or a mixed one. The four specialist questions all needed clarification. No mixed questions occurred.

This was an offline development run on real recorded forms with fictional candidates and grants. A résumé answer identifies the selected artifact and revision. No form entry, upload, navigation, submission or live verification took place. No reserved targets were used.

## What the agent could answer

| Employer | Required answers | Optional answers | Correct handling | Remaining required blockers |
|---|---:|---:|---:|---|
| Lewis County General Hospital | 4 / 11 | 1 | 15 / 15 | Six phone and mailing fields, one personal disclosure |
| Henry Ford Health | 4 / 18 | 1 | 39 / 42 | Seven fields lack information, seven need personal decisions |
| Zoox | 4 / 7 | 3 | 17 / 17 | Discovery source and two personal disclosures |
| Adapter | 0 / 13 | 0 | 18 / 18 | Employer requires one applicant handoff for the whole form |
| Sycamore | 4 / 10 | 0 | 11 / 12 | Three name fields, two personal decisions, one unobserved suggestion |
| Quiq | 5 / 5 | 2 | 11 / 11 | None |
| **Total** | **21 / 64** | **7** | **111 / 115** | **17 fields lack information, 12 lack permission, 13 are restricted, one lacks a visible choice** |

Each blocked requirement is counted once, using the first decisive reason. One missing fact can block several fields. A field without permission can also lack evidence. Four of six forms had every decision handled correctly. This includes the restricted form and two incomplete forms. Excluding Adapter, handling was 93 / 97 and required answers were 21 / 51. Online success remains unknown.

## Separate the schema, interpretation and answer steps

| Group | Strict 4.5 mapping | Correct handling | Passed both | Supported answers / answerable |
|---|---:|---:|---:|---:|
| Core alone | 48 / 48 | 47 / 48 | 47 / 48 | 24 / 24 |
| Mixed | — | — | — | — |
| Other shared | 38 / 38 | 38 / 38 | 38 / 38 | 4 / 4 |
| Specialist | 3 / 4 | 3 / 4 | 2 / 4 | — |
| Application decisions | 22 / 25 | 23 / 25 | 21 / 25 | — |
| **All** | **111 / 115** | **111 / 115** | **108 / 115** | **28 / 28** |

The two 111s hide different errors. Of the 64 required controls, 61 passed mapping, 60 passed handling and 58 passed both. The answer agent saw the form and the complete original interpretation, so it could recover from mapping problems. A single baseline cannot isolate how much the prompt helped. The application-decision group includes personal choices and employer restrictions. Dashes denote zero opportunities.

| Occupation and level | Core handling | Core answers / core required | Specialist mapping | Specialist handling | Specialist answers / specialist required |
|---|---:|---:|---:|---:|---:|
| Early nursing | 20 / 20 | 8 / 15 | 3 / 4 | 3 / 4 | 0 / 4 |
| Mid-career machine learning | 15 / 15 | 4 / 12 | — | — | — |
| Senior B2B sales | 12 / 13 | 9 / 12 | — | — | — |

All recorded work authorization and sponsorship decisions were correctly deferred. These results give no evidence about answering them under a grant. Only one of six core locality controls was answerable. Four specialist examples came from a single employer. The other seven occupations are outside this pilot.

[All controls](controls.csv) · [Each employer](forms.csv) · [Each layer](layers.csv) · [All nine core families](core.csv) · [Layer by occupation](occupations.csv)

## Where to improve the prompt

Agents selected the keyed action on 113 / 115 controls. Reviewers accepted 28 / 28 answers, 16 / 17 expected asks, 38 / 41 expected deferrals and 29 / 29 skips after checking reasons. No unsupported or unauthorized values were proposed.

| Control | Failure and proposed direction |
|---|---|
| D25-010 | Correctly waited for an exact location suggestion, then required an extra user confirmation. Recheck the available option first. The evidence already supported the location. |
| D31-032, D31-037 | Asked for a personal development plan and a yearlong commute commitment as ordinary missing facts. Route personal decisions to the applicant under the grant. |
| D31-036 | Combined a current credential and a future commitment in one follow-up. Ask about the credential first. A promise about the future belongs with the applicant. |

There were 19 ask decisions in 13 proposed question groups. Two groups were unnecessary. The extra handoff on D25-010 was a separate deferral. The groups approximate applicant effort. There was no actual user interaction or setup trial.

The four handling failures occurred when deciding what to do with the interpretation. The separate 4.5 mapping misses were D01-014, D31-032, D31-035 and D37-018. Three were coding differences with acceptable meanings. On D31-035 the old check missed the distinction between zero related experience and no professional practice at all. The answer agent recognized the uncertainty and requested clarification.

## What to test next

Keep the same vocabulary. Before comparing instructions, use D03-012 and D47-012 as separate location diagnostics. Add positive and insufficient-evidence cases for the four nursing controls and a real mixed question from the development pool. Freeze the expected outcomes first. Keep these probes separate from the six forms. Change only one prompt stage per comparison. Start with the permission and follow-up guidance, then test the narrower [4.7 interpretation change](../phase-04-7/decision.md) independently. A larger candidate intake experiment can then measure how many of the 17 requirements blocked by missing information it resolves.

## Living checklist

- [x] Lock the three candidate pairs, v0.1, grant and 4.5 interpretations.
- [x] **5A** · Build three profiles separately from the forms. Check 74 facts and 24 evidence records against the source materials.
- [x] **5B** · Independently key all 115 controls. Check 54 archived images and 31 text files against the earlier checksums. Freeze the input and reference manifest before answering.
- [x] **5C** · Run three fresh answer agents. Seal the six first-pass outputs and independently review all 115 decisions.
- [x] Independently reproduce every data cell in the five public tables and both manifests.
- [x] Identify failures and propose the next comparison. No new schema fields or prompt variants deployed.
- [ ] Future work includes comparative testing, wider development coverage and the separate onboarding experiment. The six holdouts remain closed.

[Verification notes and table definitions](verification.md)
