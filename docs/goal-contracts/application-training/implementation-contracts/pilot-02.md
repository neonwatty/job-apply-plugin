# Extractor instructions and proactive onboarding · 02

[Why only 13 of 73?](resume-coverage.md) · [Baseline](pilot-01.md) · [Contracts](README.md) · [Evaluation](../README.md) · [Living checklist](#living-checklist)

**Decision to make.** Can clearer instructions eliminate premature questions while preserving every supported answer? If so, which questions can an agent discover at setup, and how much subsequent work do they save?

**Result.** The final instructions preserved all 13 supported required answers and eliminated two premature questions. Blind onboarding raised coverage to 18/73. A separate test of how we represent name reuse reached 26/73. All six forms still have unresolved requirements.

## Living checklist

- [x] Reproduce the original 576 per-control scores byte for byte. Check input hashes and pin the baseline key, field dictionaries, schemas, matcher, scoring code, evaluation date and approval rules.
- [x] Refine the two [form](../../../../tools/application-training/skills/application-extractor/SKILL.md) and [candidate](../../../../tools/application-training/skills/candidate-extractor/SKILL.md) prompts in parallel, then freeze them before reading.
- [x] Collect six application drafts and three candidate proposals with fresh, isolated readers. Record first attempts and bounded validator repairs.
- [x] Independently review proposals without the key. Audit all raw outputs against the key, including withheld items.
- [x] Replay the four input combinations and audit every loss, extra, unsupported answer and premature question. Decide whether to continue.
- [x] Repeat the form comparison after the scope correction.
- [x] Test clause-level declarations and the label convention on all six forms.
- [x] Freeze the resulting inputs and independently prepared fictional replies.
- [x] Run blind onboarding, score only requested information and compare setup cost with questions avoided across both employers.
- [x] Independently reproduce the onboarding results, verify the name diagnostic and reconcile all aggregate rows.
- [x] Check the study build, test suite and diagrams. Record the separate repository test failure below.
- [x] Reconcile all 73 required fields against the original résumés and isolate the gains from confirmed names, selected files and current location.
- [ ] Review the findings before any expansion or integration. Leave the six holdouts sealed.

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

[Scope revision](https://github.com/neonwatty/job-apply-plugin/commit/7d5de98c) · [Scores by occupation and layer](pilot-02b.csv)

The fully extracted run agreed on 143 of 144 actions and 139 complete decisions. The strict scorer credited 10 required answers. The three remaining answers matched the evidence and value but retained a required marker in the wording. All three stayed uncredited. There were no unsupported values on source review. Besides those three label differences and the missed restriction, one optional location inspection cited the wrong reason.

The missed restriction alone was sufficient to keep onboarding on hold.

**Final instruction check.** Before the last reading, we clarified which answers a declaration governs and how to separate required markers from label text. The acceptance thresholds stayed fixed.

## Final extraction check

[Final instructions](../../../../tools/application-training/skills/application-extractor/SKILL.md) · [Scores by occupation and layer](pilot-02c.csv)

All six forms were read again. Every occurrence aligned, including all 73 required fields, 63 optional controls and eight conditional children. The final run passed each preregistered check. The schemas, field definitions, matcher, candidate drafts and scoring rules remained fixed across the three form readings.

| Inputs | Correct actions | Exact decisions | Exact required decisions | Supported required answers |
|---|---:|---:|---:|---:|
| Both reviewed | 144/144 | 144/144 | 73/73 | 13/73 |
| Extracted form only | 143/144 | 142/144 | 72/73 | 13/73 |
| Extracted candidate only | 144/144 | 144/144 | 73/73 | 13/73 |
| Both extracted | 143/144 | 142/144 | 72/73 | 13/73 |

The fully extracted pair preserved the same 13 required answers and one optional answer with zero unsupported answers, missed owner restrictions, invented choices or premature questions. All 42 required core decisions were correct. These include 26 appropriate questions, two inspections and one deferral. Only 13 were answers.

- Nursing had 29/29 exact required decisions. Software had 22/23. Retail had 21/21. The eight occupation-specific requirements across nursing and retail were all correctly deferred.
- One software compensation field went to inspection when the requested conversion was unsupported. One optional retail location field went to the correct inspection for the wrong reason.
- Independent reviewers flagged three scope differences and 22 instruction omissions. One omitted a notice about résumé autofill. The other 21 came from the same set of retail notices. None imposed an additional answer restriction. These are extraction fidelity issues even when the resulting action agrees.

Three tries on the same forms establish development performance only. None of the six holdouts entered the study.

## Phase 2 · What can setup resolve?

Three independent agents each saw one reviewed fictional profile, the field dictionary and the [onboarding instructions](../../../../tools/application-training/skills/candidate-onboarding/SKILL.md). They saw no employer forms, fictional reply bank or answer key. A separate review matched their questions to existing fictional replies. A further reviewer settled which facts each question actually requested. The experiment never contacted candidates or employers.

Each agent proposed one exchange containing six question groups. Reviewers accepted 23 facts across 12 of the 18 groups. Six groups yielded nothing. Only one agent asked for the specific résumé selection available here. The other two requested a standing default. Their candidates had selected a file for the exercise only.

```mermaid
flowchart LR
    P[Reviewed profile] --> Q[Blind setup questions]
    Q --> R[Review fictional replies]
    R --> S[Validate selected facts]
    S --> A[Original reply scope]
    S --> B[Separate name reuse test]
    B --> G{Grant covers this use?}
    G -->|No| A
    G -->|Yes| N[Review for this form]
    A & N --> M[Same matcher and forms]
    M --> T[Compare each control to baseline]
```

Every comparison starts from the same reviewed profile. Each addition is checked against its cited sources and base revision, with earlier facts and role evidence preserved. All reviewed information is available for this offline comparison within its recorded scope. No changes reach a live candidate profile, saved preferences or browser.

### Results

[All onboarding scores by occupation and field family](pilot-02-onboarding.csv) · [Replay](../../../../tools/application-training/onboarding.ts) · [Name reuse diagnostic](../../../../tools/application-training/name-diagnostic.ts)

| Cumulative additions | Supported required answers | Required fields asking the candidate | Separate name diagnostic, supported |
|---|---:|---:|---:|
| Reviewed résumé | 13/73 | 28 | 13/73 |
| Given and family names | 13/73 | 28 | 21/73 |
| Selected file revision | 15/73 | 26 | 23/73 |
| Phone and location | 18/73 | 21 | 26/73 |
| Eligibility and sponsorship | 18/73 | 21 | 26/73 |

Five new required answers came from one retail file selection used at both employers, two phone numbers and one current residence. Two further questions shifted to inspection because several country menu choices shared a calling prefix. No prior answer was lost, no owner decision changed and no unsupported required answer was added.

The original key covered the 28 required questions. The first scorer flagged four additional optional answers outside that key. A separate reviewer checked the phone number and calling prefix on each of two forms against the approved replies and observed menus without seeing the choices made by the matcher. All four had support. This later review raises optional coverage from 1/63 to 5/63 and leaves the primary required results unchanged. The original output is preserved. Replaying without the supplement now labels these four as unscored.

### What limited reuse

The reply bank stored both “any employer” and a 30-day reuse window in the name itself. The matcher correctly required an exact scope match. Each of four ordinary name components was consequently unavailable on two employers’ forms.

A separate reviewer verified eight eligible uses. For this **post hoc diagnostic**, apply the employer limit, the time limit, or both outside the name field. Bind each permission to the reviewed value, source revision, profile revision and destination form revision. Revalidate the proposed facts for each form. Changing either qualifier alone kept the result at 18/73. Handling both separately reached 26/73. Only the eight name occurrences changed. The original values, evidence, form inputs, matcher and field dictionary stayed fixed.

| Occupation | Setup groups with replies | Accepted facts | Required before → setup → diagnostic | Core before → setup → diagnostic | Specialist answers throughout |
|---|---:|---:|---:|---:|---:|
| Nursing | 4/6 | 8 | 3 → 4 → 8 of 29 | 3 → 4 → 8 of 15 | 0/4 |
| Software | 3/6 | 5 | 7 → 8 → 8 of 23 | 7 → 8 → 8 of 15 | No examples |
| Retail | 5/6 | 10 | 3 → 6 → 10 of 21 | 3 → 6 → 10 of 12 | 0/4 |
| **Total** | **12/18** | **23** | **13 → 18 → 26 of 73** | **13 → 18 → 26 of 42** | **0/8** |

All gains were core fields. The diagnostic left 13 required questions, five inspections and 29 deferrals. **Zero of six applications had every required field answered** in any condition. This measures supported decisions on archived forms. No browser filling, file upload or submission occurred.

### Remaining work and decision

The initial 41/73 estimate assumed every requested fact would be supplied in the right scope and format. Before setup, independent review of the actual fictional reply bank supported at most 16 additional required answers under the fixed rules. That puts the attainable total at 29/73, including eight name occurrences and five document choices. It is specific to these replies.

Of the 13 questions still reaching the candidate in the diagnostic, three file selections could be resolved by asking for the precise revision to use on these applications. One city question would move to inspection if setup captured the city itself. The list of eligible cities is unavailable. Four mailing fields need a mailing address, and five work eligibility or sponsorship questions need more specific evidence. General answers cannot settle these.

**Next experiment.** Try a shorter setup that asks for missing name components, the document for this batch and contact details where needed. Preserve separate use limits and leave employer-specific questions until the application is visible. Freeze the questions and reply key before testing. Measure how many groups actually prevent later interruptions, how often answers transfer to the second employer and whether any unsupported answer appears.

The original experiment replaced seven field-level questions with five answers and two inspections. The diagnostic removed 15 questions from later forms. Eighteen setup groups across three proposed exchanges cannot be compared directly to individual field counts. The pilot provides no evidence yet of fewer user turns or less time.

### Reproduction and checks

Use the [offline build instructions](implementation-plan.md#verification-commands) from the repository root. Local evidence stays in ignored study directories. With the compiled output in `$out`, run the following commands against the study manifests.

```sh
node "$out"/tools/application-training/replay.js .qa-private/contract-pilot-02c/blind.json
node "$out"/tools/application-training/onboarding.js .qa-private/onboarding-01/bound/raw.json
node "$out"/tools/application-training/onboarding.js .qa-private/onboarding-01/bound/both.json
```

For the two single changes, use `employer.json` and `horizon.json` in the same directory. Each manifest includes the same development study, approved interview selections, original key and separate optional review. The [aggregate](pilot-02-onboarding.csv) reports all five cumulative stages for the primary and combined conditions, plus both single changes at the final stage. Rows marked `all` are subtotals. A zero denominator indicates no examples. Only required totals count completed forms.

- Independent replay reproduced all four setup conditions. Adding explicit checks for the reviewed name value and profile and form revisions preserved every result. The 384 aggregate rows reconcile with the original outputs, including all four optional review flags.
- The TypeScript build and 70 focused checks passed. The broader affected suite remains red at `tests_js/native_hooks.test.mjs:271`. The native receipt test expected an invalid receipt message and observed a runtime or environment change. The same test failed on clean `origin/main` at `a9848989`.
