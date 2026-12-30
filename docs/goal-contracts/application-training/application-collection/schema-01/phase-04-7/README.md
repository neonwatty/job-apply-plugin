# Phase 4.7 · What was asked and what evidence helps?

[Rules](protocol.md) · [Prior comparison](../phase-04-6/README.md)

## Living checklist

- [x] Fix the two existing runs and the same 1,068 observations.
- [x] Select 194 questions by original meaning, independent of the change in scores.
- [x] Reconcile two independent annotations and freeze a separate request and evidence reference.
- [ ] Check the original written guidance for all 39 work arrangement questions.
- [ ] Compare the two readings with unchanged denominators and surface limitations.
- [ ] Verify the comparison independently, record the decision and preserve the original results.

## Frozen reference

The [194 annotations](reference.csv) and [39 adjudication notes](adjudication.csv) leave the original key intact. The reference file has SHA-256 `6c70f925b5e6d60773d6a33ae3ecfb42bed86036061c5ebf1bb4e536bc4fedda`.

The annotators independently agreed on all 39 site questions about whether present location matters. They identified seven direct checks and five conditional ones. They disagreed on two separate questions about country and state residency. Both directly request a residency fact, so we retained those as direct requests. Across all 194 questions the annotators agreed on 182 request sets, 192 place labels and 191 other lookup sets before reconciliation.

- In six cases the original list combined a site decision with a separate place code. The new request is the site decision. The location check has moved to the evidence column. Six further site questions gain a location check without changing the request.
- Eight questions allow other supporting lookups, such as an education record when measuring experience after a degree. These are hints. A code cannot prove a credential is current, a clinical program is accredited or a job start date is confirmed.
- Keep the original reference outside the evidence split. For example, the two readers proposed future work authorization on D21-012 and a new exercise on D39-015. These are separate questions about the original labels. We left them unresolved and made no changes to the historical scores.

In the reference table, a plus joins codes, a vertical bar separates permitted alternatives, and a dash means no additional code. A local status can be supported by a direct check of proximity. The written guidance and the presence of a code are evaluated separately. The fixed group column preserves Phase 4.5 and 4.6 denominators.
