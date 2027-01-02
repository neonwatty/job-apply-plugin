# Experiment 06 · Phase 4.3 clarification validation

[Living checklist](pilot-06-plan.md) · [Paired validation results](pilot-06-validation.csv) · [Previous repair study](pilot-06-clarification-v3.md) · [Current planner](../../../../tools/application-training/clarify/plan.ts)

**Keep question-mark placement as a warning.** On the same 12 Luna responses, 9 plans reached review immediately under the revised checks, up from 5. One repair for each of the three remaining structural failures brought the total to 11. This study measured plans reaching review. It did not measure candidate evidence, completed fields or time saved.

## What the validator should decide

```mermaid
flowchart LR
    L["Luna draft"] --> S{"Structure, IDs and revisions valid?"}
    S -->|No| R{"Repairable and first attempt?"}
    R -->|Yes| T["One fresh repair"]
    T --> S
    R -->|No| B["Record failure and stop"]
    S -->|Yes| W["Keep original wording and flag punctuation"]
    W --> Q{"Review each request for meaning and scope"}
    Q -->|Overbroad or unsupported| H["Withhold that request"]
    Q -->|Suitable| P["Separate eligibility and permission checks before lookup"]
```

| Check | Decision |
|---|---|
| Missing, multiple or misplaced ASCII question marks | Record the rule and row path. Keep the exact string, continue validating the rest of the response and avoid a punctuation retry. |
| Invalid JSON, duplicate keys, missing or extra keys, wrong identities or revisions, missing, duplicate or unknown field IDs | Block the plan. Preserve one bounded repair for recognized structural errors. |
| Unknown route, multiple IDs on a non-question, non-null question on a non-question route | Block. Grouping is permitted only for an actual request that covers all linked fields. |
| Non-string, blank, punctuation-only, multiline or overlong text | Block. Require a Unicode letter or number. Include Unicode line separators in the check. Preserve limits of 400 UTF-16 code units for a plan question and 240 for the public demo. |
| Bad source inventory or unexpected parser failure | Stop without asking the model to repair an internal problem. |
| Redundancy, unnecessary details, commitments, third-party information, relevance and evidence scope | Review the wording separately. Withhold any unsuitable request. Grouped requests must pass for every component. |

The [planner](../../../../tools/application-training/clarify/plan.ts) and [public demo](../../../../tools/application-training/agents/README.md) share the [wording rules](../../../../tools/application-training/clarify/wording.ts). The new planner returns `review` or `invalid`. Neither grants permission. Evidence access still depends on exact wording, recipient, purpose, topic and revisions. No changes were made to the application, candidate or decision schemas, simulator, evidence checks or shipped plugin.

## Paired results

Two passes used the same six archived development forms, original instructions and visible profiles. Every first response from a fresh `gpt-6-luna` session at medium reasoning went through both validators. Each pass has 72 open field occurrences. The two passes repeat the same cases.

| Pass | Previous first | Revised first | Revised after repair | Field occurrences reaching review, previous → revised first |
|---|---:|---:|---:|---:|
| A | 2/6 | 4/6 | 6/6 | 18 → 44 |
| B | 3/6 | 5/6 | 5/6 | 38 → 64 |
| **Total** | **5/12** | **9/12** | **11/12** | **56 → 108** |

On D03 and D05 in both passes a punctuation issue previously blocked the entire plan. Those four drafts contained 52 field occurrences, 40 without a punctuation warning. The 12 warnings comprised eight questions with text after the mark and four with multiple marks. None lacked a question mark. No previously accepted response regressed. The stricter treatment of symbol-only text and Unicode line breaks affected none of these results.

The remaining first-attempt failures involved top-level keys twice and grouping non-question controls once. D01 in pass B failed on top-level keys first. Its repair then grouped non-question controls. The revised process made three repair calls. The old validator ran as a check on the same first responses, with no separate repairs. There is no measured comparison of final repair rates between validators.

## Wording review

Two independent readers agreed on all 12 flagged questions. They checked only flagged wording against visible context and the frozen topic policy.

| Disposition | Occurrences | Reason |
|---|---:|---|
| Suitable for further eligibility checks | 2 | A/D05-015 and B/D03-013 sought relevant pay information. The additional text supplied context or clarified units. |
| Withhold | 4 | D03-016 and D05-018 in both passes requested another person's identity or relationship alongside referral status. |
| Withhold | 6 | A/D05-009 through D05-014 requested unnecessary employer and timeline details alongside occupational experience. |

A plan can now retain useful surrounding work while a reviewer withholds a single request. The other 40 field occurrences from these four plans have no semantic verdict in this comparison. The reviewer records and flagged field counts are verified separately from the public CSV, which counts warnings per question. No request was dispatched, no hidden candidate reply was retrieved, no profiles changed and all six holdouts stayed sealed.

## Verification

The [paired comparison](../../../../tools/application-training/clarify/compare-validation.ts) ran at `31c08545`. It preserved the [original validator](../../../../tools/application-training/clarify/propose.ts) and previous experiment locks. After collection, the audit added replay of both verdicts for retained plans, verification of the exact review file and a stop on unexpected parser errors. None of the recorded failures was a parser error. Rejected raw text was discarded. It cannot be reconstructed from a digest.

- Input lock `2d600e20d385f97f8da9ceb8da71fc632a9a5377f6223dccf89473582e7544d1`
- Results lock `499f6f5c14f2eed7af936e0a636801ce6ccdfad35ee0d3bde42e386ede7e520b`

Run the checks below to verify the public comparison and, on the original host, the private receipt without new Luna sessions. The full focused run passed 164 tests. TypeScript compilation, scoped lint, source size, schema checks and links passed. The affected suite remains red on the native push receipt test. The same unexpected environment-change message reproduced on clean `origin/main` at `a9848989`.

```sh
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir .qa-private/phase43-check
node --test .qa-private/phase43-check/tools/application-training/clarify/plan.test.js .qa-private/phase43-check/tools/application-training/agents/demo.test.js
```

**Next decision.** Keep the prompt and schemas fixed. Evaluate all questions with the revised validator and the existing independent review, then measure sufficient evidence against the ten frozen opportunities. Report withheld questions, failed plans and user effort separately. Phase 5 remains on hold.
