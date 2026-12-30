# Phase 4.7 · What was asked and what evidence helps?

[Rules](protocol.md) · [Prior comparison](../phase-04-6/README.md)

**Keep the Phase 4.5 prompt as the baseline.** Retain the 4.6 guidance on conditional evidence, experience in a specialty and named credentials. Leave the nine core families and 71 candidate fields unchanged. The flat code lists alone cannot establish which facts the agent intended to enter and which it intended to consult.

[Core and occupation results](occupations.md) · [Paired scores](scores.csv) · [Group totals](totals.csv) · [Reference](reference.csv) · [Prompt decision](decision.md)

## What changed when the two were scored separately?

Consider a form that asks whether someone lives near an office or is willing to move. The form requests a work-arrangement decision. A confirmed willingness to move may be sufficient. Otherwise, the agent needs the applicable office and evidence of proximity. A place lookup never by itself authorizes sharing a home address.

The same 194 questions from 54 employers were scored twice, once for each archived run. They include every place, work arrangement, skill or multi-part question selected from the original key. The 874 other controls keep their historical scores. No new model run, profile search or live filling is implied.

| On the 194 questions | Phase 4.5 | Phase 4.6 |
|---|---:|---:|
| Original strict passes before separating evidence | 169 | 160 |
| Missing one or more requested components | 11 | 10 |
| Extra codes outside the revised reference | 12 | 15 |
| Compatible with the request and allowed evidence | 179 | 178 |
| Compatible and passed action, topic and original review | 175 | 173 |
| Same reviewed check on the 176 required questions | 159 | 157 |

The missing and extra rows count questions and can overlap. A compatible list contains each requested component and only permitted supporting codes. A compatible list can still omit a useful cue. The separate evidence check below tests that. Six reviewed matches were gained and eight lost. Two of the losses concerned a conservative clarification of an unspecified city. A two-question difference on this selected development set does not establish a better prompt.

| Reviewed results by group | Phase 4.5 | Phase 4.6 |
|---|---:|---:|
| Core only, 84 of the original 455 selected | 80 / 84 | 78 / 84 |
| Mixed core, all selected | 14 / 15 | 14 / 15 |
| Specialist, all selected | 31 / 33 | 32 / 33 |
| Place or work arrangement, overlapping groups | 81 / 88 | 77 / 88 |

## Did the agent identify the evidence?

| Supporting fact | Code present 4.5 | Code present 4.6 | Written check 4.5 | Written check 4.6 |
|---|---:|---:|---:|---:|
| Direct check of current base or proximity | 3 / 7 | 7 / 7 | 7 / 7 | 7 / 7 |
| Present place on one possible branch | 0 / 5 | 5 / 5 | 5 / 5 | 5 / 5 |
| Other named supporting facts | 0 / 8 | 6 / 8 | 7 / 8 | 8 / 8 |

**The location gain is in the codes.** Both runs already described all 12 relevant checks in words. In each run the two blind readers agreed that all ten applicable alternatives or exceptions were preserved. The other 27 work-arrangement questions needed no current-place check. All three losses among the 39 work-arrangement questions came from that latter group. A summer location, an intended work base and enthusiasm for onsite work still need careful interpretation.

A location code on a conditional branch gets no bonus. A direct question about current state or country is itself a field request and does not count as extra evidence. The [blind text grades](guidance.csv) cover every work arrangement question. A separate [follow-up review](other-guidance.csv) covers the eight other questions, including the nursing question where the earlier check could mistake zero time in the requested specialty for no professional practice. Both follow-up readers identified that same gap. These reviews only assess the supplied guidance. They do not show whether an agent retrieved the right records or chose the right option.

An independent recount reproduced the two score sets. We kept the [original grades](../phase-04-6/README.md), including all restrictions, deferrals and disagreements. The [35 controls with a change in any scored column](changes.csv) and [both readings of all 20 evidence checks](evidence.csv) let future readers trace the comparison. The six reserved forms remain unopened.

## Living checklist

- [x] Pin the two existing runs and the same 1,068 observations.
- [x] Select 194 questions by original meaning, independent of the change in scores.
- [x] Reconcile two independent annotations and freeze a separate request and evidence reference.
- [x] Check the original written guidance for all 39 work arrangement questions.
- [x] Compare the two readings with unchanged denominators and surface limitations.
- [x] Verify the comparison independently, record the decision and preserve the original results.

## Frozen reference

The [194 annotations](reference.csv) and [39 adjudication notes](adjudication.csv) leave the original key intact. The reference file has SHA-256 `6c70f925b5e6d60773d6a33ae3ecfb42bed86036061c5ebf1bb4e536bc4fedda`.

The annotators independently agreed on all 39 site questions about whether present location matters. They identified seven direct checks and five conditional ones. They disagreed on two separate questions about country and state residency. Both directly request a residency fact, so we retained those as direct requests. Across all 194 questions the annotators agreed on 182 request sets, 192 place labels and 191 other lookup sets before reconciliation.

- In six cases the original list combined a site decision with a separate place code. The new request is the site decision. The location check has moved to the evidence column. Six further site questions gain a location check without changing the request.
- Eight questions allow other supporting lookups, such as an education record when measuring experience after a degree. These are hints. A code cannot prove a credential is current, a clinical program is accredited or a job start date is confirmed.
- Keep the original reference outside the evidence split. For example, the two readers proposed future work authorization on D21-012 and a new exercise on D39-015. These are separate questions about the original labels. We left them unresolved and made no changes to the historical scores.

In the reference table, a plus joins codes, a vertical bar separates permitted alternatives, and a dash means no additional code. A local status can be supported by a direct check of proximity. The written guidance and the presence of a code are evaluated separately. The fixed group column preserves Phase 4.5 and 4.6 denominators.
