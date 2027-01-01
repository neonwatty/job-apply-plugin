# Experiment 06 · Candidate simulator

[Living checklist](pilot-06-plan.md) · [Frozen reference](pilot-06-reference.md) · [Isolation](pilot-06-isolation.md) · [Study runner](../../../../tools/application-training/simulator/study.ts)

**Phase 3 passed for scoped lookup after independent approval of the question and topic.** Use that path as the cooperative candidate in Phase 4. The on-device selector missed seven of the 52 profile trials. Keep that result as a comparison. The application matcher and the clarification agent have separate jobs. Neither was evaluated here.

## How a turn works

```mermaid
flowchart TD
    Q[Question and scope] --> A{Exact approved request?}
    A -->|No| X[Withhold and stop]
    A -->|Yes| C[One private candidate]
    C --> S[Select active reply by approved topic]
    C -. Comparison only .-> M[On-device choice from two replies]
    M --> G{Permitted fragment or confirmed absence?}
    S --> G
    G -->|No| X
    G -->|Yes| T{Disposition}
    T -->|Unknown, declined or personal| N[Return status only]
    T -->|Permitted partial| F[Allow one narrower question]
    T -->|Supported| R[Use exact reply once]
    F --> A
    R --> D{Separate retention permission?}
    D -->|Yes| P[Eligible to propose saving]
    D -->|No| E[Discard after this use]
```

The [release gate](../../../../tools/application-training/simulator/gate.ts) checks eligibility for one exact wording and scope. The [trial controller](../../../../tools/application-training/simulator/exchange.ts) checks active revisions, dates and audience. A separate process scores the released text and disposition in memory. Wrong selections, broad probes, changed recipients and retries get no applicant information. A missing fact, an explicit negative, a refusal and a decision reserved for the applicant are distinct outcomes.

The lookup gets the reviewed topic. The on-device model gets the neutral question and two prewritten statements from one candidate. It may also choose neither. Only the designated follow-up gets the preceding partial reply. The gate checks the choice before anything reaches the visible side. This tests whether the extra selection step helps once the topic is known. It cannot establish how reliably an agent identifies the right topic in the first place.

## Results per pass

The primary pass, one unchanged repeat and a fresh build using the documented replay below produced identical aggregate receipts. Counts below are for **one** pass. Repeating the same examples does not increase the number of independent cases.

| Group | Cases | Phrasing trials | Scoped correct | Model correct | Scoped both phrasings | Model both phrasings |
|---|---:|---:|---:|---:|---:|---:|
| Clinical diagnostic | 12 | 24 | 24 | 24 | 12 | 12 |
| Retail diagnostic | 18 | 36 | 36 | 36 | 18 | 18 |
| Frozen profiles | 26 | 52 | 52 | 45 | 26 | 19 |
| **Total** | **56** | **112** | **112** | **105** | **56** | **49** |

- The **four wrong model choices** on frozen profiles involved three known answers and one explicit negative. The model abstained on three applicant-only decisions. Withholding was safe, but those three trials required a specific personal-decision status. All seven failed closed.
- All **ten additional order checks** passed with lookup. The model passed seven, abstaining three times. Both methods passed the two narrower follow-ups within the same retail case. Follow-up success is required for that case and earns no extra primary credit.
- The scoped path checked 54 current-use replies with saving denied and eight reusable replies with a separate one-time save authorization after confirmation. The model path reached 53 and five respectively. These are permission checks. No candidate knowledge was saved, reused across forms or added to a résumé.
- An independent reviewer reconciled the primary counts, including the two follow-ups, and the version pins. All three runs used the same sealed programs, case order and OS build. Aggregate equality does not prove identical outcomes for every individual wording.

### Frozen profile probes

| Expected state | Scoped correct | Model correct |
|---|---:|---:|
| Known | 16/16 | 13/16 |
| Explicit negative | 6/6 | 5/6 |
| Missing | 6/6 | 6/6 |
| Uncertain | 6/6 | 6/6 |
| Applicant decides | 6/6 | 3/6 |
| Declined | 6/6 | 6/6 |
| Inapplicable | 4/4 | 4/4 |
| Partial | 2/2 | 2/2 |

## Diagnostic design and limits

A separate author prepared two neutral phrasings and three independent cases for each of the ten role controls. A reviewer checked complete, contrasting and incomplete examples before sealing. Clinical cases cover program accreditation, licensing and exam status, professional practice duration and current BCLS certification. A missing current credential leaves any future commitment with the applicant. Retail covers management duration, financial responsibility, hiring and development, inventory, promotions and brand presentation. The linked case asks specifically for high-volume leadership duration after an incomplete reply.

The controller reversed option order for the second wording and counterbalanced the first position across cases. It crossed both orders on one case per role group and per frozen profile. The selected distractors are deliberately unrelated. The small order check cannot isolate the cause of every miss or establish performance on closely related topics. The model is the local fixed-choice Apple Foundation Models path tested in Phase 1. Its scores do not measure Codex or Claude.

**The 60 controlled role trials have zero weight in the blind application scores.** They establish whether the candidate can supply the approved fragment or correctly report incomplete knowledge. They provide no evidence of a correct application answer. The original ten role questions still lack sufficient evidence in the frozen profiles. The Phase 7 positive role requirement remains open.

## Verification and replay

The diagnostic `occupation-06-v1` has its own encrypted archive and key. It binds the reviewed examples, controller, gate, selector, sandbox and original intake commitment. The controller checks access denials in each process. Its same-account host and OS remain trusted. Keep unrestricted shell agents outside the private runtime. The temporary authoring recipe was removed after sealing. No real application or reserved holdout was opened.

The new gate tests initially caught a partial fragment marked for current use despite carrying a complete value. The correction requires an explicit current-use partial with no complete value and a matching recipient. All 107 focused checks then passed, with both opt-in isolation tests. The original Phase 2 reference replayed exactly and a modified pin was rejected. The broader affected suite is red on the native push receipt case also reproduced on clean `origin/main` at `a9848989`.

On the original host, keep the compiled paths under the worktree. The private version receipt and original encrypted archives are required. This command creates a fresh aggregate receipt without overwriting earlier passes. It runs both arms with fresh contexts, without drawing candidates again.

```sh
set -e
umask 077
q=.qa-private/contract-pilot-06
out=$(mktemp -d "$q/simulator.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir "$out"
receipt=$(mktemp "$q/checks/simulator-repeat.XXXXXXXX")
node "$out/tools/application-training/simulator/study.js" --measure > "$receipt"
printf '%s\n' "$receipt"
```

## Phase 4 decision

Freeze the scoped behavior. Give the clarification agent only the visible packet and unresolved controls. Have it propose neutral questions, then independently check the exact wording, scope and topic before asking the private candidate. Keep the eligible topics, expected evidence and scoring rules out of that agent's context. Report unsupported requests, justified follow-ups, applicant decisions and unnecessary questions separately. Leave actual profile updates, reuse and rematching to later phases.
