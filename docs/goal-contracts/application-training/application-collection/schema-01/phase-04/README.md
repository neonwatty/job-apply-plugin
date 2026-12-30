# Phase 4 · Can an agent interpret the form?

**First development run in progress.** [Frozen v0.1](https://github.com/neonwatty/job-apply-plugin/tree/9e2f2c0c6754ee8bc317dea967cd429e3c277136/docs/goal-contracts/application-training/application-collection/schema-01) · [Study](../README.md) · [Scoring rules](protocol.md)

The task is to identify what each field asks, the evidence or decision it needs and when to ask or stop. Each new reader receives one form per occupation, with an inventory of observed controls, text snapshots, screenshots and the same vocabulary. No candidate values or answer keys are in the reading packets.

## Frozen first pass

The six readers returned all 1,068 mappings once, with no missing, duplicate, extra or invalid responses. [First-pass results by form](first.csv) preserve the strict comparison. The concepts and first action agreed together on **979 of 1,068 controls** and **607 of 679 required controls**. This held for every required control on **26 of 60 forms** and every observed control on 18. Deferrals can be correct mappings. We have yet to test filling with candidate evidence.

Reviewers check all 89 disagreements and all 979 matches under the [same rubric](rubric.md). They can identify equivalent meanings, omitted qualifications or issues with the reference. Their assessments remain separate from the strict scores.

## Living checklist

- [x] Freeze version 0.1, the scoring rules, 60 complete development forms, the reference and the assignments before scoring. All six reserved targets stay outside this work.
- [x] Verify all 1,068 control IDs and source digests. Separate observations from reference decisions.
- [x] Collect and preserve six independent first passes. No coaching on accuracy or replacement of errors.
- [x] Score concept sets and first actions. Count required controls and complete forms separately.
- [ ] Have independent reviewers check meanings, conditions, restrictions and appropriate deferrals. Keep initial scores unchanged.
- [ ] Reconcile counts, publish results and identify the next change to test.

| Reader | Forms | Controls | First pass | Independent review |
|---|---:|---:|---|---|
| A | 10 | 180 | Frozen | Running |
| B | 10 | 188 | Frozen | Running |
| C | 10 | 172 | Frozen | Running |
| D | 10 | 181 | Frozen | Pending |
| E | 10 | 172 | Frozen | Pending |
| F | 10 | 175 | Frozen | Pending |

Phase 5 will introduce candidate evidence and disclosure permissions. Phase 6 will test generalization. No live application or submission is part of this run.
