# C · Implement the deterministic matcher

[Pilot results](pilot-01.md) · [Implementation sequence](implementation-plan.md) · [Contract](matcher.md) · [Decision schema](decisions.schema.json) · [Expected decisions](decisions.example.json)

**Goal.** Compute the next action for every control using validated inputs, without model calls, fuzzy ranking, browser access or writes. The first end-to-end check uses the published example. It can run while A and B build the extractors.

**Owner C** uses the [shared types](implementation-plan.md#0--shared-work). Assigned `allowed_files` under `tools/application-training/` are `matcher.ts`, `operands.ts`, `decisions.ts` and `matcher.test.ts`. Keep the [existing answer search](../../../../src/workspace-core/answer-match.ts) unchanged. Use the fixed v0.1 dictionary for exact lookup.

```mermaid
flowchart TD
    I[Validated form, profile and context] --> R[Resolve related records]
    R --> C{Next occurrence}
    C -->|Restriction or gap| D[Record disposition]
    C -->|Supported request| O[Resolve scoped operands]
    O -->|Unsettled| D
    O -->|Settled| F[Format or flag option issue]
    F --> D
    D -->|More| C
    D -->|Finished| V{Check whole batch}
    V -->|Valid| B[Return ordered decisions]
    V -->|Invalid| H[Reject whole batch]
```

## Build in this order

- [x] **C1 · Write the first failing test.** Load the [form](application.example.json), [reviewed profile](candidate.example.json) and [fixed context](context.example.json). Call `match(form, profile, context)`. Deep-compare its entire return value with the expected decisions in test code only. The function receives no expected actions or per-control permission hints.
- [x] **C2 · Validate inputs before matching.** The caller verifies operation, source, recipient and revision pins. Validate all five [context members](matcher.md#pinned-inputs), all IDs, record bindings, uncertainty holds and date. Validate related controls together. Contradictory explicit bindings invalidate input. Ambiguous identity in otherwise valid evidence requires review.
- [x] **C3 · Resolve one occurrence at a time.** Follow [first applicable rule](matcher.md#first-applicable-rule-per-occurrence). Preserve original order and repeats. Decide proven inactivity, owner restrictions, form gaps and unsupported requests before looking for missing candidate facts. No consent or eligibility inference.
- [x] **C4 · Resolve operands.** Match exact keys and equal normalized scope. Enforce the same record across related fields. Keep held, unavailable, conflicting, false, absent and unknown distinct. Implement `direct`, boolean `any` and `all`. Apply polarity once after combining operands. Cite only decisive evidence on short circuits. Ask for missing keys in request order only if genuinely needed.
- [x] **C5 · Format supported results.** Use the [widget table](matcher.md#format-a-settled-result). Propose exact text, observed option ID or pinned artifact ID and revision. Use the coordinator’s [fixed date keys](implementation-plan.md#handoffs-to-freeze-before-parallel-coding) and require the requested precision. Treat a status or interval as unsupported. No composed transforms.
- [x] **C6 · Validate the batch.** Validate the schema, revisions, coverage, order, reason, citations, permitted payload, option membership and missing keys against the inputs. Reject the whole result on inconsistency. Avoid duplicating the decision algorithm in the validator. Keep a separate independently reviewed expected result for semantic tests.

## Focused acceptance tests

| Check | Required outcome |
|---|---|
| Six published controls | Two email answers, one future-only question, one menu inspection, one owner deferral and one optional skip, with exact IDs and citations |
| Sponsorship OR, then AND and negation | A single current no cannot settle OR. A true future answer settles it. Two negatives select no. For AND a single false suffices. Verify decisive citations and apply negation once. |
| Different employer, missing jurisdiction, held key | Never reuse across employers. Inspect missing form scope. Defer on unresolved refusal and propagate the hold across repeats. |
| Phone number on record A, dial code on record B | Defer both. No accidental cross-record answer. |
| Unseen menu with no other form gap | Resolve the fact first. Ask for a missing required fact, skip an optional missing fact and inspect an unseen menu once the fact is settled. |
| Sampled list, incomplete mapping, complete list | Missing sampled value needs inspection. An ambiguous mapping needs inspection. A complete list without a match defers. A unique exact observed option can be proposed. |
| Missing month, month dropdown, artifact with unknown size | Never invent a month or compose transforms. Select a pinned file and leave upload checks pending. |
| Immutable inputs, repeated computation and tampered batch | Identical ordered decisions with no mutation. Reject omitted controls, wrong order, foreign IDs, unsupported answers and stale revisions. |

## Definition of done

**Implementation.** All [focused tests](implementation-plan.md#verification-commands) pass. The six decisions match the fixture exactly. A reviewer can trace each result to the applicable rule and cited evidence. No check imports the expected decisions inside the matcher.

**Evidence.** First score the reviewed forms and reviewed profiles. Reconcile each wrong action or missed supported answer before attributing additional losses to either extractor. Preserve the identical matcher revision across [all four runs](implementation-plan.md#d--integration-and-measurement). Any unsupported answer, owner restriction violation, silent omission or nondeterminism blocks expansion. A valid deferral on an unsupported request remains an unanswered field.
