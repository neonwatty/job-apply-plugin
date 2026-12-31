# Offline TypeScript pilot · 01

[Implementation plan](implementation-plan.md) · [Contracts](README.md) · [Aggregate CSV](pilot-01.csv) · [Prior comparison](../application-collection/schema-01/interfaces-01/README.md)

**13 of 73 required controls had a supported answer. No form was complete.** The TypeScript matcher reproduced the independently reviewed decisions on 144 of 144 controls with reviewed inputs. After agents extracted both sides, it still supported those same 13 required answers plus one optional answer. It agreed on 141 of 144 next actions. An appropriate question, inspection, deferral or skip earns decision credit only.

The six saved development forms are D01, D31, D02, D03, D04 and D05. The original fictional résumé sources are s01, s02 and s25. One profile served both employers in its pair. No live entry, Store writes or holdout access. The pilot measured offline decisions. It supplies no evidence of browser entry, persistence or submission.

## Living checklist

- [x] Verify previous fingerprints of six inventories, 74 screenshots, 68 text files and three résumés.
- [x] Compile shared TypeScript interfaces, schema validation and bounded repair dispatch.
- [x] Freeze independently reviewed forms, profiles and decisions before predictions.
- [x] A · Validate the form skill and run six fresh readers.
- [x] B · Validate the candidate skill, run three fresh readers and review their proposals independently.
- [x] C · Compute all six public decisions, test boundaries and match reviewed development inputs.
- [x] D · Compare all four conditions, retain denominators and audit the differences.
- [x] Reproduce scores twice and check the public aggregate against the local evidence.
- [ ] Review the findings before expanding the study or integrating any code.

## Comparison

```mermaid
flowchart TD
    V[Six captured forms] --> A[Blind form extraction]
    R[Three fictional résumés] --> B[Blind candidate extraction]
    B --> P[Independent proposal review]
    V & R --> K[Freeze independent references first]
    K --> RR[RR · Reviewed inputs]
    A & K --> ER[ER · Extracted form]
    P & K --> RE[RE · Extracted profile]
    A & P --> EE[EE · Both extracted]
    RR & ER & RE & EE --> M[Same TypeScript matcher]
    M --> S[Score every occurrence]
    K -->|Independent decision key| S
    S --> T[Audit disagreements against sources]
```

The first letter describes the form, the second the candidate. R means reviewed reference. E means extracted, with a separate approval of individual candidate proposals. All reviewed facts had full offline use where applicable. No extra onboarding answers or selected file revisions were supplied.

| Run | Exact decisions | Required decisions | Required answers | Optional answers | Unnecessary questions | Unsupported answers | Complete |
|---|---:|---:|---:|---:|---:|---:|---:|
| RR | 144/144 | 73/73 | 13/73 | 1/63 | 0 | 0 | 0/6 |
| ER | 141/144 | 71/73 | 13/73 | 1/63 | 2 | 0 | 0/6 |
| RE | 144/144 | 73/73 | 13/73 | 1/63 | 0 | 0 | 0/6 |
| EE | 141/144 | 71/73 | 13/73 | 1/63 | 2 | 0 | 0/6 |

All 24 pairs ran. The eight required children of unstarted optional rows were correctly skipped in every run. EE agreed on 62/63 optional decisions and 8/8 conditional decisions. Every arm retained the [earlier study’s 13 answers](../application-collection/schema-01/interfaces-01/README.md#c--matching-and-next-actions). No new required answers were gained.

### Required answers by occupation and field family

Counts are identical across the four runs. A dash means untested. The [CSV](pilot-01.csv) separates answer credit, exact decisions, wrong actions, wrong details, unanswered controls and each action count by run, occupation and layer. Rows labeled “all” are subtotals. For optional and conditional controls, “remaining” includes justified skips and does not imply a required action.

| Occupation | Core | Other shared | Specialist | Transferable | Application-specific | All required | EE decisions |
|---|---:|---:|---:|---:|---:|---:|---:|
| Nursing | 3/15 | 0/2 | 0/4 | — | 0/8 | 3/29 | 28/29 |
| Software | 7/15 | 0/1 | — | — | 0/7 | 7/23 | 22/23 |
| Retail | 3/12 | — | 0/4 | 0/2 | 0/3 | 3/21 | 21/21 |
| **All** | **13/42** | **0/3** | **0/8** | **0/2** | **0/18** | **13/73** | **71/73** |

The two required disagreements were both core. EE matched 40/42 core decisions and 31/31 other required decisions. Zero specialist answers means this matcher cannot yet demonstrate automatic handling of occupation-specific questions.

### Why 60 requirements remained unanswered

| Next step from the key | Count | Interpretation |
|---|---:|---|
| Request candidate information | 28 | Eight name components, five résumé selections, four telephone components, six address or location controls and five work authorization or sponsorship controls |
| Defer an unsupported request | 22 | v0.1 leaves judgments, contextual prompts and unsupported transformations for review |
| Leave a personal decision to the applicant | 8 | Includes attestations and consent |
| Inspect unclear form scope | 2 | Location purpose and the governing jurisdiction of a sponsorship prompt |

EE asked 30 times, inspected zero required controls and deferred 30. Two of those questions were premature. The 28 missing-information occurrences can repeat across employers. They are not 28 distinct questions for a person.

## Extraction quality

### A · Applications

Six first attempts passed. Independent reviewers aligned 144/144 occurrences by step, source region, grouping and order. All six forms recovered every active required occurrence. There were zero missing, extra or duplicate controls, wrong required markers, proven grouping errors, invented choices, broken citations or missed owner restrictions. All observed prompt wording matched. The evidence review still found gaps.

| Finding | Effect |
|---|---|
| Three scope errors | The reader borrowed a jurisdiction from nearby text for sponsorship and treated a bare location search as contact location. Both triggered questions before inspection. A retail pay prompt also inherited an unsupported pay component. Its deferral was unchanged. |
| One disputed optional row | An empty education editor was visible before interaction. The key treated the record as absent and skipped it. The reader treated the row as present and inspected the menu. Both interpretations are defensible. The frozen score retains the disagreement. |
| One incomplete sampled label | A telephone prefix was preserved without its country. No option was invented or selected. |
| Instructions or notices omitted on 37 controls | One repetition cue, two row-opening cues affecting 15 children and three form-wide notices affecting 21 controls. The omissions did not remove an owner restriction. |
| 13 widget labels differed | Some readers specialized generic textboxes as email, telephone or URL inputs. For answer credit, the evidence, wording and supported transformation also had to agree. Underlying HTML types remain unverified. |

Long menus were expensive to reproduce. Two readers copied 244 calling-code labels each. In a future instruction test, preserve short lists and literal samples from long menus, marking incomplete coverage explicitly.

### B · Candidate knowledge

Three first attempts passed. The prior study had 65 typed targets. Before any prediction, review removed one combined residence claim and a consistency check removed the same inference for the other two profiles. All three headers support contact city and state. None proves current residence. Both key versions were retained. No expected decision changed.

| Candidate | Typed facts aligned | Role claims aligned | Additional supported items | Approved proposals | Withheld |
|---|---:|---:|---:|---:|---:|
| Nursing | 8/9 | 6/6 | 2 | 16/16 | 0 |
| Software | 22/23 | 6/8 | 1 | 29/31 | 2 |
| Retail | 30/30 | 9/16 | 1 | 40/41 | 1 |
| **All** | **60/62** | **21/30** | **4** | **85/88** | **3** |

These are raw one-to-one matches before approval. Reusable knowledge was limited to proposals selected by three separate reviewers who saw the sources and drafts without the key. No reviewer added or corrected values. The 63 typed proposals and 25 role proposals yielded 81 aligned items and four additional supported items. The other three needed correction. Two software claims used unjustified date precision. One retail result inherited the broader employment interval. All three were withheld. No unsupported candidate value reached matching. No invalid citations or individual credit for a team outcome were found.

Two education descriptions were missing. Nine role targets lacked a distinct aligned claim. Some retail facts appeared together in broader claims, so a low one-to-one count can reflect granularity. The three withheld items and the missing material had no effect on the 13 required answers. Separate extraction scoring keeps those defects visible.

## Verification and limits

- Each blind reader got one case, its skill, frozen vocabulary, schema, scope rules and authorized evidence. No other case, example or prior output was supplied. All nine drafts passed without repairs. The agent sessions inherited host defaults. Exact worker model snapshots and reasoning settings were unavailable.
- Three independent reference reviewers preceded all predictions. Three other reviewers aligned the final outputs to sources and reviewed the differences. Each extracted control, option and fact uses local IDs. Review establishes occurrence, record and episode identity. The scorer checks answer meaning, citations, scope, format and payload. An exact decision also needs the expected reason and requested keys.
- An independent code review identified interrupted repairs, occurrence checks and excess metadata in scores. Focused regression tests now cover all three. The matcher and both frozen extraction prompts stayed unchanged.
- Run the [verification commands](implementation-plan.md#verification-commands) from this worktree. The [replay](../../../../tools/application-training/replay.ts) reads the explicit local manifest and makes no agent calls. Two fresh processes returned identical results for all 576 scored occurrences. Only aggregates are shared. The original materials, revisions, approvals, private alignment and per-control scores stay in the ignored local study directory.
- TypeScript and all 62 focused checks passed, including the six public decisions, withheld facts, bounded repair, expiry, one-use replies, swapped options and blocked pairs at both employers. The repository affected suite remains red at `tests_js/native_hooks.test.mjs:271`. The same native receipt assertion failed on clean `origin/main` at `a9848989`. Other suites reported no failures.

## Decision

**Keep the schema fixed and review before expanding.** The comparison found no unsupported answers, invented choices, missed owner restrictions, unaccounted required losses or failed study contracts. The separate repository failure remains open. One extraction per source cannot establish repeatability or generalization.

The next useful experiment is to distinguish confirmed form scope from plausible surrounding context and retest with fresh readers. Then measure the benefit of explicit name components and a selected résumé revision. Those account for 13 of the 28 missing-information occurrences. Measure gains against this baseline without inferring name parts or treating a document's contents as a file choice.
