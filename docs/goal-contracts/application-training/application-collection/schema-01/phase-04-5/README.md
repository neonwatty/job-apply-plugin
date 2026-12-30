# Phase 4.5 · Which parts of the schema can we trust?

[Shared profile](../profile.md) · [Prior development run](../phase-04/repeat/README.md)

**Keep the nine core families.** The 60 development forms support [this boundary](boundary.md). They also show where the agent can recognize a question but choose codes that could lead to incomplete retrieval. Focus the next refinement on place and scope. Leave the 71 candidate fields unchanged.

[Core by component and occupation](core.md) · [Specialists by occupation and topic](occupations.md) · [Prior runs](history.csv) · [All differences and review failures](exceptions.csv)

## Three separate questions

| Group | Employers | Strict controls | Strict required controls | Forms passing every control in group |
|---|---:|---:|---:|---:|
| Core alone | 60 | 451 / 455 | 395 / 399 | 56 / 60 |
| Core combined with other requirements | 12 | 8 / 15 | 8 / 15 | 5 / 12 |
| Occupation-specific evidence | 13 | 31 / 33 | 29 / 31 | 11 / 13 |

A strict pass requires the expected set of concepts, first action, specialist topic where applicable and independent acceptance of the interpretation. A correct handoff can pass. A justified alternate coding can pass review while missing strict agreement. Zero observations have no score. Each control belongs to one group. A form may contain several groups.

- **Core.** Across both core groups, reviewers accepted the meaning of 470 / 470. Only 49 / 60 forms matched every core-related control strictly. A second challenge of the 11 differences found three where a lookup based on codes alone could omit present residence. The eight omissions involved three components. Readers missed five city codes, one country code and two whole-locality codes.
- **Occupation.** Of 50 broad skill questions, only 33 required specialist evidence. No specialist topic was predicted on the other 1,035 controls. Software engineering, forward-deployed engineering and B2B sales lack specialist examples here. Nine of the 14 topics have evidence from just one employer. Keep the topics as retrieval guidance until further examples justify a change.
- **Other decisions.** Seven of 329 application decisions failed review. The failures concerned the precise scope of an exercise, declarations, confidentiality, veteran status, clinical privacy, accommodations and pay units. These still matter even if every shared field matches.

## What changed since the previous run?

The same 60 forms went to six fresh readers with a revised instruction and separate topic vocabulary. Six other agents reviewed their sealed work. One agent independently recounted the results and another challenged the core discrepancies. A final reader checked the public tables against the reports. We sealed the [first readings](first.csv) before scoring the interpretations. The original references stayed fixed.

| Group | Controls | Previous exact | Current exact | Previous accepted | Current accepted |
|---|---:|---:|---:|---:|---:|
| Core alone | 455 | 437 | 451 | 455 | 455 |
| Mixed | 15 | 6 | 8 | 15 | 15 |
| Other shared facts | 219 | 205 | 212 | 218 | 219 |
| Specialist | 33 | 32 | 33 | 31 | 32 |
| Transferable | 11 | 11 | 11 | 10 | 11 |
| Personal or task | 4 | 2 | 1 | 4 | 4 |
| Ambiguous | 2 | 2 | 2 | 2 | 2 |
| Application decisions | 329 | 272 | 274 | 325 | 322 |

Exact here measures only concepts and action, so the old and new runs are comparable. Only this run tested specialist topics. Seven review gains and seven losses cancel out in the overall count. Of the 14 net additional exact core-only matches, 13 came from two restricted forms (D11 and D37) where earlier readers had repeated the applicant-only code on individual controls. Both runs preserved the handoffs. The other 58 forms improved by one net exact core-only match. Five of the eight current review failures had matching concepts and action. This is why the [group results](layers.csv) and [all 80 occupation and group combinations](layers-by-role.csv) should accompany each run. A new set of readers and reviewers also introduces variability. These data cannot establish a prompt effect in isolation.

**Before Phase 5**, check whether the proposed evidence lookup retrieves every required fact on the three place questions flagged in the [core audit](core.md). Preserve the distinction between zero relevant professional months and no professional practice in nursing. Retain handoffs when the source, conditions or permissions are insufficient. The six reserved forms remain closed. This study measured offline classification and evidence sufficiency. Actual applicant answers, browser filling and submission remain untested here.

## Living checklist

- [x] Retain the 60 development forms, 1,068 controls, baseline readings and six closed holdouts.
- [x] Audit each shared field and separate occupation evidence from general evidence and application decisions.
- [x] Freeze the boundary, reference and scoring rules before new readings.
- [x] Collect six first readings of all 60 forms.
- [x] Have six separate reviewers inspect every interpretation and restriction.
- [x] Check contrasting synthetic evidence against recorded questions without filling or disclosing anything.
- [x] Report counts by core component, by occupation and by evidence type. Show mixed controls separately and make missing observations explicit.
- [x] Reconcile losses, spurious matches and denominators before deciding what to change.

[Rules](protocol.md) · [Specialist topics](topics.csv) · [Prompt](prompt.md) · [Review instructions](rubric.md)

| Reader | Forms | Controls | First pass | Independent review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Reviewed |
| B | 10 | 188 | Frozen | Reviewed |
| C | 10 | 172 | Frozen | Reviewed |
| D | 10 | 181 | Frozen | Reviewed |
| E | 10 | 172 | Frozen | Reviewed |
| F | 10 | 175 | Frozen | Reviewed |

Frozen topic assignments SHA-256 `f5f584049bb8d40092680dd9a9e010f48f75ea0c63f8b2128443b20f103cf8ac`. The original reference SHA-256 remains `31a5b4d5b21b1c901e05de5d0f1b463b3b122ac0150ad3df16d5dee5b87c4351`.

The separate evidence test pairs 12 recorded core questions covering all 15 components plus three specialist questions with two synthetic profiles each. Two fresh readers independently assessed the same 30 cases in shuffled order without seeing the key. Each matched the expected decision on [24 / 24 core and 6 / 6 specialist cases](contrasts.csv), including 14 deferrals. The scenario pairs use synthetic facts with real recorded controls. They check whether evidence suffices. They do not test searching a candidate profile. The pre-test key digest is `5cb720262756ed93c8b825caa2c4ff26c0b1572230406485b4ef84e71f437d36`.
