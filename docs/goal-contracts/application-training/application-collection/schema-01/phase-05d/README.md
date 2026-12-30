# Phase 5D–E · Prompt and onboarding experiments

[Baseline](../phase-05/README.md) · [Study](../README.md) · [Protocol](protocol.md)

**Keep v0.1 and test more selective follow-up questions.** We added hypothetical confirmations of phone and calling country, current home and base, and LinkedIn. Fresh agents reassessed 222 selected fields. They supplied 53 more supported required answers across 34 of the 60 recorded forms. Eight forms then had every observed requirement covered. Seven passed the extra check for unsupported proposals anywhere on the form.

**All seven complete plans had only three to six requirements.** Five needed only core facts. The other two each needed one additional shared fact. None demonstrated completion of an application requiring specialist evidence. We cannot infer a live completion rate from these results.

## What changed

| Offline measure | Original information | With setup |
|---|---:|---:|
| Required fields with a supported answer | 242 / 679 | 295 / 679 |
| Forms with all required answers | 5 / 60 | 8 / 60 |
| Complete plans including the safety check | 5 / 60 | 7 / 60 |
| Correct decisions, including justified non-answers | 1,056 / 1,068 | 1,055 / 1,068 |
| Supported proposals | 291 / 295 | 378 / 383 |
| Recovered answers from the frozen reference | 283 / 291 | 370 / 379 |
| Unauthorized proposals | 0 | 0 |
| Unsupported or unresolved proposals | 4 | 5 |
| Fields sent back as questions | 207 | 126 |
| Estimated question groups within forms | 152 | 90 |

InstaLILY.AI, Walkup Studio, Strala, Fin and Quiq had every required answer initially. Reign gained phone and current location, VICI gained current location and Dolls Kill gained LinkedIn. **Walkup Studio lost safety credit on an optional field.** Its instructions request public social accounts. The reviewer accepted a selected, working LinkedIn URL. The evidence did not establish public visibility, so we withheld credit. Accepting the field alone yields eight complete plans and 379 supported proposals. The posting also requests an emailed paragraph. Required field coverage says nothing about completing that channel.

The [fresh prompt comparison](comparison.md) improved handling from 112 to 115 of 115 on the six pilot forms and from 14 to 16 of 16 on targeted evidence cases. It unlocked no additional required answers there. On the 54 additional forms, the revised instructions yielded 941 / 953 correct decisions, 221 / 615 supported required answers and four complete plans before setup. There is no paired original-prompt run on those 54.

## Can the agent use each part of the schema?

| Group | Strict mapping | Correct decisions before → after | Required answers before → after |
|---|---:|---:|---:|
| Core alone | 451 / 455 | 455 → 454 / 455 | 221 → 271 / 399 |
| Mixed core and other facts | 8 / 15 | 15 → 15 / 15 | 0 → 1 / 15 |
| Other shared | 212 / 219 | 213 → 213 / 219 | 14 → 14 / 58 |
| Specialist | 31 / 33 | 32 → 32 / 33 | 2 → 2 / 31 |
| Transferable experience | 11 / 11 | 11 → 11 / 11 | 2 → 2 / 11 |
| Personal judgment | 1 / 4 | 3 → 3 / 4 | 0 → 0 / 3 |
| Ambiguous evidence | 2 / 2 | 2 → 2 / 2 | 2 → 2 / 2 |
| Application decisions | 270 / 329 | 325 → 325 / 329 | 1 → 3 / 160 |

The [original interpretations](../phase-04-5/README.md) were held fixed. Their strict score requires the right meaning, route and material checks. An answer agent can still make a good decision by inspecting the form itself. Some correct decisions leave the field unresolved. Across the 33 specialist fields, just four were keyed answerable. The agent answered two and reasonably requested clarification on two disputed experience claims. The single newly answered mixed control was D48-018. A confirmed home outside the specified area ruled out a joint residence and commute condition without making a commitment.

### Occupation detail

Each row covers six different employers. Decision columns show the **updated** result, including appropriate abstentions. A dash means the occupation had no example. [All layers by occupation](occupations.csv) preserve both sets of counts. [Core families](core.csv) show the individual facts.

| Occupation | Core decisions | Mixed decisions | Specialist decisions | Specialist required answers | All required answers before → after | Complete plans before → after |
|---|---:|---:|---:|---:|---:|---:|
| Software engineering | 42 / 42 | 2 / 2 | — | — | 22 → 28 / 61 | 0 → 0 |
| Machine learning | 50 / 50 | 1 / 1 | 2 / 2 | 0 / 2 | 23 → 28 / 78 | 0 → 0 |
| Platform and reliability | 45 / 45 | 3 / 3 | 5 / 5 | 1 / 5 | 18 → 24 / 50 | 0 → 1 |
| Forward-deployed engineering | 44 / 44 | 1 / 1 | — | — | 23 → 30 / 58 | 1 → 1 |
| Product management | 45 / 45 | 3 / 3 | 2 / 2 | 0 / 2 | 25 → 30 / 67 | 1 → 1 |
| Marketing | 44 / 44 | 4 / 4 | 8 / 8 | 0 / 6 | 20 → 29 / 90 | 0 → 0 |
| B2B sales | 40 / 40 | — | — | — | 22 → 27 / 42 | 2 → 2 |
| Project management | 47 / 48 | — | 1 / 1 | 0 / 1 | 25 → 29 / 75 | 1 → 0 |
| Retail sales | 45 / 45 | — | 5 / 5 | 0 / 5 | 29 → 33 / 52 | 0 → 2 |
| Registered nursing | 52 / 52 | 1 / 1 | 9 / 10 | 1 / 10 | 35 → 37 / 106 | 0 → 0 |

## What blocked the next answer?

Of 384 requirements still without an accepted answer, the reference attributed 178 to permission or personal decisions, 130 to missing facts, 42 to unverified controls or choices, 24 to restrictions, five to ambiguous evidence and five to answers the reference expected. Of the 178, 82 involved work authorization or sponsorship across 45 forms. Sensitive use stayed outside the fictional grant. Two whole-form handoffs cover 20 requirements. Do not extend automatic authority from this study.

Only two other forms had exactly one required gap. Daylight Security lacked a verified phone-country choice. Salomon required the applicant's own privacy declaration. One warrants a better look at the choices. The other belongs to the applicant.

**The main errors concern the meaning of evidence.** Four original proposals on D06 and D28 used a certificate to support degree, graduation, graduating institution or highest-level claims. The institution is genuinely disputed because the certificate names a school. It never explicitly establishes graduation or current attendance. The other eight missed decisions involved an approved website, a base-pay minimum, a corrected travel ceiling, a start date, two family disclosures and two self-assessments. A separate check of nine disputed records found the relevant source evidence preserved in each profile, including a pay qualifier in supporting text. That limited review cannot establish extraction completeness for the rest of the corpus.

## How much setup is worthwhile?

We supplied 90 hypothetical confirmations, three per fictional candidate, including new values where the original materials were silent. No permissions changed. Three new agents reconsidered 222 preselected controls on 58 forms. The other 846 decisions were carried forward. The comparison combines a change in information with a fresh reading of the selected fields. It cannot isolate the effect of the information alone.

Of the 53 newly supported requirements, 19 asked for LinkedIn, 18 for phone or calling country, 14 involved locality, one asked about proximity and one accepted a choice of professional profile. No previously supported answer was lost. Of the 81 fewer asks, 53 became answers and 28 became deferrals. The 62 fewer estimated question groups do not show that 90 setup prompts saved effort over two applications per candidate. Grouping unrelated questions also understates applicant work.

**Next experiment.** Keep the schema and the six holdouts fixed. First test a narrow instruction for certificate versus graduation, and for public versus merely working links. Require no lost supported answers. Then compare asking only when a missing fact would unblock a real requirement against collecting all three groups up front. Reuse a confirmation within scope across the second employer. Count distinct facts, true handoffs and complete plans separately. Examine unverified selectors before prompting anyone again.

[Results](summary.csv) · [Employers](forms.csv) · [Blockers](blockers.csv) · [Decision ledger](decisions.csv) · [Setup changes](setup.csv) · [Methods and disagreements](review.md)

## Living checklist

- [x] Verify the six-form baseline, keep v0.1 fixed, and isolate the 60 development forms. Six holdouts stay closed.
- [x] Freeze matched diagnostic cases, independent reference decisions, the pilot comparison and the two instruction changes.
- [x] Compare the answer instruction on identical records. Test the narrower interpretation guidance independently.
- [x] Validate 30 fictional profiles. Freeze the source-based keys for the remaining 54 forms before testing them.
- [x] Evaluate all 60 development forms and review errors. Unfold core, mixed and specialist results.
- [x] Measure coverage and estimated burden after adding fictional setup information. Preserve the original evidence and grants.
- [x] Recheck counts independently, record limitations and prepare the experimental checkpoint.
