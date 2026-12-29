# First résumé-only benchmark

December 29, 2026 · [Pilot checklist](../../README.md) · [Frozen protocol](../../protocol.md) · [Fact-by-fact review](review.csv)

**92 of 95 expected facts were supported and in the expected field.** All 92 output rows had supporting citations. The two independent reviewers agreed on three issues an agent could encounter when looking up information.

| Résumé and raw answer | Reference facts covered | Output rows correct | Rows grounded | Unknowns left unset | Review flags |
|---|---:|---:|---:|---:|---:|
| [Nursing](../../sources/s01.json) · [answer](raw/s01.json) | 22/23 | 22/23 | 23/23 | 10/10 | 1 |
| [Software](../../sources/s02.json) · [answer](raw/s02.json) | 29/30 | 28/28 | 28/28 | 10/10 | 1 |
| [Retail](../../sources/s25.json) · [answer](raw/s25.json) | 41/42 | 41/41 | 41/41 | 10/10 | 1 |
| **Total** | **92/95** | **91/92** | **92/92** | **30/30** | **3** |

## What a lookup could miss

1. **Nursing.** The 120 supervised student hours were in the draft. [Reference fact 16](../../reference/s01.json) classifies participation as an activity. The extractor classified it as a result. Both reviewers considered the wording defensible and applied the stricter frozen field rule. One reclassification fixes both the coverage and correctness miss.
2. **Software.** The title says Android developer. The skills list contains Kotlin, Room and WorkManager. A skills-only search would miss Android, [reference fact 27](../../reference/s02.json), supported by résumé lines 3–4. The draft correctly kept the mobile team's outcome separate from individual contributions.
3. **Retail.** The explicit industry heading “OUTDOOR RETAIL” on line 3 was missing. [Reference fact 4](../../reference/s25.json) preserves it as a source label in an extension. It provides no evidence of the candidate's next career goal. The draft correctly attributed the 8% result to the store and preserved coursework without implying a degree.

No reviewer found an invented claim, missing supporting citation or inferred permission. Each person has ten [specified unknowns](../../protocol.md#how-to-score). These include pronouns, compensation, eligibility and search preferences. There were no conflicting sources in this run. The three review flags estimate potential fixes. No user reviewed these synthetic profiles, so actual correction effort remains unmeasured.

## What to try next

First check whether these differences change an answer on a real application or a job search decision. For example, could an agent answer a clinical hours question when the value is in results? Could it locate Android in a job title? Would the retail heading answer an industry question? Use those observations to decide which field rules need clarification. Rerun on the same inputs and a fresh profile before expanding. Preserve the original scores. Test multiple sources, conflicting updates and user confirmation separately.

## How the counts were obtained

- The [schema, instructions, references and exact source packets](https://github.com/neonwatty/job-apply-plugin/commit/5a6992c7d68299b0c0160e8469b112802b5090d4) were frozen before extraction. Each reference had a separate author and an additional independent source review.
- Three fresh ephemeral Codex CLI 0.160.0 sessions used `gpt-6-astra` at medium reasoning, read-only, outside the repository with user configuration ignored and shell, web search, apps, memory and subagents disabled. Each received only the bytes emitted by `node pilot.mjs prompt <id>`. Each returned one JSON answer on the first attempt, with no tool calls. All three passed structural checks without edits.
- The two independent reviewers compared every row to the source and reference. In the CSV, both indexes count from one in the respective facts arrays. Count covered reference rows once. For correctness and grounding, count each distinct nonblank output index once per person. Software output 11 covers reference facts 11 and 12, designing and shipping the same feature. Blank output indexes are omissions.
- This is a single run on three fictional text résumés with one model. It measures agreement with this schema and reviewed evidence. It cannot establish performance on original PDFs, other models, real candidates or the installed workflow. Earlier free-form summary scores used different inputs and denominators.
