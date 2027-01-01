# Extractor and matcher contracts

[Implementation plans](implementation-plan.md) · [Workflow](../job-apply-state-machine.md) · [System map](../job-apply-system.md) · [Evaluation](../README.md) · [Living checklist](#living-checklist)

**Offline v0.1 interfaces for plain TypeScript.** Two agent skills turn evidence into structured records. The original path uses a pure function to decide what can be answered. [Experiment 05](pilot-05.md) tests an agent making those decisions from the same structured records and additional source context. The controller handles validation, repairs, questions, permissions and browser actions. One host session can run both skills.

| Boundary | What the consumer receives | Review the format |
|---|---|---|
| [Application extractor](application.md) | One ordered entry per observed control. Literal observations stay separate from the requested keys, conditions and scope. | [Schema](application.schema.json) · [Example](application.example.json) |
| [Candidate extractor](candidate.md) | Proposed facts with evidence. Only the reviewed snapshot goes to the matcher. | [Existing schema](../application-collection/schema-01/candidate.schema.json) · [Proposal](candidate.proposal.example.json) · [Reviewed](candidate.example.json) |
| [Agent-only experiment](pilot-05.md) | One proposal per control, checked for structure and references before independent scoring. | [Instructions](../../../../tools/application-training/skills/agent-matcher/SKILL.md) · [Validator](../../../../tools/application-training/agent-validation.ts) · [Comparison](pilot-05.csv) |
| [Deterministic matcher](matcher.md) | One decision per control, in the same order, with reason and supporting references. | [Context](context.example.json) · [Schema](decisions.schema.json) · [Expected decisions](decisions.example.json) |

```mermaid
flowchart TD
    V[Ordered form views] --> A[Application skill]
    S[Candidate sources] --> C[Candidate skill]
    A --> F{Validate form}
    C --> P{Validate proposal}
    F -->|Repair| A
    P -->|Repair| C
    P -->|Valid| R[Applicant review]
    F -->|Valid| M[Pure TypeScript match]
    R -->|Approved snapshot| M
    X[Fixed context] --> M
    M --> D[Validate one decision per control]
    F -.->|Experiment 05| E[Agent matching]
    R -.->|Approved snapshot and evidence| E
    E --> S[Check structure and citations]
    S -->|Repair| E
    S -->|Valid| Z[Independent offline scoring]
    D --> T[Controller routes next action]
    F -.->|Exhausted| B[Record blocker]
    P -.->|Exhausted| B
```

## Shared handoff

The controller supplies the exact output schema, [field dictionary](../application-collection/schema-01/fields.csv), [context codes](../application-collection/schema-01/contexts.csv) and [role topics](../application-collection/schema-01/phase-04-5/topics.csv). Keep the reviewed vocabulary fixed. Only the application skill sees employer views. Only the candidate skill sees source material for the authorized extraction. For blind evaluation, give each skill a fresh context containing its instructions, shared spelling rules and own evidence only. Keep examples, answer keys, other extractions and review notes out of both initial and repair prompts. Derive record bindings, freshness and permissions independently of expected decisions.

The following types describe the controller boundary. Resolve opaque references only inside the authorized task. The skill returns one JSON body. The host attaches its operation ID before validation.

```ts
type Evidence = { source: string, revision: number, locator: string }
type Target =
  | { kind: 'application', form_id: string, revision: number }
  | { kind: 'candidate', profile_id: string, revision: number, base_revision: number | null }

type Issue = {
  path: string
  rule: 'syntax' | 'schema' | 'identity' | 'reference' | 'consistency'
  expected: string
  evidence: readonly Evidence[]
}

type ExtractionRequest = {
  version: '0.1'
  operation_id: string
  target: Target
  sources: readonly Evidence[]
  repair?: { previous_output_ref: string, issue: Issue }
}

type ExtractionReturn = { operation_id: string, body: string }
```

- **Dispatch.** Require nonblank IDs and locators, positive integer revisions and a nonempty, ordered manifest of evidence. The target revision is assigned by the controller. A null base means the candidate profile must still be absent. Bind the operation to the exact source revisions, recipient, task, permitted use, schema, instruction version and expected Store revisions. Reject duplicate, unrecognized or expired operations before using the body.
- **Validation.** Parse one JSON object, reject duplicate property names, validate the target schema and check references and cross-record rules. Check identity and revision against the request. A structurally valid extraction may still misinterpret a question or miss evidence. Review fidelity against the originals independently.
- **Repair.** Return the first failing JSON Pointer, rule, expected constraint, previous output and relevant evidence to the same skill. A syntax error uses the root pointer. For example, a bad required state at `/controls/0/observation/required` should name the allowed values and cite the original view. Accept a valid unknown when the evidence is unclear. Limit repairs to two per logical input and stop earlier on a repeated error at the same path with unchanged evidence.
- **Commit.** Recheck revisions and authority when consuming a result. Consume once and reserve the next operation atomically. Every repair has a new operation ID. The controller retains the budget across turns. Drift invalidates the result and leads to [reconciliation](../job-apply-state-machine.md#2-extract-and-validate). Keep private bodies out of operational logs and the live browser inventory.
- **Match.** Validate the entire decision set before routing. A missing control, impossible answer, stale input or invalid result blocks the batch. Recompute from current validated inputs on drift. A deterministic contract violation is an implementation error. Repeating the same calculation or asking the applicant cannot repair it.

## Shared scope

Both skills receive the same spelling rules **before** extraction. Use them only where the cited source establishes the meaning. The matcher compares the resulting strings exactly. Keep original wording available through citations.

| Supported meaning | `scope.purpose` | Horizon per key |
|---|---|---|
| Application email or contact phone | `Application contact` | Omit |
| Country, place or address of current residence | `Current residence` | Omit |
| Employer sponsorship | `Employment sponsorship` | `sponsor_now` → `now`, `sponsor_future` → `future` |
| Work authorization | `Work authorization` | `work_auth` → `now`, `work_auth_future` → `future` |
| Portfolio | `Portfolio` | Omit |
| Other unqualified field with exactly its dictionary meaning | Literal `family` code from the dictionary | Omit unless required below |

For a distinct purpose or condition, use the same predeclared term only when independently supported. Without one, preserve the distinction for review. Never map mailing address to current residence, expand an employer to affiliates or drop a limiting condition to force equality. Use the same pinned employer spelling and jurisdiction code for independently identified entities, for example `Demo` and `US`. A spelling table permits normalization only. It supplies no evidence about applicability. An existing noncanonical scope must be reconciled before declaring a fact missing.

The [candidate schema](../application-collection/schema-01/candidate.schema.json) requires jurisdiction, employer and horizon for both sponsorship keys, both authorization keys, `renewal`, `transfer`, `employment_visa`, `immigration_status`, `proof` and `visa_details`. Require all three on the corresponding form operands too. Use `now` or `future` when explicit. Retain narrower time limits as conditions. A missing form qualifier needs a cited unresolved qualifier and a `scope` gap. Inspect the form before considering a candidate question. A missing candidate qualifier cannot support a proposed value. Preserve the uncertainty for review.

## Walk the example

The fictional form and reviewed profile are both at revision 1. The evaluation grants access to all three fixture facts. The date is fixed at 2026-12-29. This example exercises all five actions.

| Observed control | Expected action | Why |
|---|---|---|
| Email and repeat email | `answer` twice | One confirmed fact supports two separate controls. Each still needs its own browser verification. |
| Sponsorship now or later | `ask` | A current no leaves the future open. Ask only for the missing horizon. |
| Country of residence | `inspect` | The country is known. The sampled menu omits the corresponding option. |
| Attestation | `defer` | The applicant must personally decide. |
| Optional portfolio | `skip` | No portfolio fact was supplied. Record the optional gap. |

An answer is a proposal. A controller must still authorize, fill and verify it. A clarification can resolve one application without becoming a profile update. See the [feedback and recovery loops](../job-apply-state-machine.md#4-resolve-a-gap).

## Verification

Run `node docs/goal-contracts/application-training/implementation-contracts/check.mjs` from the repository root with the existing development dependencies. The [offline check](check.mjs) validates all four example bodies against three schemas, compares vocabulary keys, checks the fixed context, review and source references, and reconciles the six expected decisions with the inputs. It rejects 21 malformed or contradictory variants.

**Repository checks.** The pilot includes focused TypeScript tests and diagram checks in light and dark themes. The affected suite remains red. The native push test at `tests_js/native_hooks.test.mjs:271` expected an invalid receipt and received a changed-environment result. The same failure reproduced on clean `origin/main` at `a9848989`.

**Development pilot.** See the [comparison and checklist](pilot-01.md) for observed results. The offline [form skill](../../../../tools/application-training/skills/application-extractor/SKILL.md) and [candidate skill](../../../../tools/application-training/skills/candidate-extractor/SKILL.md) return separately validated records. [Candidate review](../../../../tools/application-training/review.ts) precedes [matching](../../../../tools/application-training/matcher.ts). The [replay tool](../../../../tools/application-training/replay.ts) scores each stage against a frozen reference. No installed workflow uses these tools.

## Living checklist

- [x] Freeze the v0.1 field, context and role vocabulary. Reserve the six holdouts.
- [x] Assign three independent authors a common fictional example and separate file ownership.
- [x] Define application evidence, control occurrences, requests and validation.
- [x] Define candidate evidence, proposals, owner review and update rules.
- [x] Define deterministic decisions, their precedence and the reason for each action.
- [x] Cross-check all three contracts, including invalid handoffs, and verify the Mermaid views.
- [x] Close independent review findings on shared scope, related records, one-use replies, supported widgets and isolated evaluation inputs.
- [x] Follow the [implementation checklist](implementation-plan.md#living-checklist) to build and measure the three components on development data.
