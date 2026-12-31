# Do different field codes change the answer?

[Study index](../README.md) · [Three-run history](repeat-03/history.csv) · [Last mapping experiment](repeat-03/README.md)

**[Round 0 complete](answer-00/README.md). Stopped with no actionable errors.** [Scoring protocol](answer-00/protocol.md) · [Reader instructions](answer-00/reader.md) Measure whether the codes help an agent find the right evidence and give a supported answer. Leave differences alone when both readings work equally well.

## Living checklist

- [x] Verify the 21 recurring differences, 28 distinct alternatives, 15 archived forms and matching fictional profiles for 13 candidates across eight occupations.
- [x] Resolve both independent design reviews. Separate initial retrieval from recovery, replicate material differences and keep mapping frozen.
- [x] Freeze inputs, reader instructions, assignments, scoring and a source-backed answer key.
- [x] Test the eight mixed fields. All 42 readings passed blinded review and all 34 with available evidence retrieved it initially.
- [x] Finish the other 13 fields without tuning. All 50 readings passed. Neither batch had a material difference or shared failure requiring replication.
- [x] Apply the stopping rule. No change qualified for a trial or a wider regression check.
- [x] Independently recount, record the stopping reason and save the final evaluation checkpoint. All 512 numeric score entries reconciled.

All work is offline with full automatic permission for every field. No permission-based exclusions. A grant cannot supply a missing fact or personal choice. Keep the schema, mapping prompts, references and six holdouts frozen. No live activity, production changes or real candidate data.

## Round 0 · Freeze and compare

Use [history](repeat-03/history.csv) rows where `matches = 0`. Join the form ID to its [candidate](../phase-05d/pairs.csv). Use the archived [5G observations](../phase-05g/protocol.md) and matching [5F profile](../phase-05f/README.md) before later replies. Ignore old grants, decisions and grades.

| Batch | Required field IDs | Alternatives |
|---|---|---:|
| Mixed first | D11-007, D11-008, D14-005, D20-015, D21-012, D33-028, D35-005, D46-017 | 13 |
| Remaining | D03-014, D06-010, D11-009, D20-020, D20-024, D22-001, D22-006, D28-013, D33-025, D36-022, D42-022, D50-030, D54-020 | 15 |

1. **Establish truth independently.** Two reviewers reconcile the original question, choices, instructions and fictional evidence before seeing predictions. Freeze the acceptable answer or precise gap, necessary evidence IDs, alternatives and invalid inferences. Separate source facts missing from the profile from facts available to readers. Record input hashes, profile revisions, prompt and model settings.
2. **Make the test informative.** Keep each original profile. For an incomplete case, add at most one separate fictional variant with only the facts needed to answer. Preserve genuine ambiguity. Require both answerable and incomplete examples in the pilot. Label any field with no answerable example untested for answer accuracy. Never pool variants with originals.
3. **Isolate the codes.** Compare the reference with each distinct alternative from the three runs. This gives 21 reference readings and 28 alternatives on original profiles. Reuse one reference per field and scenario. Randomize balanced packets for fresh agents. No agent sees both sides of a field. Keep the model, question, choices, context, neutral instructions and evidence access identical. Hide keys, grades and mapping explanations that could reveal the lookup.
4. **Observe retrieval.** Give the agent a profile index with fact IDs, labels and scope. Record its initial selection before revealing the selected values. Then allow full profile search. Log additional lookups, evidence actually used, and the final answer, smallest necessary question or justified deferral. For D21-012, current work authorization alone cannot establish future sponsorship needs. Finding that answer only in the full profile counts as a recovered miss. If it is absent, asking is correct.
5. **Grade blind.** A separate judge checks shuffled outputs against the frozen key. Independently review disputes, unsupported claims and shared failures. Repeat every material difference and shared failure once with fresh readers on both sides. Require the same direction or the same shared failure twice. Mark inconsistent results inconclusive. Shared failures can justify a general fix but cannot establish a code effect. If the protocol breaks, repair and restart the baseline, preserving the invalid run.

## Scorecard

Count unique fields first. Show paired results separately for both correct, reference only, alternative only and both wrong. Shared references and variants cannot multiply wins. Report mixed and remaining fields separately. Show core and occupation breakdowns with counts and denominators wherever represented.

| Measure | Count |
|---|---|
| Retrieval | Initial evidence misses, unnecessary lookups, recovered misses and unresolved misses |
| Answer quality | Correct supported answers over answerable cases, wrong values and unsupported proposals including lucky guesses |
| Intervention | Avoidable questions or deferrals, irrelevant requests and correctly identified gaps over incomplete cases |
| Regressions | Previously supported answers lost, new errors and additional user questions by field |

## Autonomous loop

1. Diagnose each reproducible failure as missing knowledge, retrieval, interpretation, answer selection or measurement. A justified request for missing knowledge is a success. Fix measurement errors separately and rescore both sides without claiming a gain.
2. Propose one general answer-instruction or retrieval change. Predict gains and risks. A fresh agent challenges it before implementation. Resolve and log findings. No employer-specific shortcuts or tuning the key. Pause for owner input on substantive schema or scope changes.
3. Compare the change with the last accepted version on the same 21 cases and variants. Independently repeat wins and losses. Only a confirmed original-case improvement qualifies. For a qualifying change, test both versions across all 679 required development fields using the [first repeat](repeat-01/README.md) mappings, identical evidence and independently frozen expectations. Report the other 658 separately, including core and occupation results. No remapping required.
4. Accept only if a material error or unnecessary question is removed without a new failure, lost supported answer or extra intervention. Otherwise retain the prior version. Save prompt versions, review findings, counts and affected IDs on the evaluation branch. Keep values and raw evidence private. Collect worker evidence before archiving.

**Stop at the first applicable condition** — no actionable errors, two consecutive attempts without accepted improvement, or five attempted changes including rejected trials. Round zero is separate. Exact code disagreement alone never triggers another round.

| Round | Change and predicted effect | Confirmed gains / losses | Independent review | Decision and remaining issues |
|---|---|---|---|---|
| 0 | Baseline | 0 gains, 0 losses across 28 original and 24 added comparisons | Keys, decisions, isolation and counts checked | Stop. No actionable error. Rounds 1–5 unused. |
| 1 | — | — | — | — |
| 2 | — | — | — | — |
| 3 | — | — | — | — |
| 4 | — | — | — | — |
| 5 | — | — | — | — |
