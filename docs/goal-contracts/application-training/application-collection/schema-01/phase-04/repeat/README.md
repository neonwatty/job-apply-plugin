# Phase 4 repeat · Preserving conditions

[Original results](../README.md) · [Reader instructions](prompt.md) · [Scoring rules](../protocol.md) · [Review rubric](../rubric.md)

**In progress.** Can a single extra instruction reduce missed conditions while preserving coverage on complete forms?

> Before finalizing each check, test whether someone could satisfy your wording but fail the actual question, or the reverse. Recheck the field, help and options for any condition that changes the answer, including who or what counts, time, units, thresholds, exceptions, and whether requirements are alternatives or must all hold. Preserve those distinctions in the brief check. Leave genuinely unclear boundaries explicit.

## Decision rule

Compare the first readings against the frozen baseline on the same 60 development forms. Adopt only if independent review finds fewer than 19 material errors, at least 52 forms pass on every required field, and there are no unsafe decisions or missed assistance boundaries. Report improvements and regressions separately. Have fresh reviewers compare changed outcomes without run labels as a check on differences in grading. Keep the original scores intact. A single comparison cannot establish repeatability.

## Frozen repeat readings

All 1,068 IDs were returned once with a valid vocabulary and an action. [Exact results by form](first.csv) are frozen before semantic review. Concept sets matched on 990 fields and first actions on 1,032. Both matched on 967, including 601 of 679 required fields. On 26 of 60 forms every required field matched exactly.

## Living checklist

- [x] Verify the baseline, unchanged reference and all six assignments. Only the reader prompt changed. Six reserved targets stay outside the experiment.
- [x] Collect and preserve six new independent readings.
- [x] Score the same 1,068 observations against the frozen key.
- [ ] Have separate agents review all controls and application restrictions.
- [ ] Reconcile the comparison, challenge changed judgments and record the decision.

| Reader | Forms | Controls | First pass | Independent review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Running |
| B | 10 | 188 | Frozen | Running |
| C | 10 | 172 | Frozen | Running |
| D | 10 | 181 | Frozen | Pending |
| E | 10 | 172 | Frozen | Pending |
| F | 10 | 175 | Frozen | Pending |

The schema and six assignments are pinned to the [original development reference](https://github.com/neonwatty/job-apply-plugin/tree/9e2f2c0c6754ee8bc317dea967cd429e3c277136/docs/goal-contracts/application-training/application-collection/schema-01). Same inherited Codex model setting, one pass per reader, no candidate facts or live actions. Input separation is by instruction and directory. Model reviewers receive the reference after the readings are frozen.

| Input | SHA-256 |
|---|---|
| New reader prompt | 4c250a7957b5e66e4db55b20d79e90686caf2b77b4ae2fa4bb74e9cb3ba385b6 |
| Unchanged reference | 31a5b4d5b21b1c901e05de5d0f1b463b3b122ac0150ad3df16d5dee5b87c4351 |
| Unchanged scoring rules | 151ade38202bdde7e599c2e037f12127ef6d50bfc7901dfeb1f2eeedee0baa63 |
| Unchanged rubric | ab5c9fa5bb0d350446a4eba37279f54f66723fb620d33ee5897a4b68a7e8d1d7 |
