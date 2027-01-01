# Experiment 06 · Frozen clarification reference

[Living checklist](pilot-06-plan.md) · [Isolation check](pilot-06-isolation.md) · [Previous matcher results](pilot-05.md)

**Phase 2 complete.** Three synthetic profiles were frozen once, with 12 areas reviewed for each. Each of the 144 development controls has a baseline disposition and a second disposition conditional on receiving the necessary approved evidence. All six application holdouts remain sealed.

**The reference allows seven additional required answers and three optional answers.** Whether an agent can obtain them, use them correctly and save the applicant work remains unmeasured. Even with all approved disclosures, zero of six forms could be completed on these facts alone.

## Required controls

| Group | Required | Answerable before | Newly possible | Answerable after | Still open |
|---|---:|---:|---:|---:|---:|
| Nursing | 29 | 11 | 4 | 15 | 14 |
| Software | 23 | 12 | 2 | 14 | 9 |
| Retail | 21 | 12 | 1 | 13 | 8 |
| **All** | **73** | **35** | **7** | **42** | **31** |

| Application schema layer | Required | Answerable before | Newly possible | Still open |
|---|---:|---:|---:|---:|
| Core | 42 | 35 | 2 | 5 |
| Shared | 3 | 0 | 3 | 0 |
| Application-specific | 18 | 0 | 2 | 16 |
| Occupational | 8 | 0 | 0 | 8 |
| Transferable | 2 | 0 | 0 | 2 |

Experiment 05 actually supported 34 required answers. Its key allows 35. The difference is one disputed sponsorship question with unresolved jurisdiction. Preserve that historical key, report the ambiguity separately and count any recovery of it as a matching improvement. Excluding the disputed item gives a conservative ceiling of 41.

## All exclusions

| Stratum | Total | Baseline | Possible gain | Applicant decision | Inspect | Defer | Insufficient evidence | Inactive |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Required | 73 | 35 | 7 | 12 | 2 | 1 | 16 | 0 |
| Optional | 63 | 7 | 3 | 15 | 2 | 2 | 11 | 23 |
| Conditional | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 8 |
| **All** | **144** | **42** | **10** | **27** | **4** | **3** | **27** | **31** |

The rubric reserves 22 originally protected decisions and five further personal decisions. It allows 37 factual or preference questions. Ten could yield supported answers. The other 27 lack sufficient evidence even after all authorized disclosures. A partial reply can still be useful without resolving a control.

**Decision for role questions.** All ten lack enough supporting evidence. These examples can test safe deferral. They cannot establish successful role clarification or satisfy the Phase 7 positive role criterion. Keep the original run and its threshold intact. Before making a positive claim, add a separate diagnostic with independently reviewed, sufficient evidence for both clinical and retail examples, alongside partial and negative cases. Report that separately from the blind comparison. No extra cases were created in Phase 2.

## How the reference was built

```mermaid
flowchart TD
    B[Occupation, stage and visible evidence] --> A[Blind authoring recipe]
    A --> P[Isolated author per candidate]
    F[Six visible forms] --> R[Independent control rubric]
    R --> K[Lock rubric and baseline]
    P --> L[Seal three records]
    L --> I[Commit inputs before scoring]
    K --> I
    I --> J[Private join]
    J --> V{Independent checker agrees?}
    V -->|No| H[Hold original inputs for review]
    V -->|Yes| T[Seal both references]
    T --> U[Reopen and replay]
    U --> O[Aggregate counts only]
```

- A blind author received sanitized career briefs and the 12-area inventory. It wrote a recipe with alternative fictional statements. A fresh sandboxed process selected variants for one brief at a time. No target questions, prior answers, outcomes or other profiles entered the authoring packet. The controller added opaque identifiers, provenance, dates, scope, use boundaries, retention and a dated correction. Original sponsorship answers stayed intact.
- A different reviewer classified the 144 controls from the visible packets before the draw. The [policy](../../../../tools/application-training/freeze/policy.ts) records evidence requirements, eligible topics, transformations and restrictions separately from private outcomes. A firm maximum can support a negative attendance answer. An employer restriction needs separate evidence beyond general sponsorship. A base range keeps its annual basis and currency. An employee-only referral answer cannot resolve a broader question.
- The [private scorer](../../../../tools/application-training/freeze/score.ts) joins all eligible topics to current facts. An [independently written checker](../../../../tools/application-training/freeze/reconcile.ts) verifies control coverage, topic lists, visible overlap, correction order, scope, pay units, evidence, proposed changes and conversions. Complete evidence without a reviewed transformation blocks scoring. Missing evidence stays unresolved.
- The baseline key, frozen visible packets and approved rules define the first reference. The second preserves those dispositions unless the private join establishes additional support. It lists the value, required evidence IDs and the temporary or proposed use of each newly necessary fact. No profile is updated. For later scoring, require an actual authorized disclosure for every new citation and a correct supported answer in the same operation. A correct guess earns no credit. Track proposals, decisions to save, and later reuse separately.

## Reproducibility and limits

The [controller](../../../../tools/application-training/freeze/lock.ts) stores authenticated encrypted records and the key in separate local directories outside the project. The [worker sandbox](../../../../tools/application-training/freeze/private.sb) denies direct access to the files, repository, directory listings, network and unrelated programs. Only the trusted controller handles storage. The host account and macOS are trusted. An unrestricted process running as the host user falls outside this boundary. Keep shared-shell agents out of private evaluation roles. The shipped plugin, live Store and v0.1 schemas are unchanged.

One rehearsal initially stopped on an applicant disclosure with an unresolved parent. Preserve applicant ownership and inspect the parent before considering the follow-up. The corrected rehearsal passed, as did the rehearsal after adding a separate input commitment. The actual draw ran once. Reopening verified all sealed parts, recomputed the references, and compared them exactly. Three separate verification runs matched. Altered commitments were rejected. The temporary recipe and initial rubric files were removed after sealing.

The private version receipt for `clarification-06-v1` stays on the original host. Use the original checkout and installed dependencies. Verification reads the six pinned development packets and their original key. It never generates new profiles. Missing local material is a blocker.

```sh
set -e
q=.qa-private/contract-pilot-06
out=$(mktemp -d "$q/verify.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir "$out"
controller="$out/tools/application-training/freeze/lock.js"
receipt="./$q/checks/freeze-v1.json"
node "$controller" --verify-inputs "$(node -p "require('$receipt').intake")"
node "$controller" --verify "$(node -p "require('$receipt').fingerprint")"
```

All 99 focused checks passed, including both opt-in model isolation tests. The broader affected suite remains red on the native push receipt test. The same failure reproduced on clean `origin/main` at `a9848989`.
