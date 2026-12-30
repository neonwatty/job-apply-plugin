# Phase 4 · Can an agent interpret the form?

**Development baseline complete.** [Study](../README.md) · [Frozen v0.1](https://github.com/neonwatty/job-apply-plugin/tree/9e2f2c0c6754ee8bc317dea967cd429e3c277136/docs/goal-contracts/application-training/application-collection/schema-01) · [Scoring rules](protocol.md) · [Independent review rubric](rubric.md)

**Independent AI reviewers accepted every required mapping on 52 of 60 forms.** That includes identifying when to ask, defer or hand the form to the applicant. We tested interpretation of an existing field inventory. Candidate answers, permissions, entry, verification and submission remain untested.

**13 forms are the clearest candidates for a completion test.** Their 71 required fields all called for profile lookup after screening, matched the reference exactly and passed review. These are the same 13 identified in the [coverage estimate](../README.md). The other 39 forms that passed required-field review still need at least one different kind of decision. No completion rate follows from either count.

| What passed | Exact codes and first action | Independent review |
|---|---:|---:|
| All observed fields, scored individually | 979 / 1,068 (91.7%) | 1,049 / 1,068 (98.2%) |
| Required fields, scored individually | 607 / 679 (89.4%) | 666 / 679 (98.1%) |
| Every required field on the same form | 26 / 60 | 52 / 60 |
| Every observed field on the same form | 18 / 60 | 48 / 60 |

The two columns answer different questions. The first compares unordered concept codes and a single next action. The second asks whether the proposed interpretation and check would preserve the employer's meaning and the applicant's decisions. On the 89 disagreements, reviewers accepted 84 alternatives and preferred the reader over a questionable reference three times. They rejected two. On the 979 exact matches they found 17 more errors. **12 of the 13 required errors had matching codes and actions.** Only 25 forms passed both required-field tests.

## What to improve first

**Test whether the agent preserves conditions before expanding the profile.** Of 19 review failures, 18 concerned scope. A monthly budget can exceed actual spending. No experience in a specialty can coexist with years of nursing practice. A question about a customer onboarding project can exclude internal onboarding. In each case an agent could choose the right concept and the wrong evidence.

| Question type | Fields | Exact | Accepted | Practical implication |
|---|---:|---:|---:|---|
| Same variation at multiple employers | 771 | 738 | 767 | Keep as regression checks. |
| Variation at one employer | 297 | 241 | 282 | Prioritize these when checking for lost conditions. |
| Required profile lookups in the reference | 441 | 431 | 441 | The next unknown is whether candidate evidence supports an answer. |
| Required evidence checks in the reference | 46 | 46 | 40 | Check the qualifiers even when the codes match. |

The first two rows partition the sample. The other two group required fields by the reference action. Readers chose profile lookup on 438 required fields, including four where the reference called for context or clarification. Giving each of the 390 variations equal weight yields 83.72% exact and 95.77% reviewed agreement. One employer repeated three of its variations internally, so the 293 single-employer variations cover 297 fields.

**[Repeat completed](repeat/README.md).** Independent reviewers found eight errors in the repeat, down from 19. Required-field coverage rose from 52 to 53 forms. The revised instruction is the next development baseline.

**Original proposal.** Keep this run intact. Change just one instruction in a development rerun. Have the agent check what would change the answer, including scope, alternatives, thresholds and exclusions. Score every form again, including old passes. Require fewer material errors, no new unsafe decisions and no loss of required-form coverage before adopting the change. Keep the six reserved targets closed.

[Breakdown by occupation and review of disputed calls](findings.md) · [Results by employer](byform.csv) · [Frozen first pass](first.csv) · [All exceptions](outliers.csv)

## Living checklist

- [x] Freeze version 0.1, the scoring rules, 60 complete development forms, the reference and the assignments before scoring. All six reserved targets stay outside this work.
- [x] Verify all 1,068 control IDs and source digests. Separate observations from reference decisions.
- [x] Collect and preserve six independent first passes. No coaching on accuracy or replacement of errors.
- [x] Score concept sets and first actions. Count required controls and complete forms separately.
- [x] Have independent reviewers check meanings, conditions, restrictions and appropriate deferrals. Keep initial scores unchanged.
- [x] Reconcile counts and identify the next change to test. An independent recount reproduced the scores. Two additional reviewers examined all 106 exceptions and questioned four deductions.

| Reader | Forms | Controls | First pass | Independent review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Reviewed |
| B | 10 | 188 | Frozen | Reviewed |
| C | 10 | 172 | Frozen | Reviewed |
| D | 10 | 181 | Frozen | Reviewed |
| E | 10 | 172 | Frozen | Reviewed |
| F | 10 | 175 | Frozen | Reviewed |

Phase 5 will introduce candidate evidence and disclosure permissions. Phase 6 will test generalization. No live application or submission is part of this run.
