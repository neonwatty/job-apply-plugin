# Interface evaluation 01

[System map](../../../job-apply-system.md) · [Basis for this pilot](../shared-vocabulary-audit.md#proposed-next-checks) · [Study index](../README.md)

**All four combinations produced the same 13 supported answers out of 73 required fields, with zero unsupported answer proposals. No form had every required answer.** The decision to ask, inspect or defer varied on 11 controls. Readers who saw the unaided-writing instruction deferred both prompts. Readers with the earlier inventory asked for more information. This was an offline comparison on six development forms and three fictional résumés. The six holdouts stayed sealed.

[Form reading](#a--reading-the-form) · [Profile reading](#b--reading-the-candidate) · [Matching](#c--matching-and-next-actions) · [Feedback](#d--learning-from-a-reply) · [Recovery](#e--recovery-evidence) · [Method](#method)

## Living checklist

- [x] Pin the v0.1 dictionary, three source résumés, six ordered view sets and reviewed inventories at baseline `476fbde8`. Separate private inputs from public counts.
- [x] A · Compare independent readings of the browser views with the reviewed inventories.
- [x] B · Freeze an independent reference, extract from the same résumés, compare typed facts, evidence, scope and omissions.
- [x] C · Freeze answer expectations. Run the matcher with each input combination and separately examine nine country and ten mixed requests.
- [x] D · Compare use-once and approved reuse across employers, scope changes, stale edits and document selection.
- [x] E · Trace what the recorded recovery evidence proves about entry failures, hidden steps, uploads, release and resume.
- [x] Reconcile disagreements and independently recount results. Report required answers, core and occupation breakdowns, complete forms, and remaining uncertainties.
- [x] Verify diagrams, links, public outputs and branch checkpoint.

**Follow-up design.** Keep the schema fixed. First, supply or withhold only the cited help on D02-008, D02-009 and D31-005 with repeated blind readers. Judge the next action against the original views. Include employer AI-processing notices to detect unnecessary deferral. Separately rerun with the two confirmed name splits from D. Check for eight additional supported controls across four applications when scoped reuse is allowed, and no carryover when it is declined. [Interface evaluation 02](../interfaces-02/README.md) records the follow-up results.

## Comparison design

```mermaid
flowchart TD
    Views[Ordered browser views] --> A[144 controls found]
    CV[Three fictional résumés] --> B[63 of 65 typed facts]
    A --> C[Four input pairs]
    B --> C
    Ref[Reviewed inputs] --> C
    C --> Count[Same 13 answers out of 73]
    D[12 feedback cases] --> Report[Independent review]
    Count -->|11 actions varied| Report
    E[8 observed steps] --> Report
```

| Candidate | Development forms | Controls | Required |
|---|---|---:|---:|
| s01 · Early nursing | D01, D31 | 57 | 29 |
| s02 · Mid-career software | D02, D03 | 31 | 23 |
| s25 · Senior retail | D04, D05 | 56 | 21 |
| **Total** | **6** | **144** | **73** |

Keep the profile identical across both employers per candidate in each condition. Compare reviewed inputs, extracted form only, extracted profile only, then both extracted. A missed requirement stays in the denominator. A usable answer needs matching evidence, all material qualifiers and a value the observed control accepts in principle. A correct decision to ask earns no answer credit. Report ungrounded proposals even when the requested concept is right.

The résumé text supplies evidence only. No managed attachment, extra setup answers or inferred name parts. Treat supported proposals as usable for this offline comparison, with all uses automatically permitted. Keep live verification, owner approval and delivery outside these scores.

## A · Reading the form

Two fresh readers each saw three ordered sets of saved views, without inventories, candidates, matching hints or the answer key. The 74 screenshots and 68 text snapshots yielded [144 of 144 controls](controls.csv) on the [six observed paths](views.csv). Every label matched after ignoring case, punctuation and spacing, in order and on its expected step. Repeatable work and education groups matched. Every cited text snapshot contained its label. No controls were added or lost.

- **Requirements** matched on all 73 always-required controls. Together the readers captured eight additional requirements inside optional records, four each on D31 and D04. One wrote those fields as optional at the top level, the other as conditional. Both marked them required within a record. D01-014 had conditional wording without a required marker. D03-016 also had an optional referral follow-up. Keep the trigger and the marker separate. The legacy `entryRequired` flag describes whether the row is required. The readers used it for the control inside the row. The two meanings conflict even where human review agrees. End dates were marked required with the current-job box unchecked. The other state remains unobserved.
- **Choices** matched literally for 133 of 152 reference entries. The remaining 19 appeared in help text or across help and choices. These were 17 upload actions and two calling-country defaults. D01-005, D01-011 and D05-005 retained 27 examples from 538 visible menu entries. The reference had just nine. Each of the two phone menus listed 25 countries or territories sharing +1. A missing sample cannot rule out an available option.
- **Structure** matched exactly for 138 section names and 109 widget types. D05 lost the phone parent on two controls, although the country help retained the meaning. D03 shortened one voluntary heading across three controls and retitled one section. The input types included text subtypes, search widgets and file controls with a manual alternative. Keep the original parent and interaction modes.
- **Instructions** need a separate check. One shared restriction on D02 survived in the help text for both affected writing questions. The reviewed inventory has no dedicated help field. The readers missed two employer AI-processing notices on D03 and D04. This pilot cannot measure complete instruction recall.

## B · Reading the candidate

One independent agent prepared the reference before the blind reader started. A third checked both against the [three résumés](../../../synthetic-v1/profile-v1/sources). All three reference profiles and all three fresh profiles passed the [v0.1 schema](../candidate.schema.json). The [record comparison](profiles.csv) distinguishes 65 typed targets, 30 role checkpoints and two additional typed records. Source review found relevant pointers for all 95 proposed records. To count unique outputs, split `output_ids` on spaces, exclude dashes and deduplicate. The reader produced 65 typed records and 30 role records. Splitting and merging claims yielded 29 covered role checkpoints.

| Candidate | Typed fields in place | Supporting role details present | At source precision |
|---|---:|---:|---:|
| s01 · Nursing | 9/10 | 6/6 | 6/6 |
| s02 · Software | 23/24 | 8/8 | 7/8 |
| s25 · Retail | 31/31 | 15/16 | 15/16 |
| **Total** | **63/65** | **29/30** | **28/30** |

Two education descriptions survived in linked evidence only. The two additional education levels described programs, with no claim of highest attainment. No unsupported name components, dialing codes or work permissions were filled. The reader dropped a retail industry heading and assigned a year to a month that lacked one. That year needs correction or confirmation. Fifteen role checkpoints carry job dates as context. Do not use tenure as a measure of task duration. The static inputs cannot test whether an update would preserve a correction.

## C · Matching and next actions

[Field decisions](matching.csv) · [Scores by condition](scores.csv) · [Country and mixed questions](scope.csv)

| Form input | Profile input | Supported answers | Inspect | Ask | Defer | Same action as frozen key |
|---|---|---:|---:|---:|---:|---:|
| Reviewed | Reviewed | 13 | 1 | 48 | 11 | 68/73 |
| Extracted | Reviewed | 13 | 1 | 49 | 10 | 65/73 |
| Reviewed | Extracted | 13 | 1 | 50 | 9 | 66/73 |
| Extracted | Extracted | 13 | 1 | 48 | 11 | 66/73 |

No gains or losses in supported answers on any form. This only tests the facts these questions could use. None of the 13 answers depended on a credential, project or detailed work history. Repeated contacts account for most successes. Six distinct facts across three people supplied eight email entries, two whole names, two phone numbers and one professional link.

| Occupation | Core | Shared beyond core | Specialist | Transferable | Application-specific | All required | Complete forms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Nursing | 3/15 | 0/2 | 0/4 | — | 0/8 | 3/29 | 0/2 |
| Software | 7/15 | 0/1 | — | — | 0/7 | 7/23 | 0/2 |
| Retail | 3/12 | — | 0/4 | 0/2 | 0/3 | 3/21 | 0/2 |
| **All** | **13/42** | **0/3** | **0/8** | **0/2** | **0/18** | **13/73** | **0/6** |

The same breakdown applies to all four conditions. A dash means no required examples. The **29 unanswered core controls** were eight name components, seven authorization or sponsorship questions, five locations, five résumé requests and four phone or country-code controls. These counts include repeats. Confirming those details at setup could help, subject to each question’s scope. The earlier [reuse study](../offline-mapping/reuse-01/README.md) included setup information and file selections. The present résumé-only comparison has a different starting point.

### Why the action matters

The frozen reference is useful for measuring agreement. It cannot establish that every action was correct. We preserved it and reviewed the source separately.

| Divergence across readers | Count | What the evidence supports |
|---|---:|---|
| D02-008 and D02-009 | 2 | The site required unaided writing. Both readers of the fresh form deferred. Both readers of the reviewed inventory asked, as did the key. The inventory omitted the restriction. |
| D31-005 | 1 | The initial City label left scope open. Later validation in view 04 explicitly required residence. Both fresh-form readings asked. Both reviewed-form readings proposed inspecting the contact city. |
| D02-005 and D02-007 | 2 | Generic location versus current base was unclear. Office cities shown in the header were absent from both inputs. Attendance evidence was missing. |
| D01-007, D02-004, D03-001, D04-027, D05-007 | 5 | Some readers asked for a file and others deferred to the owner. None claimed an attachment. |
| D31-032 | 1 | Readers differed on asking for a professional development plan versus leaving the choice to the applicant. |

These are 11 distinct controls. Five varied with the version of the form. The five file decisions instead tracked reader identity. Reader identity and input changed together within each form. The comparison cannot isolate cause. Agreement can also hide a problem. On D01-013 all four readers asked about conviction history while the key deferred it. Keep such personal decisions with the applicant.

### Supplementary questions

Two independent agents received the same relevant enriched facts from the [earlier study](../offline-mapping/reuse-01/README.md) and the same original questions, choices and available context. Only one also saw archived interpretation hints. Those hints mentioned the US in all nine unresolved cases. Neither reader treated this as proof of country. Both deferred **all nine unresolved country questions**. Both supplied the same **seven supported choices out of ten** questions combining profile and context. Two needed applicant information and one needed jurisdiction evidence. D17-013 belongs to both groups, giving 18 unique questions. Keep these results outside the 73. One reading per condition cannot establish that hints never affect answers.

## D · Learning from a reply

A fresh agent replayed six alternatives independently for each of two candidates with separate first and last name controls at both employers. Each fictional reply explicitly supplied the two parts. We changed which employers could reuse them and whether the saved profile had changed. The [12 offline decisions](feedback.csv) cover D01 → D31 and D04 → D05. Each column below counts two components per candidate. No profile or document was changed.

| Scope | First employer, usable now | Second employer, next day |
|---|---:|---:|
| Before the reply | 0/4 | 0/4 |
| This application only | 4/4 | 0/4 |
| Approved for any employer for 30 days | 4/4 | 4/4 |
| Saved for first employer only | 4/4 | 0/4 |
| Profile changed before save | 0/4 pending reconciliation | 0/4 |
| Reuse approved, résumé edit only proposed | 4/4 | 4/4 |

The two stale replies still supply four candidate answers, but all four were held. Both suggested edits remained proposals. This tests judgment about scope and conflicts. Store behavior, real user approval rates and generalization beyond ordinary names are unmeasured.

## E · Recovery evidence

The [eight observed steps](recovery.csv) expose a systematic risk. Stopping at step one would miss 24 controls, **14 of the 73 required**. D31 added 13 required fields and D04 added one. All six paths showed a final control. Unseen branches remain unknown.

The seven file-capable controls included three required files, two required résumé-or-text choices and two optional requests. Separate autofill shortcuts on D02, D04 and D31 were excluded. On D04 and D31 the shortcut and the actual file control had the same label. Use the parent and occurrence ID to tell them apart. [D04 progressed after a test PDF](../../pilot-01.md), but none of the saved views showed a confirmed attachment. No upload acceptance rate can be computed. The evidence also cannot prove a cleared field was restored, a failed write was retried safely, or a claim was released and a draft later resumed. These remain separate live checks.

## Method

Public rows let a reviewer recount coverage, grouping, action differences and checkpoint grades. Assertions about exact values, options, source wording, timing and attachments require the private inputs. The public results contain identifiers and scores. The source materials stayed private except for the already published synthetic résumés.

- [Input fingerprints](manifest.csv) identify the frozen sources, reviews and fresh extractions. Each form source digest covers the sorted lines `filename SHA256` joined by a newline without a final newline. Profile source digests cover the original JSON bytes. Private form views, applicant-like text and agent transcripts stay outside the public tables.
- The manager froze the reviewed inventories and dictionary before reading. Two agents extracted forms. A separate reference author, extractor and reviewer handled profiles. A fresh agent prepared a 73-row answer key using reviewed inputs before the matching runs. The reference inventories and fresh readings differ in how much context they expose. The current comparison checked alignment before scoring. Future runs must count missing, extra and unsupported items even if alignment fails.
- Four fresh agents used the [same matcher instruction](reader.md). Each saw all six forms, with one profile version per pair. For nursing, software and retail respectively, the inputs were `R/A/B`, `A/B/AB`, `B/AB/R`, `AB/R/A`. R uses reviewed inputs. A substitutes the form, B the profile and AB both. Each combination occurs once per employer. Readers saw only their own packets. The manager checked the cited values, exact options and field IDs. Independent reviews checked the decisions and source evidence.
- The four primary C readers each received only the required controls from their assigned form representation, the associated candidate records and the dictionary. End-to-end live lookup, additional conditions and upload feasibility were outside this test. D and E were independent analyses. Neither affected C.
- These were agent judgments under session defaults. The samples were selected deliberately and the exact model build was not independently recorded. The results describe observed paths and one reading per input pair. They cannot predict the success rate on new forms. The product, schemas and earlier measurements are unchanged.
