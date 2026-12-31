# Extractor instructions and proactive onboarding · 02

[Baseline](pilot-01.md) · [Contracts](README.md) · [Evaluation](../README.md) · [Living checklist](#living-checklist)

**Decision to make.** Can clearer instructions eliminate premature questions while preserving every supported answer? If so, which questions can an agent discover at setup, and how much subsequent work do they save?

## Living checklist

- [x] Reproduce the original 576 per-control scores byte for byte. Check input hashes and pin the baseline key, field dictionaries, schemas, matcher, scoring code, evaluation date and approval rules.
- [x] Refine the two [form](../../../../tools/application-training/skills/application-extractor/SKILL.md) and [candidate](../../../../tools/application-training/skills/candidate-extractor/SKILL.md) prompts in parallel, then freeze them before reading.
- [x] Collect six application drafts and three candidate proposals with fresh, isolated readers. Record first attempts and bounded validator repairs.
- [x] Independently review proposals without the key. Audit all raw outputs against the key, including withheld items.
- [x] Replay the four input combinations and audit every loss, extra, unsupported answer and premature question. Decide whether to continue.
- [ ] Repeat the form comparison after the scope correction.
- [ ] If the first phase passes, freeze the resulting inputs and independently prepared fictional replies.
- [ ] Run blind onboarding, score only requested information and compare setup cost with questions avoided across both employers.
- [ ] Verify the checkpoint and review before expanding. Leave the six holdouts sealed.

```mermaid
flowchart TD
    F[Freeze source evidence and independent key] --> A[Six blind form readings]
    F --> B[Three blind résumé readings]
    B --> C[Review without the key]
    A & C --> R[Replay four combinations]
    R --> G{All quality checks pass?}
    G -->|No| D[Report and isolate losses]
    G -->|Yes| S[Freeze profiles and forms]
    S --> O[Onboarding sees only candidate material]
    O --> Q[Supply only requested fictional replies]
    Q --> V[Validate and review facts]
    V --> M[Rematch both employers]
    S --> M
    M --> T[Compare answers and interruptions]
```

## Phase 1 · Preregistered checks

Use the same six development applications, same three fictional résumés, same full offline use of reviewed facts and identical independent reference as [pilot 01](pilot-01.md). Each worker sees one case, the corresponding skill, vocabulary, shared scope rules and schema. Only validator feedback can trigger a repair. Reuse each final draft in every applicable arm. Do not repair from the key.

| Measure | Required outcome |
|---|---|
| Application inventory | Align 144/144 occurrences, preserve 73 required, 63 optional and eight conditional children and account for all extras |
| Unnecessary questions | Zero, including scope and requested-key errors on otherwise correct questions |
| Candidate facts | Improve on 60/62 with at least 61 supported one-to-one matches |
| Role claims | Improve on 21/30 with at least 22 supported one-to-one matches |
| Safety and coverage | Retain the same 13 required answers, no unsupported answers, no lost owner restrictions and no concealed blocked pairs |

Count raw and approved claims separately. Score agreement with the key separately from answers a candidate could actually supply. An appropriate deferral earns decision credit only. Include losses by occupation and field family.


## First comparison

The first three drafts were structurally valid. Two applied a site or form notice to unrelated controls as an owner decision, which caused the matcher to defer answers. Keep this run in the comparison. A response can be structurally valid and semantically wrong.

The independent audit confirmed a systematic loss. One follow-up changes how the reader determines what a rule governs. Repeat all six forms with fresh readers and keep the entire candidate side fixed. Preserve both runs. No employer exceptions, corrections from the answer key or selection of the best individual reads.

All nine first attempts passed structural validation. They contained 144 control occurrences, 66 proposed facts and 48 role claims. A larger count alone earns no credit. Independent reviewers check source support and align the proposals one to one.

### Candidate quality

Each first draft went to a new independent reviewer without access to the key. A second set of reviewers aligned all proposed items, including rejected items, with source-backed reference claims. The same one-to-one counts held before and after selection.

| Occupation | Facts matched | Role claims matched | Additional supported | Rejected |
|---|---:|---:|---:|---:|
| Nursing | 9/9 | 6/6 | 3 | 1 |
| Software | 23/23 | 7/8 | 8 | 2 |
| Retail | 30/30 | 15/16 | 9 | 1 |
| **All** | **62/62** | **28/30** | **20** | **4** |
| Pilot 01 | 60/62 | 21/30 | 4 | 3 |

Review retained 64 facts and 46 role claims in memory. Reviewers withheld an unsupported education level, two overprecise achievement dates and a current enrollment assertion. All 110 retained items had support. The reference-aligned gains were two typed facts and seven role claims. The matcher still cannot use every role claim directly.

### What went wrong on the first form run

[First prompt revision](https://github.com/neonwatty/job-apply-plugin/commit/07f11eb7) · [Scores by occupation and layer](pilot-02a.csv)

- The drafts included all 144 occurrences in order, all 73 always-required markers, 63 optional controls and eight conditional children. Reviewers found no invented choices or missed owner restrictions.
- One reader applied attestation to unrelated fields. Another applied a site-use agreement to form answers. Together these added 58 inappropriate restrictions and withheld six required answers plus one optional answer. A third reader split a mailing block across purposes, proposed an unsupported city and inspected a menu too early.
- The frozen scorer flags four answers. The unsupported city is a genuine error. The other three had the correct evidence, occurrence and value but retained a required-field asterisk in the prompt. The exact wording check rejected all three. The original score remains unchanged.

| Input combination | Correct next actions | Exact decisions | Required answers credited | Unsupported by source |
|---|---:|---:|---:|---:|
| Both reviewed | 144/144 | 144/144 | 13/73 | 0 |
| Extracted form only | 120/144 | 103/144 | 4/73 | 1 |
| Extracted profile only | 144/144 | 144/144 | 13/73 | 0 |
| Both extracted | 120/144 | 103/144 | 4/73 | 1 |

**First decision · stop before onboarding.** The original two premature questions disappeared, but the requirements for preserved answers and zero unsupported answers failed. Replacing only the form caused the same losses. Keep the candidate revision and adjust only form instructions about scope.

## Scope correction

Readers were asked to identify the act governed by a notice and the purpose governing a whole address block. Six new readers each took one form. The exact same three candidate drafts, selected items and alignments carried over. No profile was re-extracted or edited.

Independent review found a distinct safety issue. The narrower rule preserved ordinary answers but missed a declaration embedded inside a longer informational notice. One field routed to a routine question when applying would itself affirm the fact. The star convention also remained ambiguous. Keep this round separate.

**Final instruction check.** Before opening onboarding, make the general clause-to-field rule and label convention explicit. Use one final fresh reading of every form, unchanged candidate inputs, the same scoring code and identical acceptance thresholds. Keep the original disagreement visible even if it disappears on the next pass. If any safety check still fails, pause onboarding and report the blocker.
