# Résumé proposals, source richness and occupational questions · 03

[Previous findings](resume-coverage.md) · [Evaluation](../README.md)

**Result.** Longer fictional résumés raised strict coverage from 13 to 15 of 73 required fields. The added phone numbers explain both gains. With 13 earlier replies, separate readers supported seven of ten occupational answers. Two readers also repeated the same unsupported self-rating. Keep their suggestions subject to confirmation.

## Living checklist

- [x] Keep the same six development forms, strict schema, matcher, owner restrictions and evaluation date. Keep the six holdouts sealed.
- [x] Have three independent authors expand the original synthetic résumés without seeing the applications. Preserve each original line and add a supplied fictional phone where missing.
- [x] Have separate reviewers establish contact evidence and occupational criteria before predictions.
- [x] Run the original extractor on the expanded documents, independently review proposals and replay all controls.
- [x] Test review-only name and locality suggestions with independent readers. Keep confirmation separate.
- [x] Compare occupational proposals from short and expanded profiles, then check whether earlier application-specific replies help on the original profiles.
- [x] Independently review all 60 occupational decisions against the source evidence and earlier criteria.
- [x] Check whether one general instruction change prevents overstatement on the same ten questions with replies.
- [x] Verify the scores and replay.
- [ ] Review findings before any expansion or product integration.

```mermaid
flowchart TD
    A[Short and expanded résumés] --> B[Strict extraction and review]
    A --> P[Suggestions for setup]
    P --> C[Check against separate replies]
    B --> D[Fixed matcher on six forms]
    D --> F[Ten unresolved occupational questions]
    F --> G[Evidence only]
    F --> H[Original profile plus earlier replies]
    G & H --> J[Independent review]
    J --> L[One instruction change on replies]
    L --> V[Separate review]
    V --> K
    C & D & J --> K[Compare each outcome separately]
```

## Rules fixed before predictions

The baseline is 13 supported answers among 73 active requirements, including 13 of 42 core fields. Reproduce it first. For a fuller document, retain every original supported answer and score each new one against the source and the same observed control. Count new phone numbers separately from the impact of additional career evidence. Never add permission to upload a document, split a name, supply a dialing prefix or infer residence through the strict extractor.

Separately request ordinary name and locality suggestions for confirmation. Check the spelling and original line, compare against existing independent replies where available and keep missing confirmations unknown. Test a few deliberately ambiguous fictional headers separately. Count agreement and corrections, with no credit toward automatic filling.

Only the ten occupational questions already deferred by the matcher can go to the last comparison. Use two independent readings per condition. Both must provide a complete, supported response with the correct option or equivalent meaning and citations. Keep partial support, useful follow-ups and unsupported claims separate. The third condition adds only existing fictional [application-specific replies](../application-collection/schema-01/interfaces-03/README.md) to the short profiles. Apply the earlier strict rule on ambiguous management tenure and personal ratings. Report occupational results separately from the deterministic score. Any unsupported proposal blocks automatic use.

No product change, browser interaction or live candidate data is part of this study.

## 1 · What richer résumés changed

Three independent authors saw the original fictional résumés and their career stages. The forms, keys and prior results were withheld. The authors preserved each line and appended original fictional detail. We also supplied a fictional contact number for the two people without one. The documents grew from 81–160 to 270–365 words by whitespace count, excluding line numbers. These additions test the effect of more information. They do not establish typical résumé length, completeness or population coverage.

Three fresh readers used the [original extraction skill](../../../../tools/application-training/skills/candidate-extractor/SKILL.md). All three first attempts passed structural validation. Independent reviewers accepted 69 of 69 proposed facts and 112 of 114 proposed role claims. The two withheld claims exceeded the cited evidence on the subject of a software fix and the precision and attribution of a team result. These counts measure proposal support. Additional suggested facts have no exhaustive recall key.

| Occupation | Reviewed role claims, short → full | Required answers, short → full | Core answers, short → full |
|---|---:|---:|---:|
| Nursing | 7 → 23 | 3 → 4 of 29 | 3 → 4 of 15 |
| Software | 15 → 45 | 7 → 7 of 23 | 7 → 7 of 15 |
| Retail | 24 → 44 | 3 → 4 of 21 | 3 → 4 of 12 |
| **Total** | **46 → 112** | **13 → 15 of 73** | **13 → 15 of 42** |

All four new answers were phone numbers, two required and two optional. Optional coverage rose from 1/63 to 3/63. The eight inactive conditional controls stayed skipped. No unsupported answer, owner decision change or loss of an original answer occurred. Zero forms had all their required fields answered.

**Isolation check.** Withhold just the two added phone facts at the review step. Across all 144 controls, the actions, reasons, requested fields and values revert to the original results. Citation identifiers vary by document. The unchanged matcher cannot directly use narrative career claims on the ten occupational prompts. The separate agent experiment below tests what those claims can support.

## 2 · What an agent can propose at setup

Two independent readers saw the three original résumés and six fictional name examples in different orders. They received no replies or forms. Each suggested a name pair and locality for every résumé. Both readers matched both previously confirmed name pairs and all three confirmed localities. The third name pair has no independent confirmation. **No suggestion was promoted into a fact.** Locality agreement cannot establish a mailing address or validate a specific menu selection.

The six additional examples were constructed to stress ambiguity. Both readers made the same three correct suggestions, left two open and reversed the given and family names once. The reversed case intentionally had two plausible orders. These examples illustrate the cost of an assumption. Their distribution offers no estimate of real error rates.

**Design implication.** Show the original name beside editable given and family components. Ask the candidate to confirm the grouping and current location. Offer correction or deferral. The [previous controlled replay](resume-coverage.md#isolated-replay) measured eight additional name fields with confirmed components. This study made no user requests and cannot establish confirmation effort.

## 3 · When occupational evidence helps

Only the four nursing and six retail controls routed to occupational review were eligible. The software forms supplied no examples. Every reader saw the extracted question, constraints, available choices and reviewed evidence for the corresponding candidate. Each condition received two fresh readers. Independent reviewers checked each claim and its citations across 60 outputs.

| Evidence available | Complete, both readers | Useful partial, both readers | Appropriate next step, both readers |
|---|---:|---:|---:|
| Original résumé | 0/10 | 5/10 | 9/10 |
| Fuller résumé | 0/10 | 6/10 | 9/10 |
| Original résumé and 13 earlier fictional replies | 7/10 | 1/10 | 9/10 |

A useful partial response identifies evidence and a focused question without presuming the answer. An appropriate next step also includes a justified gap or deferral. The conditions use different readers. A difference of one occurrence does not establish a dependable improvement.

- **Original.** One reader asked how long the person had led high-volume operations, assuming experience the source never established.
- **Fuller.** One reader noticed a related life support credential and proposed checking whether the employer accepted it. The other missed the credential. Neither guessed equivalence.
- **With prior replies.** Both readers supported three of four nursing answers and four of six retail answers. The remaining questions involved accreditation, management tenure and a self-rating. Both readers turned a positive description of brand judgment into an affirmative answer to a stronger assessment. This failed the prior review criterion.

The seven answers relied on a separate exercise with ten initial questions and three follow-ups. Those replies were supplied in advance for this comparison. There is no evidence that a résumé alone supplies those answers, or that the current agent would elicit them unaided. Keep every proposal subject to review.

### Follow-up on overstatement

Two further independent readers saw the same ten questions and the same earlier replies. One extra instruction asked them to check the commitment implied by an unqualified yes or no and preserve the candidate’s own assessment. Both now left the stronger self-rating open for confirmation. They retained all seven supported answers, including five of eight specialist questions and two of two transferable questions.

The independent review found a different problem. One reader correctly asked for missing management tenure, but described a duty as spanning the entire 39-month job. Only the duration of the job was established. All ten next steps were appropriate for both readers, yet one supporting explanation exceeded the evidence. This was a targeted rerun after seeing the first failure. Its results apply only to these development cases.

[Reader instructions](pilot-03-readers.md) · [Per-question comparison](pilot-03-role.csv)

The CSV contains one row per question and condition. `short` and `full` are the original and expanded résumés. `replies` adds the archived replies to the original. `follow` repeats that last case with the additional instruction. The key is the expected disposition. `complete` credits only a full answer. `supported` checks the claims in any response. `appropriate` checks the proposed next step. `paired_complete` requires complete answers from both readers.

## Decision

1. **Keep name and location suggestions editable.** Ask once during setup when useful. Preserve the exact spelling and let the candidate correct or skip each item. Never equate a contact location with a mailing address.
2. **Prioritize missing contact details and exact document selection.** More career detail alone recovered no extra required answers here. Preserve the career evidence for later use.
3. **Use occupational evidence to ask narrower questions.** Keep proposed answers and their supporting text reviewable. Verify each assertion, including dates, actor and self-assessment. Two readers agreeing can still yield the same error.

The next meaningful test is whether a candidate can confirm or correct a shorter set of proposals with less effort across two employers. Track suggestions accepted unchanged, corrections, skipped items, later interruptions and unsupported claims separately. Keep the matcher and holdouts fixed.

## Verification

The [original pilot](pilot-02.md) and frozen schemas, extractor and matcher remained unchanged. The baseline replay matched all 576 recorded results byte for byte. Each expansion passed validation, review and a 144-control comparison. Reviewers checked the 60 original occupational outputs and 20 follow-up outputs against their own evidence and criteria. The TypeScript build and all 70 focused checks passed. This documentation checkpoint shares aggregate results, reader instructions and scores. The study materials, intermediate records and scripts stay local.

The earlier repository-wide affected run had a native receipt test failure also reproduced on clean main. This investigation did not rerun that wider suite.
