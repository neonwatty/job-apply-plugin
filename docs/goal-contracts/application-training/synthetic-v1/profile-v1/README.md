# Candidate profile v1 · résumé-only pilot

**Parked after the first run.** [Saved checkpoint](https://github.com/neonwatty/job-apply-plugin/commit/48a792c7e9ae01673c9333236b234c34f95846de) · [Application collection plan](../../application-collection/README.md). Resume here when evidence from actual forms can tell us whether the classification of clinical hours, indexing Android as a skill or preserving the industry heading changes a decision. Keep the original inputs, references, outputs and judgments unchanged.

[Field instructions](extraction.md) · [JSON Schema](profile.schema.json) · [Grading rules](protocol.md) · [Frozen references](reference/) · [Knowledge inventory](../../candidate-knowledge-inventory.md)

Can an agent turn the available evidence into a candidate profile that another agent could check and reuse? We start with three fictional résumés. No application, live Store or real candidate enters the pilot.

**[First results](runs/resume-001/README.md)** · 92 of 95 expected facts covered. All 30 checked unknowns stayed unset.

## Living checklist

- [x] Define the core fields, extension rules, evidence format and handling of unknowns.
- [x] Isolate three résumés. Exclude portfolio content, search notes and other inputs.
- [x] Have separate authors create the reference profiles. Independently review all 95 facts and 30 absent-field checks. Freeze [the first revision](https://github.com/neonwatty/job-apply-plugin/commit/5a6992c7d68299b0c0160e8469b112802b5090d4) before extraction.
- [x] Run a fresh extractor on each source. Verify exactly what it received and save every completed answer.
- [x] Score completeness, correctness, grounding, unknowns and likely edits. Reconcile independent readings against the sources.
- [x] Review failures, verify the files and save a checkpoint on the experimental branch.

### Still open

- [ ] Check which of the three differences affect real application questions or search decisions. Compare any revised field rules with the frozen version and include fresh evidence.
- [ ] Test complementary and conflicting profile, portfolio and saved-answer sources after the résumé baseline is stable.
- [ ] Validate with consenting users and measure actual corrections before making product claims.

## What the profile represents

Each row in `facts` states one proposal. The profile is bound to a candidate and an immutable source packet in this experiment. The source ID and one-based line range lead back to the original evidence. A local group connects facts for the same job, placement, degree or credential. Group names are meaningful only within a draft. Compare entries by their evidence and scope across revisions.

| Area | Examples of what an agent can look up |
|---|---|
| Identity and contact | Supplied name, preferred name, pronouns, home location, contact details and labeled links |
| Experience | Kind of work, title, organization, location, period, activities and attributed outcomes |
| Preparation | Education, coursework, credential status and validity, skills and languages |
| Search | Goals, trade-offs, working conditions, compensation and timing |
| Application answers | Work authorization, sponsorship and scoped answers to other questions |
| Limits | Explicit restrictions on using or disclosing information |

A missing value means unknown from this material. For example, a city on the résumé supports home location. It cannot establish a willingness to relocate. Ambiguous or conflicting alternatives remain visible and unresolved. A proposed value, even when marked supported, still needs user review before promotion. Retention and disclosure require their own permissions.

For a distinct fact outside the vocabulary, the extractor may propose a text field under `x.domain.name` with a definition and evidence. For example, the retail reference preserves a stated industry heading. Keep the candidate's wording and exceptions. Consider adding a shared field only when its meaning proves useful across cases.

A later intake flow could invite a résumé, profile or portfolio exports and prior answers. Additional material or feedback would create a new version for review. A user-confirmed correction must retain its scope and take precedence over a conflicting draft. These lifecycle decisions are proposals for later testing. This version models the evidence draft alone.

## Repeat locally

After repository dependencies are installed, run these commands from this directory.

```sh
node pilot.mjs references
node pilot.mjs prompt s02 > /tmp/s02-prompt.txt
node pilot.mjs check s02 /tmp/s02-answer.json
```

Give only the generated prompt to a fresh agent in an empty context without tools or repository access. Save its unedited response as the answer file before running the last command. Repeat with `s01` and `s25`. The helper checks shape and citation bounds. Reviewers must still read the evidence and decide what the answer means. Save new comparisons in separate run directories. Keep earlier results intact.
