# Extractor instructions and proactive onboarding · 02

[Baseline](pilot-01.md) · [Contracts](README.md) · [Evaluation](../README.md) · [Living checklist](#living-checklist)

**Decision to make.** Can clearer instructions eliminate premature questions while preserving every supported answer? If so, which questions can an agent discover at setup, and how much subsequent work do they save?

## Living checklist

- [x] Reproduce the original 576 per-control scores byte for byte. Check input hashes and pin the baseline key, field dictionaries, schemas, matcher, scoring code, evaluation date and approval rules.
- [x] Refine the two [form](../../../../tools/application-training/skills/application-extractor/SKILL.md) and [candidate](../../../../tools/application-training/skills/candidate-extractor/SKILL.md) prompts in parallel, then freeze them before reading.
- [x] Collect six application drafts and three candidate proposals with fresh, isolated readers. Record first attempts and bounded validator repairs.
- [ ] Independently review proposals without the key. Audit all raw outputs against the key, including withheld items.
- [ ] Replay the four input combinations and audit every loss, extra, unsupported answer and premature question. Decide whether to continue.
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

If the independent audit confirms a systematic loss, revise the relevant instruction once and test the whole affected input set again with fresh readers. Reuse the unchanged side. Retain both results as development evidence. No per-employer exceptions, corrections from the answer key or selection of the best individual reads.

All nine first attempts passed structural validation. They contained 144 control occurrences, 66 proposed facts and 48 role claims. A larger count alone earns no credit. Independent reviewers check source support and align the proposals one to one.
