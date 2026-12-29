# Job Apply system map

Discussion draft · [Evaluation materials](README.md)

The user selects a job and sets the limits on what the agent may do. Codex and Claude Code are the existing plugin hosts. ChatGPT integration is a proposal.

## Three records

| Record | What it holds | How the agent uses it |
|---|---|---|
| Candidate profile | Résumé evidence, profile details, saved answers, goals, corrections and permissions | Find relevant facts, check evidence and identify what is unknown for a decision. |
| Application form | Exact questions, help text, options, required status, conditions and observed steps for a posting | Interpret each field in context and notice when the live form changes. |
| Application attempt | Proposed answer, supporting evidence, permission and verified state for each field in this attempt | Recover missing or invalid entries and establish whether the draft is ready for review. |

The agent can use the profile for [job search and gap assessment](agent-tasks.md) before opening any application. When filling a form, it matches each question to relevant evidence, fills permitted fields and checks what the form retained.

- **Feedback** can resolve a gap for one application. A preference carries forward only with permission and within the approved scope.
- **Recovery** rechecks changed fields, repairs safe failures and parks a blocked draft so other jobs can proceed.
- **Review** requires verification of every active requirement. Report any unresolved decisions and optional omissions.
- **Submission** stays separate. The user can submit or approve an exact submission when enabled. Confirm the receipt. Hold uncertain delivery for reconciliation before any retry.

## One application

A candidate has LinkedIn and GitHub links. The form has separate LinkedIn and Website fields and accepts portfolios. The candidate agrees to reuse GitHub where a portfolio is accepted. A résumé upload then clears the LinkedIn field.

The agent records the cleared field as unresolved, restores the approved LinkedIn link, checks for newly visible questions and verifies the draft again. The portfolio preference belongs to the profile. The upload and cleared field belong to this attempt.

## How to test the proposal

1. Compare [candidate extraction](knowledge-extraction.md) with the source material and check that later corrections survive updates.
2. Compare a read-only form capture with a manual inventory. Mark unseen steps unknown.
3. Test matching offline against independently reviewed answers, follow-up questions and deferrals.
4. Replay a correction and check that only the intended decisions change.
5. On a separately approved live application, verify that the saved field states agree with the browser after changes.
6. Test submission separately with explicit approval. Distinguish validation errors, confirmed delivery and uncertain delivery.

Use the [fictional profiles](synthetic-v1/README.md) to explore candidate evidence. Independent judgments from volunteers are still needed to evaluate real job interest.
