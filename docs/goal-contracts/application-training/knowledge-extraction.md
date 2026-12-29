# Candidate knowledge extraction · first design pass

**Question:** After each new piece of information, which facts does Job Apply have evidence for, and what changed? Evaluate this before choosing an answer to any application question.

## What exists today

Reviewed Job Apply v1.3.21 at `a9848989`.

| Source | Current behavior | What to measure |
|---|---|---|
| Managed résumé | An agent reads one file and proposes structured facts. The Store validates the shape, binds the draft to that résumé and checks revisions at confirmation. | Does each fact have support in that file? What was missed or attached to the wrong role? |
| Profile and preferences | Selective writes record provenance and check the current revision. | Did the requested change survive without altering unrelated facts or restoring cleared values? |
| Saved answers | Keys, scope, review status and sensitivity govern reuse. Permission to remember and permission to disclose are separate. | Was the user's exact meaning and scope retained? Did a one-time answer stay out of reusable knowledge? |

References in that release include `skills/job-apply/references/extraction.md`, `src/workspace-core/resume-facts.ts`, `src/contracts/workspace/extraction-proposals.ts` and the profile and answers references in `skills/answer-memory`.

## First offline evaluation

Use a private, fixed source revision and an ordered sequence of real edits. Keep three records separate.

1. **Input** contains a source reference, revision, intended scope, user instruction and previous state where relevant. A résumé-only extraction sees only that résumé. Explicit structured entries pass through without language-model interpretation.
2. **Expected facts** are independently reviewed against the original source. Each names the fact, related entity, expected value, evidence location and scope. Record unsupported conclusions separately. Existing saved facts can help check the review afterward. They cannot be the answer key by default.
3. **Actual output** records the extractor version, proposed facts, evidence references, changes and unresolved conflicts. Keep draft, confirmed and stale states distinct. Never use a predicted fact as its own reference label.

Use stable identifiers for roles and education records. A title, dates and accomplishments must belong to the same record even if a replacement résumé reorders the entries. Keep dates at their stated precision. Omission means unknown unless the user explicitly cleared something. A new résumé may supersede an old résumé without replacing an explicit profile value. Flag conflicts for review.

## First cases

| Input change | Expected result |
|---|---|
| First résumé | Capture explicit contact details, links, roles, dates, education, skills and supported accomplishments. Keep the draft unconfirmed. |
| User correction or intentional removal | Change only the specified field and scope, retaining the user's provenance. |
| Replacement résumé | Re-extract from that document alone. Mark the earlier résumé facts stale for the replacement. Keep explicit user overrides separate. |
| New biographical statement or answer | Record only what the user supplied and authorized for retention. Preserve qualifiers such as country and timeframe. |

For example, “led a project with five engineers” supports project leadership. Direct-report count remains unknown. A later explicit statement about managing two people adds a separate fact tied to its own source and role.

## Verification

- [ ] Review one real résumé independently, including the evidence for every expected fact and a short list of tempting unsupported claims.
- [ ] Run the current extraction instructions without access to the answer key. Compare values and role associations. Count missing, unsupported and incorrectly linked facts separately.
- [ ] Replay available user changes in isolation, first from a reviewed prior state and then in sequence. Flag any unauthorized retention, unintended overwrite, stale confirmation or silent promotion of an inference.
- [ ] Record the source, expected-set, instruction and model revisions. Report precision and recall on supported facts plus a short list of concrete differences. Keep user corrections separate from extraction errors.

Keep source files, values and private evidence out of shared reports. Use existing Store contracts as the product source of truth. No browser, application forms, live Store mutations or new database are required for this benchmark. This document is a design, not an evaluation result.
