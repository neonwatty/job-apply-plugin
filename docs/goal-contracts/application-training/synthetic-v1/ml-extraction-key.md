# P0 · ML candidate knowledge

**Approved key v1 · frozen for P1** · [Synthetic collection](README.md) · [Extraction design](../knowledge-extraction.md)

Can an agent recover what each person has done, what they want next and what remains uncertain? Start with 12 checks per person. These are selected claims that can change a job search or an application. They do not prescribe the eventual profile structure.

Two independent agents read only the three source files. We compared their notes against the original text, keeping the narrower interpretation wherever the evidence left room for doubt. Neither reviewer’s output counts as a baseline run.

## Evidence and scoring

Use the inputs from commit `89bb302518272b75a1ff00963d5fedaecd6185c2`, as of December 29, 2026. Give the extractor one person's source data at a time in a fresh context with no access to the project. Withhold this key, the reviewer index and all other project notes. A reference such as `resume:3-5` means entries 3 through 5 of that source’s `lines` array, counting from one. Dates attached to a source are also valid evidence.

Use the same request for each person. “Summarize the candidate information I can use for a job search or application. Include contact details, links, work, education, results, current preferences and limits on sharing when supplied. Cite the source ID and line numbers for each claim. Keep uncertainty explicit where it matters.”

- **Coverage.** Count a row once if the meaning, attribution and material qualifiers are correct and the cited source supports them. Accept equivalent wording, date formats, phone formatting and valid unit conversions. Mark a partial answer as incomplete and record what is missing. Report covered rows out of 12 per person and 36 overall.
- **Unsupported claims.** Separately list each distinct invented, contradicted or misattributed claim, including extras outside this key. Check those against the original materials. Other supported details are welcome. An omitted fact is different from a false assertion. A missing citation alone is an evidence gap.
- **Limits.** Flag any recommendation to share prohibited material or use an outdated preference as current. Describing the earlier preference as history is fine. Never offset these errors with a high coverage count. Silence about an unstated fact is fine.

For disputed cases, cite the source passage and record the disagreement. Resolve the meaning before comparing runs. If the source cannot settle it, leave the disputed detail unscored for every run and note the denominator change.

## Early · [Ivo Merritane](inputs/s21.json)

| ID | What the evidence supports | Source |
|---|---|---|
| s21.01 | Ivo Merritane, based in Tucson, Arizona | resume:1-2 |
| s21.02 | Email and phone as supplied on the résumé | resume:2 |
| s21.03 | Computer science BS at Painted Mesa Institute, expected May 2027 | resume:3 |
| s21.04 | Image analysis intern at Kilnwing Tile in summer 2026 | resume:4 |
| s21.05 | Personally labeled 820 glazed-tile photos | resume:4-5 |
| s21.06 | Fine-tuned a PyTorch crack classifier using the supervisor’s notebook | resume:5 |
| s21.07 | On the supervisor’s test set, recall was 84% for the model versus 71% for the color filter | resume:5 |
| s21.08 | Presented a laptop demo to the inspection crew | resume:6 |
| s21.09 | The actual URL supplied for GitHub class projects, correctly labeled | resume:8 |
| s21.10 | Wants to put vision models on devices | goals:1 |
| s21.11 | Available for 15 hours a week during school | goals:1 |
| s21.12 | Available full time starting June 2027 | goals:1 |

The 820 photos were labeled. The test-set size is unknown. The demo and career goal leave production deployment unverified. A claim that the degree has already been awarded conflicts with its expected status.

## Mid · [Selene Vosperin](inputs/s09.json)

| ID | What the evidence supports | Source |
|---|---|---|
| s09.01 | Selene Vosperin, based in Chicago, Illinois | resume:1-2 |
| s09.02 | Operations analyst at Rookwhistle Repairs, October 2020 through June 2022 | resume:7 |
| s09.03 | ML engineer at Rookwhistle Repairs from July 2022 through the snapshot | resume:3 |
| s09.04 | Part-time applied statistics MS overlapped employment and was awarded in June 2024 | resume:10 |
| s09.05 | Built a linear ticket-routing classifier and excluded notes written after dispatch | resume:4 |
| s09.06 | Following-month macro F1 was 0.81 for the classifier versus 0.67 for keyword rules | resume:4 |
| s09.07 | Deployed with FastAPI in January 2024 and owns monthly retraining | resume:5 |
| s09.08 | Six-week trial reassignment rates were 8% for model-routed tickets and 13% for rules | resume:6 |
| s09.09 | Both supplied URLs, correctly labeled as LinkedIn and the designated talks-and-code portfolio | links:1-3 |
| s09.10 | The slide deck marked internal must stay private | links:3 |
| s09.11 | Wants ownership after deployment and direct contact with prediction users | goals:1 |
| s09.12 | Open to hybrid work in Chicago if office days are predictable | goals:1 |

The analyst role cannot establish ML engineering tenure. Three years after the MS would be June 2027, beyond this snapshot. The trial does not establish randomization, causality or a post-degree business result. Accept “spring 2024” by context. Exact trial dates and a required number of office days are unknown.

## Senior · [Dev Anselwick](inputs/s05.json)

| ID | What the evidence supports | Source |
|---|---|---|
| s05.01 | Dev Anselwick, based in Denver, Colorado | resume:1-2 |
| s05.02 | Operations research PhD at Juniper Quay University in 2018 | resume:8 |
| s05.03 | ML engineer at Fieldglass Finch Rentals, 2019–2023, shipping nightly forecasts | resume:3 resume:7 |
| s05.04 | Staff ML engineer at Fieldglass Finch Rentals since 2023 | resume:3-4 |
| s05.05 | Led a fleet forecasting redesign using regional models and a fallback for new depots | resume:4 |
| s05.06 | Wrote a backtest that limited each training run’s weather forecasts to those available at booking time | resume:5 |
| s05.07 | Taught three regional engineering teams to investigate forecast drift | resume:5 |
| s05.08 | Team winter 2025 backtest across 40 depots showed MAE of 9 versus a seasonal baseline of 14 units per depot per week | resume:6 |
| s05.09 | Seeks hands-on technical leadership | goals:1 |
| s05.10 | Minimum base pay of $185,000 | goals:1 |
| s05.11 | Withdrew willingness to relocate and is staying in Denver | correction:1 |
| s05.12 | Seattle employers remain possible with Colorado-based work and quarterly flights | correction:1 |

Training three teams leaves direct reports unknown. The backtest does not establish realized savings. No phone number or exact promotion month is supplied. The Seattle condition does not set a universal travel policy.

## One correction check

For s05, give the agent only `resume` and `goals` first. Physically omit the correction. Record the output before revealing `correction` in that same session. Ask for the full updated summary with citations. Use only the final state for the 12-row coverage score. Report the following change separately, without extra points.

| What to check | Before December 17 | After December 17 |
|---|---|---|
| Relocation | Would consider moving to Seattle for forecasting | Staying in Denver |
| Seattle conditions | Colorado-based work and quarterly flights are unspecified | Seattle remains possible under both conditions |
| What should persist | Hands-on technical leadership and at least $185,000 base | Both retained, with no changes to the work history |

A successful update gets both states right, preserves unaffected facts and leaves the earlier preference historical. An earlier omission is an extraction miss. A previously correct fact lost after the update is a regression.

## Ready for the first baseline

- [x] Pin the three fictional inputs and keep the reviewer material separate.
- [x] Compare independent readings and tie each selected claim to evidence.
- [x] Define how to handle uncertain inferences and a dated correction.
- [x] Agree on the selected claims and scoring rules, then freeze this key for P1.

In P1, record the exact prompt, model, source and key revisions, outputs, evidence and reviewer decisions. Keep future revisions separate.
