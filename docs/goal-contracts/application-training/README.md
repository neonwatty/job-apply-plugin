# Job Apply evaluation

[Experiment 06 plan and checklist](implementation-contracts/pilot-06-plan.md) · Test whether focused questions and approved profile updates reduce candidate work. [Isolation proof](implementation-contracts/pilot-06-isolation.md) · [Frozen Phase 2 reference](implementation-contracts/pilot-06-reference.md). Seven more required answers are possible. The ten blind role questions test insufficient evidence only. [Phase 3 simulator and separate role diagnostic](implementation-contracts/pilot-06-simulator.md) passed with scoped lookup. [Phase 4 clarification](implementation-contracts/pilot-06-clarification.md) obtained enough evidence for seven of ten recoverable fields on the first pass and one more in separate recovery. [Phase 4.1](implementation-contracts/pilot-06-clarification-v2.md) recovered one of ten. [Phase 4.2](implementation-contracts/pilot-06-clarification-v3.md) recovered two invalid plans with one repair each. Four failures repeated the same question-mark rule.

[Phase 4.3 validator review](implementation-contracts/pilot-06-validation.md) · The same 12 Luna drafts yielded five reviewable plans under the old rules and nine when punctuation became a warning. Two independent reviewers would withhold ten of the twelve flagged questions.

[Phase 4.4 evidence recovery](implementation-contracts/pilot-06-evidence.md) · Two new passes recovered 2/10 and 8/10. Treating punctuation as a warning added two fields in each. One nursing plan failed twice on grouped decisions. [Field decisions](implementation-contracts/pilot-06-questions-v5.csv) · Rematching remains on hold.

[Phase 4.5 grouped decisions](implementation-contracts/pilot-06-split.md) · The new passes recovered 6/10 and 7/10. The repair restored all 36 deliberately grouped pairs. No naturally occurring split was needed. Five eligible required fields went unasked across four passes. [Field decisions](implementation-contracts/pilot-06-questions-v6.csv)

[Agent-only matching](implementation-contracts/pilot-05.md) · [All 144 fields](implementation-contracts/pilot-05.csv). Three independent passes each recovered 34 of 35 supported required answers and all seven optional answers. No form was complete. Ten role questions had no matching clarification field.

[Released workflow versus new architecture](implementation-contracts/pilot-04.md) · [All 144 fields](implementation-contracts/pilot-04.csv). With the same fictional setup sources, the released workflow supplied 31 of 73 required answers, the unchanged schema supplied 21, and applying verified name approvals raised it to 29. Two calling-country choices explain the remaining difference.

[Résumé proposals and occupational evidence](implementation-contracts/pilot-03.md) · Two added phone numbers account for all strict gains. Seven of ten role answers had support from earlier candidate replies. Independent review found an overstatement even when both readers agreed.

[Extractor refinements and proactive onboarding](implementation-contracts/pilot-02.md) · The new prompts removed two premature questions. Onboarding raised supported answers from 13 to 18 of 73 required fields. A separate name reuse test reached 26.

[Offline TypeScript pilot](implementation-contracts/pilot-01.md) · Six forms, three fictional résumés and four combinations of reviewed and extracted inputs.

[Implementation plans and living checklist](implementation-contracts/implementation-plan.md) · Parallel work on the two extractors and deterministic matcher, followed by an offline comparison of four input combinations.

[Implementation contracts](implementation-contracts/README.md) · The two extractor handoffs and the deterministic matcher share a six-control example. Includes JSON Schemas, a [living checklist](implementation-contracts/README.md#living-checklist) and offline checks.

[Workflow state machine](job-apply-state-machine.md) · How the agent and TypeScript tools handle extraction, matching, corrections, verification, queue recovery and delivery.

[Interface evaluation 05](application-collection/schema-01/interfaces-05/README.md) · One instruction change halved premature answers, but readers selected the intended résumé in only 2 of 12 readings, down from 10. The revision remains experimental.

[Interface evaluation 04](application-collection/schema-01/interfaces-04/README.md) · Four fresh readers supported 44 of 73 required fields with two new replies. Only one question gained decisive new evidence. All four marked an unresolved rating as an answer.

[Interface evaluation 03](application-collection/schema-01/interfaces-03/README.md) · Thirteen targeted requests yielded six supported role answers in the full-form replay. Overall coverage rose from 36 to 41 of 73, including one separate file-selection loss.

[Interface evaluation 02](application-collection/schema-01/interfaces-02/README.md) · The same six development forms with repeated blind readings. Tests of section instructions, scoped reuse of confirmed names and the value of each onboarding step.

[Interface evaluation 01](application-collection/schema-01/interfaces-01/README.md) · Six development forms and three fictional résumés. The same 13 of 73 required answers survived all four input combinations. Eleven decisions about what to do next varied.

**60 of 210 targets reviewed through Submit. 30 of 30 role and stage combinations have two systems.** [Application analysis](application-collection/analysis-01.md) · [Analysis checklist](application-collection/analysis-plan.md) · [Second systems](application-collection/pairs-01.md) · [Breadth wave](application-collection/breadth-01.md) · [Original pilot](application-collection/pilot-01.md) · [Collection plan](application-collection/README.md) · [Tracker](application-collection/coverage.csv)

[Job Apply system map](job-apply-system.md) · Living Mermaid diagrams for the proposed interfaces, feedback, recovery and delivery, with [parallel checks](job-apply-system.md#parallel-checks) for each handoff.

Start with the [shared agent task catalog](agent-tasks.md). The first two tasks cover identifying missing information for a decision and assessing interest in a job. These tasks guide what an agent needs to discover, verify and use across different job seekers.

The [candidate knowledge inventory](candidate-knowledge-inventory.md) connects those tasks to what the agent can learn at onboarding and during later decisions. It also groups the 47 original outstanding actions by the issue to investigate first.

The [knowledge gap assessment](knowledge-gap-assessment.md) describes the first capability to test. It covers when to ask, when to check another source and how to verify the effect of a correction.

The [role review](2026-12-29-role-review.md) compares 15 roles outside engineering against live employer examples and the [U.S. posting check](2026-12-29-us-postings.md). The [candidate sourcing plan](candidate-sourcing.md) starts with six volunteers and proposes 30 profiles across ten roles for the first comparison. The [Djinni experience counts](djinni-experience.csv) identify possible sources.

The [30-profile source check](2026-12-29-profile-sources.md) found plausible real work histories for 21 slots. Nine still need volunteer examples. No real candidate records or independently confirmed interest judgments have been added.

The [candidate profile guide](candidate-profile-guide.md) pairs public work examples across ten roles and three career stages with questions from ten employer forms. It describes what an agent should look for and when to ask the candidate.

The [synthetic candidate collection](synthetic-v1/README.md) covers all 30 role and stage combinations. Each person has a separate input file. Keep reviewer notes hidden during evaluation. Three cases have a résumé alone and four include dated corrections.

The [approved P0 key](synthetic-v1/ml-extraction-key.md) fixes 36 evidence checks and one correction exercise for the three machine learning candidates. Keep the key out of extraction sessions.

In the [P1 extraction baseline](synthetic-v1/runs/ml-001/README.md), the agent covered 35 of 36 selected facts. It handled the relocation correction but turned a condition on moving into an unsupported job preference. The report links each decision to the original response.

In the [P2 instruction comparison](synthetic-v1/runs/scope-001/README.md), one extra sentence preserved both details in all three repeats with the senior candidate. Both versions covered all 36 checks on three new profiles. The revised request also produced an unsupported pronoun on an earlier profile. Keep checking claims outside the answer key.

The [candidate profile v1 pilot](synthetic-v1/profile-v1/README.md) is parked with its references, prompts, raw drafts and scoring intact. Agents covered 92 of 95 reference facts. Revisit the [three review flags](synthetic-v1/profile-v1/runs/resume-001/README.md) once we know which questions real applications ask.

## Evidence from earlier applications

Five applications yielded 91 required and 28 optional field identifiers. The identifiers alone do not preserve the exact questions or choices. The 47 outstanding actions included uploads and manual decisions, so their total cannot measure matching accuracy. The [knowledge inventory](candidate-knowledge-inventory.md#what-the-first-five-applications-tell-us) groups the actions by reason. Individual forms, responses and live evaluation records remain private.

## Supporting work

[Candidate knowledge extraction](knowledge-extraction.md) covers what the system learns from each source and how it handles subsequent user edits.

Keep the visible label, instructions, options, control type, required status and relevant form context for each observed field. Store the expected decision and supporting source separately so the matcher cannot see the answer. Mark missing evidence explicitly. Separate real observations from wording variations.

Use a versioned input set for each comparison. Record changes as new revisions so corrections do not rewrite past results. Keep real candidate values out of shared examples. Application field matching remains unscored.
