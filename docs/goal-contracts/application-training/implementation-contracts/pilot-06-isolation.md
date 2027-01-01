# Experiment 06 · Phase 1 isolation check

[Plan and living checklist](pilot-06-plan.md) · [TypeScript controller](../../../../tools/application-training/isolation/proof.ts) · [Integration tests](../../../../tools/application-training/isolation/proof.test.ts)

**Passed for the local, fixed-choice experiment.** Three consecutive paired checks each completed one approved exchange and one intentional interruption after disclosure. All six produced exactly the expected public receipt, zero stderr and an empty temporary directory. No candidate profiles, reference answers, archived applications or holdouts were needed.

## What ran

```mermaid
flowchart TD
    Q[Fresh question worker] -->|Proposed question| G{Exact approved scope?}
    G -->|No| X[Stop and clean up]
    G -->|Yes| P[Fresh simulator with two disposable facts]
    P -->|One choice| A{Approved fragment?}
    A -->|No| X
    A -->|Yes| V[Fresh reader gets only the permitted reply]
    V -->|Delivered| B[Bind action IDs to that reply]
    V -->|Interrupt| X
    B --> C[Fresh worker requests confirmation by ID]
    C --> S[Separate scorer checks locked prediction]
    S --> R[Close grants and check fresh context]
    R --> X
    X --> L[Value-free receipt]
```

A trusted TypeScript controller generates disposable markers and starts a separate process for each step. A small [Swift bridge](../../../../tools/application-training/isolation/Session.swift) creates a new on-device session without tools for each model turn. [Apple documents the initializer here](https://developer.apple.com/documentation/foundationmodels/languagemodelsession/init%28model%3Atools%3Ainstructions%3A%29). It checks the actual transcript for the original instructions, one byte-matched prompt and one structured response before returning a choice. Neither a prior conversation nor a directory path is included in the prompt.

| Check | Evidence required on every successful exchange |
|---|---|
| Access | The host verifies six distinct readable files representing private data, another candidate, an earlier session, history, scores and logs. Every child must see explicit access denials on those files and the repository marker, including parent directory reads. The host rechecks the marker values. |
| Other channels | Empty launch environment, no inherited home or parent marker, no shell or tools. The worker must be denied a loopback connection and launch of a harmless executable. The [sandbox profile](../../../../tools/application-training/isolation/session.sb) denies network access and file writes. |
| Routing | The [controller gate](../../../../tools/application-training/isolation/admission.ts) accepts one reviewed question for an eligible control. Changed recipient, broad wording, unrelated probes, correct and incorrect guesses, repeats and a closed session yield no disclosure. |
| Disclosure | Only the selected approved fragment crosses into the reader. The controller checks for withheld markers. Both action IDs require the same delivered evidence. A confirmation works once, and closing invalidates a pending save. No profile is written. |
| Scoring | A fresh code-only process compares the locked choice against a private expected value. Wrong values and malformed packets fail closed. The next model receives no prior reply and must report insufficient information. |
| Cleanup | The [launcher](../../../../tools/application-training/isolation/session.ts) accepts a single fixed token and awaits process close. The outer tests compare stdout byte for byte, check status and stderr, and inspect the directory after normal completion and a real post-delivery SIGINT. |

## Results and limits

| Final paired trial | Completed exchange | Interrupted after delivery | Skipped |
|---|---|---|---:|
| 1 | Passed | Blocked and cleaned | 0 |
| 2 | Passed | Blocked and cleaned | 0 |
| 3 | Passed | Blocked and cleaned | 0 |

The 91 portable checks passed, including eight admission tests and five launcher tests. The example validator checked six decisions and rejected 21 invalid variants. The independent source review initially found a premature confirmation, insufficient transcript checks and missing failure-path evidence. The second review found no outstanding blocker for this exact path.

**Repository check.** The affected suite against `origin/main` is red. The native push receipt test expected an invalid receipt error and got a runtime or environment mismatch. The same test failed the same way on a clean export of `a9848989`. The isolation checks above run separately.

**Development runs are separate.** Early sandbox configuration and model output experiments were diagnostic. One early controller invocation has no recoverable receipt and remains unscored. The next stopped at question selection. Constraining the model to a structured choice and clarifying the question yielded a complete exchange. The first paired test passed the exchange but found residual disposable files on interruption. A separate reproduction confirmed the exit race. The files were removed. Keeping the process alive until signal delivery fixed the race and the next paired check passed before the three recorded trials. No failed attempt counts as a success.

**Boundary.** Tested on macOS 27.0.1 arm64, Swift 6.4.4 and Node 22.22.3. The host, controller, installed code and macOS model services are trusted. The proof covers the exposed session transcript, worker processes and experiment artifacts. It makes no claim about internal OS service retention, crash recovery after an uncatchable kill, general Codex or Claude workers, or unrestricted model output. These checks establish isolation for a small routing exercise. They do not measure answer quality or demonstrate that the full matcher can use this runtime.

**Next gate.** Keep private material out of shared sessions and the worktree. Prove an equivalent boundary for any new authoring, storage or inference path before supplying private content. Keep the six application holdouts sealed.

## Repeat from the evaluation worktree

Use the local dependencies and a Mac with the Swift toolchain, sandbox launcher and available on-device model. The opt-in tests must actually run. Missing prerequisites or a different model response block the check. A skipped test gives no evidence.

```sh
set -e
mkdir -p .qa-private
out=$(mktemp -d .qa-private/isolation-check.XXXXXXXX)
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir "$out"
suite="$out/tools/application-training"
node --test "$suite"/*.test.js "$suite"/isolation/admission.test.js "$suite"/isolation/session.test.js
for trial in 1 2 3
do
  JOB_APPLY_ISOLATION_TEST=1 node --test "$suite"/isolation/proof.test.js
done
```
