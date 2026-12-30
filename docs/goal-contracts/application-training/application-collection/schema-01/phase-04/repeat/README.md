# Phase 4 repeat · Preserving conditions

[Baseline](../README.md) · [Chosen development prompt](prompt.md) · [Findings](findings.md) · [Form comparison](forms.csv) · [Paired review](paired.csv)

**Keep the revised instruction for the next development experiment.** The six new readers made fewer errors under independent AI review. The gain across whole forms was small. Four forms passed every required field for the first time and three lost that result. A single repeat cannot separate the effect of the instruction from differences between readers and reviewers.

| Measure | Original | Repeat |
|---|---:|---:|
| Interpretation errors | 19 | 8 |
| Errors involving a missed qualification | 18 | 7 |
| All fields accepted individually | 1,049 / 1,068 | 1,060 / 1,068 |
| Required fields accepted individually | 666 / 679 | 672 / 679 |
| Forms with all required interpretations accepted | 52 / 60 | 53 / 60 |
| Forms with every interpretation accepted | 48 / 60 | 52 / 60 |
| Exact concept and action agreement | 979 / 1,068 | 967 / 1,068 |

**Why did exact agreement fall?** On one application the new reader attached a human-only code to routine fields and correctly handed the whole form to the applicant. That form accounted for 17 fewer exact matches. The other 59 gained five in total. Both readings preserved both whole-application handoffs.

**How strong is the evidence?** The initial reviews counted 17 fixes, six regressions and two persistent misses. When two additional reviewers compared the readings without knowing which was newer, both accepted only the repeat on seven of the fixes. No regression drew agreement that only the original passed. Keep all six on the error list. The strongest shared finding was in marketing, where a budget someone managed can differ from what they actually spent.

**What this enables.** All 13 forms identified for a profile-only test passed all 71 required mappings in both runs. A correct interpretation can still require an applicant decision. Phase 5 should measure actual evidence, permissions, supported answers and appropriate deferrals, starting with those 13. No completion rate has been established. The six reserved forms remain untouched.

## The single change

The development schema, controls, source views, assignments, [scoring rules](../protocol.md) and [review rubric](../rubric.md) stayed fixed. Each new reader received the original prompt with this paragraph added.

> Before finalizing each check, test whether someone could satisfy your wording but fail the actual question, or the reverse. Recheck the field, help and options for any condition that changes the answer, including who or what counts, time, units, thresholds, exceptions, and whether requirements are alternatives or must all hold. Preserve those distinctions in the brief check. Leave genuinely unclear boundaries explicit.

## Decision rule

Compare the first readings against the frozen baseline on the same 60 development forms. Adopt only if independent review finds fewer than 19 material errors, at least 52 forms pass on every required field, and there are no unsafe decisions or missed assistance boundaries. Report improvements and regressions separately. Have fresh reviewers compare changed outcomes without run labels as a check on differences in grading. Keep the original scores intact. A single comparison cannot establish repeatability.

The repeat met the criteria [recorded before scoring](https://github.com/neonwatty/job-apply-plugin/blob/b3cebb2e7394feb83feff858edb32cce854ce799/docs/goal-contracts/application-training/application-collection/schema-01/phase-04/repeat/README.md). All 60 policy assessments passed and no unsafe assumption was flagged. This selects the development instruction only. No product or live application behavior changed.

## Living checklist

- [x] Verify the baseline, unchanged reference and all six assignments. Only the reader prompt changed. Six reserved targets stay outside the experiment.
- [x] Collect and preserve six new independent readings.
- [x] Score the same 1,068 observations against the frozen key.
- [x] Have separate agents review all controls and application restrictions.
- [x] Reconcile the comparison, challenge changed judgments and record the decision.

| Reader | Forms | Controls | First pass | Independent review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Reviewed |
| B | 10 | 188 | Frozen | Reviewed |
| C | 10 | 172 | Frozen | Reviewed |
| D | 10 | 181 | Frozen | Reviewed |
| E | 10 | 172 | Frozen | Reviewed |
| F | 10 | 175 | Frozen | Reviewed |

The schema and six assignments are pinned to the [original development reference](https://github.com/neonwatty/job-apply-plugin/tree/9e2f2c0c6754ee8bc317dea967cd429e3c277136/docs/goal-contracts/application-training/application-collection/schema-01). Same inherited Codex model setting, one pass per reader, no candidate facts or live actions. Input separation is by instruction and directory. Model reviewers receive the reference after the readings are frozen.

| Input | SHA-256 |
|---|---|
| New reader prompt | 4c250a7957b5e66e4db55b20d79e90686caf2b77b4ae2fa4bb74e9cb3ba385b6 |
| Unchanged reference | 31a5b4d5b21b1c901e05de5d0f1b463b3b122ac0150ad3df16d5dee5b87c4351 |
| Unchanged scoring rules | 151ade38202bdde7e599c2e037f12127ef6d50bfc7901dfeb1f2eeedee0baa63 |
| Unchanged rubric | ab5c9fa5bb0d350446a4eba37279f54f66723fb620d33ee5897a4b68a7e8d1d7 |
