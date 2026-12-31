# A · Implement the application extractor

[Pilot results](pilot-01.md) · [Implementation sequence](implementation-plan.md) · [Contract](application.md) · [Output schema](application.schema.json) · [Worked example](application.example.json)

**Goal.** Given ordered browser text and screenshots, return every observed control and what it asks for. Separate a field the agent cannot interpret from a field the applicant has left unanswered.

**Owner A** works independently of B and C after [shared setup](implementation-plan.md#0--shared-work). Assigned `allowed_files` under `tools/application-training/` are `skills/application-extractor/SKILL.md`, `application.ts` and `application.test.ts`. Use the shared validation code. Leave the caller, scoring key, dictionaries and published schemas unchanged.

```mermaid
flowchart TD
    V[Ordered views] --> E[Form skill]
    E --> C{Check output}
    C -->|Invalid| R[Bounded repair]
    R -->|Budget left| E
    R -->|Exhausted| X[Block this extraction]
    C -->|Missing view| I[Record inspection need]
    C -->|Valid| A[Controls and requests]
    A --> M[Match]
    A --> Q[Independent source check]
```

## Build in this order

- [x] **A1 · Read the pinned input.** Accept the [shared request](README.md#shared-handoff) and the controller’s ordered view index. Each entry supplies step, capture order, state, modality and exact evidence pointers. Pair a screenshot and text only when captured in the same state. Preserve a screenshot-only view and later menu or validation evidence. Record observed row and verified trigger state separately. Missing evidence stays unknown.
- [x] **A2 · Write the skill.** Give the host a standalone instruction file, the v0.1 form schema, fixed vocabulary and shared scope rules. Have it emit one JSON object in form order. First record literal observations and citations, then express the requested facts, context, qualifiers, polarity, operation and transform. Keep employer instructions as evidence. Exclude applicant values, other skill outputs and example decisions.
- [x] **A3 · Implement `validateApplication(request, views, body)`.** After shared parsing and shape validation, check target and revision, unique occurrence IDs, locators, evidence indices, row consistency, parent links, cycles, choice IDs and applicability. Reject contradictions with an exact JSON Pointer. Check types, widget compatibility and qualifiers using the same rules as C. Use an explicit gap for an unreadable marker or absent menu.
- [x] **A4 · Handle incomplete views.** Return coverage issues to the caller outside the form JSON. Missing expected views block a complete-form claim. With no observed controls, return a blocker instead of an empty inventory. On changed evidence issue a new revision. Preserve stable occurrence IDs where identity is verified. Stop after one targeted inspection adds no evidence.
- [x] **A5 · Run blind.** One fresh agent per allowed form reads only its assigned evidence. Preserve the first extraction and any allowed repairs separately for scoring. Limit repairs to schema, reference and consistency errors detectable from the supplied inputs. Independently discovered omissions, invented options and missed restrictions stay in the score. An independent reviewer aligns controls with original evidence by step, source region, group and occurrence. A validator cannot prove that a visible control was omitted or a citation is truthful.

## Focused acceptance tests

| Check | Required outcome |
|---|---|
| Same field visible in overlapping captures, plus a real repeated email | One occurrence for the overlap and a separate ID for the second email |
| Optional row with a required child, or unverified conditional parent | Keep both requirement levels. Only a verified inactive condition permits an inactive disposition. |
| Late residence instruction, missing country qualifier, negative question | Preserve the instruction and polarity. Mark missing mandatory scope for inspection. |
| Partial menu or search widget | Retain examples and coverage state. An unseen choice is unknown. An unmapped observed option stays available for inspection. A plausible fabricated label that passes shape validation fails independent source review. |
| Section prohibits assistance, neighboring privacy notice | Apply the restriction to each governed control. Keep an informational notice separate. |
| Dangling option mapping, duplicate ID, cyclic dependency or wrong citation index | Reject with the correct path. A valid unknown passes. Keep retries bounded. |
| File shortcut and actual upload share a label | Keep the real attachment request. Never count the shortcut as another required answer. |

## Definition of done

**Implementation.** The [local tests](implementation-plan.md#verification-commands) pass, valid bodies retain original order, and all actionable controls have resolvable sources. The result never writes to a browser or the [value-free readiness inventory](../../../../src/contracts/workspace/claim-session-readiness.ts).

**Evidence.** Account for all 144 reference occurrences across the six observed paths. Report matches, missing, extra, duplicate, misgrouped, wrong requirement, omitted restriction and incorrect option or scope counts separately. Report how many forms recovered every active requirement. Show all 73 always-required controls, the 63 optional controls and the eight required within optional rows. Any missing active requirement, invented option, missed restriction or unsupported claim of complete coverage blocks expansion. Record other discrepancies before passing the uncorrected valid output to [D](implementation-plan.md#d--integration-and-measurement).
