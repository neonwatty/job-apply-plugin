# Implement extraction and matching

[Contracts](README.md) · [Application plan](application-plan.md) · [Candidate plan](candidate-plan.md) · [Matcher plan](matcher-plan.md) · [Living checklist](#living-checklist)

**Approved offline pilot.** Build and measure the three components offline in plain TypeScript. The first proof is a function that computes the [six expected decisions](decisions.example.json) from the example inputs. The main experiment asks how many required answers survive when agents extract both inputs from original evidence.

| Work | Owner delivers | Acceptance evidence |
|---|---|---|
| 0 · Common inputs | Shared validation, private evidence manifest, frozen references | Same contract versions, independent scoring key, reproducible local build |
| A · [Application](application-plan.md) | Agent skill and form validator | Every control, requirement, option sample and governing instruction accounted for |
| B · [Candidate](candidate-plan.md) | Agent skill, proposal validator and review step | Every asserted value supported, missing evidence explicit, corrections preserved |
| C · [Matching](matcher-plan.md) | Pure matcher and batch checks | Six exact decisions, deterministic outputs, no unsupported answers |
| D · Comparison | Four runs and an independent discrepancy review | Coverage, mistakes, unanswered requirements and complete forms by input pair |

```mermaid
flowchart TD
    S[Freeze v0.1 interfaces] --> A[Application skill and validation]
    S --> B[Candidate skill and review]
    S --> C[Matcher on public inputs]
    S --> R[Independent reference review]
    C --> P{Six exact decisions?}
    P -->|No| C
    P -->|Yes| J[Compare four input pairs]
    A --> J
    B --> J
    R -->|Freeze before blind runs| J
    J --> Q[Audit disagreements and count complete forms]
    Q --> H[Review before expanding]
```

## 0 · Shared work

One coordinator owns the shared files. Start three fresh implementation workers on the published examples once the shared handoffs compile. A separate reviewer prepares the scoring key without seeing predictions. Keep all six holdouts sealed.

**Location.** All assigned `allowed_files` below and in A–C are relative to a new `tools/application-training/` directory. The [root build](../../../../tools/build-runtime.mjs) emits `src/` into the shipped runtime. Keep these development tools, two explicitly invoked skill drafts and the existing development dependency Ajv outside that build. Use no new service, framework or database.

The coordinator’s assigned `allowed_files` are `tsconfig.json`, `contracts.ts`, `validation.ts`, `validation.test.ts`, `replay.ts`, `replay.test.ts`. The coordinator alone updates these plans, diagrams and the public aggregate report. Workers return their changes, focused test results, open questions and blockers. Preserve other workers’ changes. Keep each source and test file under 500 lines.

- [x] In the new study directory, extend the root TypeScript configuration with `rootDir` set to `../..`, `include` set to `["**/*.ts"]` and `noEmit: true` by default. Require explicit temporary output for tests.
- [x] Define shared types for the [dispatch protocol](README.md#shared-handoff), form, candidate draft, reviewed snapshot, [matcher context](matcher.md#pinned-inputs) and decisions. Keep draft and reviewed inputs distinct even though their JSON Schema is identical. Keep the published schemas authoritative and check parity with the 71 fields, 26 context codes and 14 topics.
- [x] Implement a strict JSON reader using [`parsePointDocument`](../../../../src/contracts/raw-json/point-parser-core.ts) with a local builder. Reject duplicate decoded object keys, nonfinite numbers, trailing data and wrong roots. Compile the three schemas with the existing [Ajv settings](check.mjs) without coercion. Return a typed value or a path, rule and evidence pointer. Leave the example-specific assertions in the checker.
- [x] Bind each operation to its authorized materials, expected revisions or absence, target ID, source locators, recipient, task and instruction version. Route invalid output to the same skill with its previous result and failing rule. Limit each input to two repairs. Stop earlier on the same error at the same path with unchanged evidence. Reject late, duplicate or stale results. A valid unknown needs no repair. Repairs can use only deterministic contract failures and the supplied evidence manifest. Keep reference comparisons, independent source-review findings and other workers’ outputs out of every repair.
- [x] Keep operation state in memory for one offline run. Reject late replies after interruption. Preserve the previous attempt record and repair count when resuming the same logical input. Do not claim cross-session durability. Store any necessary private evidence and scores only under an ignored `.qa-private/` run directory. Keep raw material, values and locators out of shared logs, Git and the live inventory.

### Handoffs to freeze before parallel coding

The coordinator defines these types and shared constants in `contracts.ts`. They describe controller inputs and results. Keep the published JSON bodies unchanged.

| Boundary | Minimum agreed interface |
|---|---|
| Evidence | Common `source`, `revision`, `locator`. Views add step, order, capture state, modality, region, observed row and verified trigger references when available. Candidate sources add kind, date, passage or answer location and origin. Keep the evidence manifest separate from any reference inventory. |
| Validation | `accepted(value, coverageIssues)`, `repair(issue)`, or `blocked(reason)`. A readable partial form can carry unresolved details. Lost expected views prevent a whole-form claim. An empty or exhausted result blocks. A stale operation must be reconciled before fresh work. |
| Review | Bind to draft ID and revision, exact draft content, profile ID, base revision or expected absence, selected changes, source revisions and use scope. Keep retention approval separate. Only a validated, reviewed snapshot can be passed to C. |
| Matching | `match(form, reviewedProfile, context)` returns the ordered decision body. Fix the [widget and transform rules](matcher.md#format-a-settled-result), [scope spellings](README.md#shared-scope) and date keys once for A and C. For the pilot allow month or year on dated `edu_start`, `edu_end`, `job_start` and `job_end`, plus year only on `high_grad`. Reject invented precision. Defer other conversions. |
| Scoring | The coordinator stores a separate evidence alignment for each input revision. Pair control occurrences by step, region, group and order, options by their observed control, label and position, facts and records by source, scope and episode. Allow explicit unmatched and disputed entries. Have the independent reviewer resolve ties. Never send this alignment to a skill or matcher. |

Shared code never imports worker modules. The coordinator’s `replay.ts` calls the three public interfaces. C can use the reviewed public inputs directly while A and B develop their validators. The shared definitions and a compile check of all three signatures are the prerequisite to splitting work.

**Shared setup is done when** the contracts compile, the example objects validate, the checker passes unchanged and the new tests independently reject malformed input, a repeated failure, an exhausted repair budget and a stale or replayed operation. The public CLI, Store, browser and installed skills remain unchanged.

## Freeze the comparison

Use the [original six development forms](../application-collection/schema-01/interfaces-01/README.md#comparison-design) with their [documented limitations](../application-collection/schema-01/shared-vocabulary-audit.md#proposed-next-checks). Do not discover cases by walking the dataset.

| Candidate | Allowed forms | Observed controls | Always required |
|---|---|---:|---:|
| Early nursing · s01 | D01, D31 | 57 | 29 |
| Mid-career software · s02 | D02, D03 | 31 | 23 |
| Senior retail · s25 | D04, D05 | 56 | 21 |
| **Total** | **6** | **144** | **73** |

- [x] Resolve the six ordered view sets and three original fictional résumé sources by explicit IDs. Freeze their revisions, source dates and evidence order. Reuse the same candidate revision at both employers. Keep extra answers, selected attachments and later evidence out of this comparison. If evidence is unavailable, record the affected case as blocked and preserve its denominator.
- [x] Independently translate the reviewed inventories and profiles to v0.1. Verify labels, section rules, row semantics, late validation, dates and scope against original evidence. Document differences from older inventories before freezing. Freeze expected actions, reasons, missing keys, allowed values or file references, decisive citations and scoring categories before any blind run. Keep corrections to the reference versioned and rescore all conditions together.
- [x] Use separate fresh agent contexts for each form and each résumé. Distribute only the applicable skill instructions, schema, shared spelling rules and that case’s evidence. Prevent access to other inputs, examples, expected outputs, reviewer notes and previous predictions. Record prompt, code and evidence revisions. Mark missing model or reasoning metadata explicitly.
- [x] Grant full offline use of relevant reviewed facts. Derive currency, record bindings and holds independently of expected answers. Use equivalent context rules across all conditions, resolving IDs against the actual input. Owner decisions and assistance restrictions retain their meaning.

## D · Integration and measurement

Run the **same matcher** on four combinations. RR is the comparison baseline. Score RR and every other condition against the independently frozen key. Reuse the exact same extraction for each comparison where it appears. Keep first attempts and accepted repairs distinguishable. Record rejected and unresolved outputs.

| Run | Form | Profile | What comparison isolates |
|---|---|---|---|
| RR | Reviewed | Reviewed | Matcher and contract limitations |
| ER | Extracted | Reviewed | Form extraction losses or gains against RR |
| RE | Reviewed | Extracted, reviewed for use | Candidate extraction losses or gains against RR |
| EE | Extracted | Extracted, reviewed for use | Combined outcome, including interacting failures |

- [x] For each run, score against the frozen control inventory using step, occurrence and source evidence. An omitted control is a miss. An invented control is an extra error. Match repeated labels individually. Resolve local fact and option IDs through their cited records before comparison. Compare action, reason, requested keys, decisive evidence and payload. Renaming IDs consistently must preserve credit. Swapping option meanings must lose it. Score raw extraction separately so review cannot conceal mistakes.
- [x] A failed extraction or invalid batch blocks only dependent form and condition pairs. Keep their requirements in the denominator, award zero supported answers and zero completions, and report blocked pairs separately from wrong actions. Test a failed résumé at both employers. RE and EE must block there while RR and ER still run.
- [x] Report supported answers, unsupported answers, wrong actions, avoidable questions, inspection, deferral, skips and remaining required controls. Each supported answer must match the evidence, scope, exact value or option, and supported control format. A correct clarification earns action credit only.
- [x] Show counts and denominators for core, other shared, specialist, transferable and application-specific controls. Break out nursing, software and retail separately. Mark an empty category as untested. Show the 63 optional and eight required-within-optional-row controls separately. Count a form complete only when every always-required and observed active conditional requirement has a supported answer and no unresolved coverage blocker.
- [x] A fresh reviewer checks every unsupported answer, disagreement, regression and changed complete-form result against the sources. Reconcile counts by occurrence. Publish aggregate results with causes, including observed evidence missing, extraction, review, matching or a limitation in v0.1. Never infer live fill, verification or submission success from offline coverage.

**Decision rule.** The [earlier résumé-only study](../application-collection/schema-01/interfaces-01/README.md#c--matching-and-next-actions) reported 13/73 supported answers, 13/42 core and 0/6 complete forms. Use this as a historical comparison only. Block expansion for any unsupported answer, invented choice, missed owner restriction, unexplained required-control loss or failed contract check. Explicitly review any loss against the earlier 13, including changes to the reference or supported formats. If a gate fails, isolate the responsible component, make one change and replay all four conditions. Keep the original scores and label reruns after feedback as development results. A single extraction per source measures this pilot only. Repeatability and generalization need separate evidence.

## Verification commands

Run from the repository root. Keep output inside the repository so Node resolves the existing development dependencies.

```sh
set -e
node docs/goal-contracts/application-training/implementation-contracts/check.mjs
mkdir -p .qa-private
out=$(mktemp -d .qa-private/study-build.XXXXXX)
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir "$out"
node --test "$out"/tools/application-training/*.test.js
# To reproduce the development scores with the private study manifest
node "$out"/tools/application-training/replay.js .qa-private/contract-pilot-01/blind.json > "$out"/scores.json
npm run check:size
npm run test:affected -- --base origin/main
```

Resolve JSON and CSV inputs relative to the repository root. The compiler emits code only. Run the focused build and tests explicitly because the [test matrix](../../../../config/test-matrix.json) does not select study TypeScript under tools. Use a fresh build directory per run and remove only that generated directory after collecting results. Fast tests use the published example and focused mutations. Real development inputs remain local. The coordinator uses the compiled `replay.js` with an explicit private run manifest to score RR, ER, RE and EE. The manifest must enumerate allowed case IDs, frozen references, per-condition inputs, evidence alignments, approval records, version pins and recorded failures. A replay of archived outputs must reproduce the same per-control scores without calling an agent.

## Plan review

Two independent reviewers closed their findings on shared types, menu precedence, scoring independence, evidence alignment, repairs and blocked cases. A temporary checkout compiled and ran a Node test against the existing JSON parser and Ajv using the proposed isolated TypeScript layout. That check covers build feasibility only. The [pilot log](pilot-01.md) tracks implementation separately.

The repository's affected suite remains red. The native push receipt test at `tests_js/native_hooks.test.mjs:271` reported a changed environment where the test expected an invalid receipt. The same failure reproduced on clean `origin/main` at `a9848989`.

## Living checklist

- [x] Freeze the three implementation contracts and the public example.
- [x] Independently review the implementation plans and verify the build approach.
- [x] 0 · Freeze shared interfaces and the independent development key.
- [x] A · Implement and measure form extraction.
- [x] B · Implement and measure candidate extraction and review.
- [x] C · Compute and verify the six decisions, then match reviewed development inputs.
- [x] D · Compare all four conditions, reconcile every regression and publish the results.
- [x] Measure [revised extraction and proactive questions](pilot-02.md) on the same six development forms.
- [ ] Review before expanding to additional development forms or product integration.

**Separate later decision.** Promotion would require durable operation handling, Store revision checks, installed skill and Companion integration, and `npm run test:release`. This plan leaves the existing product, live campaigns, browser actions, delivery and six holdouts untouched.
