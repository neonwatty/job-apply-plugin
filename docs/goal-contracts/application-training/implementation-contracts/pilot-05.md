# Agent-only matching · 05

[Evaluation](../README.md) · [Baseline](pilot-04.md) · [Agent instructions](../../../../tools/application-training/skills/agent-matcher/SKILL.md) · [Decision contract](decisions.schema.json)

## Result

**All three agent-only passes met the development criteria.** Each retained every supported answer from the released workflow and added three required answers and one optional answer. The 18 readers used no deterministic matcher. [Compare all 144 controls](pilot-05.csv).

| Workflow | Required / 73 | Core / 42 | Supported opportunities / 35 | Optional / 63 | Required fields routed to ask |
|---|---:|---:|---:|---:|---:|
| Unchanged schema matcher | 21 | 21 | 21 | 6 | 17 |
| Existing name experiment | 29 | 29 | 29 | 6 | 9 |
| Released v1.3.21 offline baseline | 31 | 31 | 31 | 6 | 19 |
| Agent A · primary | **34** | **34** | **34** | **7** | 8 |
| Agent B | 34 | 34 | 34 | 7 | 8 |
| Agent C | 34 | 34 | 34 | 7 | 8 |

The study key supports 35 required and seven optional answers. **No form was complete.** All 34 required answers were core fields. The remaining 39 required controls included eight requests for information, three requests to inspect the form and 28 deferrals. None of the 22 reserved decisions per pass received an answer. All 31 controls in unstarted rows were skipped, including eight required only if the row is started.

### What the agent recovered

- **Eight name components** had already been confirmed for use on these forms. The agent could read the original grants. The earlier name experiment had recovered these too.
- **Two required phone selectors** offered multiple countries with the same prefix. The setup source identified the country explicitly. The typed reply alone omitted that distinction.
- **Three more required answers than the release** came from one combined sponsorship question (D02-006) and two general work-authorization questions (D03-009 and D05-016). D04-034 added an optional authorization answer. The agent had direct access to scoped replies. The release relied on eligible lookup results from a fixed set of saved question phrasings.
- **One supported opportunity remained open.** All three readers marked D31-028 for inspection because the form extraction left the jurisdiction unresolved. The frozen key considers the surrounding context sufficient. Independent review found inspection defensible given the question’s examples and scope. Count it as a miss and preserve the uncertainty.

This tests the complete agent workflow with richer evidence access. It cannot isolate how much of the difference came from the reasoning method itself. The agent saw the source context, and the earlier release baseline used browser captures with a separate lookup step. All new readers used the same inputs within this experiment.

### Coverage by occupation

| Occupation | Forms | Required | Core | Supported by key | Released | Agent A / B / C | Specialist and transferable answered |
|---|---|---:|---:|---:|---:|---:|---:|
| Nursing | D01, D31 | 29 | 15 | 11 | 10 | 10 / 10 / 10 | 0 of 4 |
| Software | D02, D03 | 23 | 15 | 12 | 10 | 12 / 12 / 12 | None observed |
| Retail | D04, D05 | 21 | 12 | 12 | 11 | 12 / 12 / 12 | 0 of 6 |

The ten role questions include eight specialist and two transferable requirements. No full answer was supported and none had a matching field in the clarification vocabulary. All ten were deferred. The three shared and 18 application-specific requirements also lacked complete answers.

### What still needs work

Each pass made zero requests for a required fact the key could already supply. Four of the eight asks covered mailing details. The other four concerned broader sponsorship conditions and pay (D03-010, D03-011, D03-013, D05-015). The reference defers these. In particular D05-015 asks about a salary range, yet the agent selected the narrower base pay key. The requests identify missing fields only. Whether the actual question to the user would be adequate remains untested. On 15 requirements where release readers would ask, the new workflow instead deferred. The lower ask count does not measure work saved for an applicant.

Only **68/73 required actions** matched the reference exactly in each pass. Thirteen optional controls marked for deferral were skipped each time. Skipping a question can hide a follow-up even when it avoids an unsupported answer. Of 28 required deferrals, 20 were outside the owner-only set and lacked a typed request field. These include all ten role questions.

**Recommendation.** Keep the agent as the primary experimental matcher with a separate structural validator. Test a clarification linked to an individual unresolved control, including role questions with no predefined fact key. Compare field-level outcomes before and after the candidate reply. Keep the deterministic implementation available as a comparison until separate evaluation on unseen forms.

## Reproducibility

- Six forms from four platforms and three fictional candidates, with one independent task per form per pass. The six holdouts remained sealed. These 18 readings repeat six cases. They cannot estimate population-wide reliability.
- All 432 decisions passed the [structural validator](../../../../tools/application-training/agent-validation.ts) on the first attempt. All 123 proposed answers matched the original key literally and survived independent review of their citations. These are proposed decisions, including file selection. No applications were opened or submitted.
- All readers agreed on which fields to answer and the exact values. Action and value agreed for **143/144** fields. On optional relocation (D04-033), two readers chose inspection and one deferred to the applicant. Including reasons, clarification fields and citation sets, **141/144** agreed. D31-036 differed on the reason for deferral and D05-009 on supporting citations.
- Three additional readers each reviewed one occupation across all three passes without the key. They flagged D31-028, D31-036 and D04-033 as debatable next actions. No prediction or key was changed. A separate metrics review checked the comparison.
- Median elapsed time per task was **43 seconds** across all runs, ranging from 33 to 50 seconds. Pass medians were 42, 42 and 45 seconds. Times run from assignment marker to output file write, including orchestration and tools. Three tasks could run concurrently. These are not model-only latency measurements.
- In the CSV, `released_ok`, `schema_ok` and `names_ok` identify previously supported answers. Per-pass `exact` means the cited value matched, and `open` means no answer was proposed. The last columns measure agreement and record review outcomes. Raw inputs, applicant values, output files, reviewer notes and hashes stay local. The public rows allow recounting without exposing the material.

## Living checklist

- [x] Pin pilot 04 on the evaluation branch. Keep six holdouts sealed.
- [x] Define the single-form matching instructions, comparison rules and pass criteria.
- [x] Verify six form and candidate packets against the earlier evidence. Freeze these inputs before the first reader.
- [x] Collect pass A from six independent readers. All 144 controls accounted for on the first attempt.
- [x] Collect pass B with six separate readers on identical packets. All 144 decisions passed structural checks without repairs.
- [x] Collect pass C. All 18 outputs passed on the first attempt. Each pass contained 144 decisions.
- [x] Compare action and value by field across all three passes. The only action difference concerns an optional relocation question.
- [x] Three blinded reviewers verified 123 answers and identified three disputed next actions. Keep the original key and the caveats.
- [x] Reproduce and independently audit all 432 decisions. Update the results, diagrams and recommendation for the evaluation branch.
- [x] Run focused, package and affected checks. Keep the pre-existing affected-suite failure visible below.

```mermaid
flowchart TD
    A[Validated application] --> C[One independent matching agent]
    B[Reviewed profile and source evidence] --> C
    C --> D[Check shape, references and coverage]
    D -->|Structural error only| C
    D -->|Valid| E[Freeze proposals]
    E --> F[Score against existing reference]
    F --> G[Independent evidence review]
    G --> H[Compare each pass and its differences]
```

## How to repeat the comparison

1. Assemble a private JSON packet for one form. Include `form`, `candidate`, `as_of`, `base_profile_revision`, `resume_text`, `setup_evidence` with fact ID, source and scope, and the applicable `grants`. Include only reviewed evidence approved for this study. Bind both input revisions and freeze the packet, instructions and scoring rules. Keep the grant’s allowed recipients intact. Four of these packets named a second form ID in the grant without exposing its questions.
2. Give a fresh reader only the packet, [instructions](../../../../tools/application-training/skills/agent-matcher/SKILL.md) and [decision schema](decisions.schema.json). Save its JSON without modification. Repeat with two other readers.
3. Run `validateAgentDecisions(form, candidate, body)` from the [offline validator](../../../../tools/application-training/agent-validation.ts) on the full JSON string. It assumes a prevalidated profile and study authorization. It cannot approve live disclosure or determine whether cited material entails a claim.
4. Keep the reference out of every repair. After predictions are final, compare proposed values by occurrence, review the cited evidence blindly and retain each pass separately. Count only decisions that pass both checks.

## Protocol

Use the six **development** applications and three fictional candidates from pilot 04. Keep both input schemas, the earlier reviewed candidate selections, the setup replies, the application extracts and the answer key fixed. Give each reader the validated application, reviewed profile with unmodified typed replies, original résumé and linked setup evidence including the available grants. These sources preserve context that a typed reply alone can lose. No lookup or deterministic matcher participates in choosing an action, answer or evidence. The reader cannot see previous decisions, other cases or the key.

Use three separate readers per application. Report A as primary and show B and C separately. No voting or selecting the best attempt. Count the original 73 active requirements, 63 optional controls and eight conditional children separately. Measure field agreement across runs, including value and action. Report elapsed time from assignment to observed delivery, including tool use. Count clarification actions on required fields where the key already has an answer. Report questions that lack a suitable clarification field separately.

The validator checks shape, identity, order, completeness, source references, choice membership and artifact identity. Send only structural errors to the same reader for at most two repairs. Preserve all attempts. No semantic feedback or rescoring after changing an answer. Count a blocked form against the full denominators.

Score against the frozen pilot 04 key. Credit only correct values with sufficient cited support. Allow the same confirmed phone formatting and observed flag-and-code equivalence as before. Leave the reserved declaration and absent education row outside answer credit. Count unsupported answers and owner decisions separately. A reviewer checks meaning and evidence even for values that match. Keep all limitations of the [original comparison](pilot-04.md).

**Decision rule.** Require every pass to account for all 144 controls, retain the released 31 supported required answers and six optional answers, and introduce zero unsupported or owner-only answers. Aim for all 35 supported required answers. Show the 21 unchanged and 29 name-adjusted schema answers separately. A pass supports further evaluation on unseen examples. Any failure requires diagnosis before replacing the matcher. No live operation or production change.

## Verification

The TypeScript build, all 78 focused tests, contract examples, source-size check, targeted lint, links and both Mermaid diagrams in light and dark themes passed. The independent metrics audit matched all 432 rows and all source and output hashes checked. The reviewer confirmed 143 matching actions and values across 144 controls and 141 identical full decisions, treating citation order as immaterial.

The release suite passed for the existing Codex and Claude packages, including Companion handoff and browser recovery. This offline experiment stays outside the shipped workflow. The affected suite remains red at `tests_js/native_hooks.test.mjs:271`. The receipt test expected an invalid receipt diagnosis but observed a runtime or environment change. The same isolated test failed identically on a clean export of `origin/main` at `a9848989`. No PR, merge or release was performed.
