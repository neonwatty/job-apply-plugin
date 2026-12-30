# What should the agent know before it opens a job application?

**Analysis complete · Collection paused · 29 December 2026**

[Findings and setup proposal](analysis-01.md) · [Evidence and examples](examples-01.md) · [Per-form gaps](forms-01.csv)

The input is frozen at [the 60-path checkpoint](https://github.com/neonwatty/job-apply-plugin/commit/ed0fd535557c576ed1c869f1ecabef3c33583a52). All 1,144 classifications have been checked. We reconciled 18 differences and refined 16 other interpretations. Three controls remain unclear and one separate field has conflicting requirement markers. A separate review reproduced all five tables. The proposed setup questions still need a test on unseen forms.

Find the smallest set of reusable candidate information that would let an agent answer the most required questions across employers. Identify where it needs evidence, a new answer or a decision from the applicant. Use the results to design the [candidate profile, form and attempt records](../job-apply-system.md).

## Questions and decisions

| What do we want to uncover? | What would we measure? | What decision would it inform? |
|---|---|---|
| How much information is shared? | Rank concepts by the number of employers that require them. Plot how coverage changes as we add concepts, including how many forms still have a required gap. | Which facts belong in the shared profile and where adding fields has little benefit. |
| Which questions mean the same thing? | Group equivalent expressions, formats and choices. Collect lookalikes where the answer changes with country, time, units, scope or wording. | What the agent may reuse, must transform or needs to clarify. |
| Which needs vary by role or stage? | Compare the two employers in each of 30 pairs, six forms per occupation and 20 per stage. Show the actual counts and employers. | Which extensions to explore for a role and which observations need another example. |
| What could block a single application? | Separate unusual wording, unfamiliar controls, new knowledge, one-time decisions and workflow restrictions. Inspect consequential exceptions even if seen once. | What warrants a targeted question, a manual handoff or a recovery check. |
| What should setup ask? | For each recurring need, identify the evidence that would resolve it and where the [candidate materials](../synthetic-v1/README.md) leave gaps. | What to extract and confirm, ask once with scoped reuse, ask for a particular job or leave to the applicant. |

## How to run it

- [x] Check the [pilot](pilot-01.md), [first examples](breadth-01.md) and [second examples](pairs-01.md) against their saved inventories. Five, 28 and 27 complete paths yield **60 forms and 1,068 observations**. The earlier comparison covered only the 27 new pairs. Include the three pilot pairs here.
- [x] Give each observation its capture ID and ordinal. Keep original labels, nearby text, choices, requirements, evidence and control order intact. Keep Munson’s 25 and Adobe’s 51 partial observations separate, including Munson after its replacement in the [tracker](coverage.csv).
- [x] Have an agent interpret each question in context. Link it to zero, one or several facts or decisions. Record evidence needed, scope, freshness, permission and appropriate action. Independent review must resolve or flag disagreements on required and sensitive questions, choices and stopping points. Leave unsupported interpretations open.
- [x] Count a concept once per employer for frequency. Keep all occurrences for verification. Liatrio’s three LinkedIn URL entries require three checks and a separate confirmation. Compare that with one question combining present and future sponsorship, where a single response may require two facts.
- [x] Keep required (679), optional (380), required within an optional entry (8) and unclear (1) separate. Distinguish visible absence from unknown branches. Credit a required question to the proposed core only when it covers all the facts needed. Report one-time decisions and manual steps alongside reusable coverage.
- [x] Compare what the second examples add. Record new concepts separately from new expressions or controls. Employer and platform changed together. Treat role patterns as leads and report the supervised ML internship separately where it matters.

## Results checklist

- [x] A ranked proposal for the shared profile and role extensions, with a coverage curve and remaining gaps per form.
- [x] An evidence-linked catalog of equivalent expressions, misleading near-matches and exceptions. Include examples that need independent checks after entry.
- [x] A short list of setup questions and a proposed evaluation. Check whether the three [résumé pilot discrepancies](../synthetic-v1/profile-v1/README.md) would change any answer.

**This pass accounts for every observation.** The examples document unresolved controls, choice gaps and assistance limits. Greenhouse, Ashby and Lever account for 58 of 60 complete paths. This analysis estimates information demand within the sample.

**Later validation** uses the six untouched targets after freezing the proposal. Compare the same candidate evidence and permissions with and without setup questions. Count total user interruptions including setup, unsupported answers, missed requirements and appropriate deferrals. Live checks are still needed to establish successful entry, verification and recovery.
