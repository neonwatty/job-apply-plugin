# How to read the development results

[Report](README.md) · [Frozen protocol](protocol.md) · [Scoring rules](../phase-05/protocol.md) · [Candidate and form pairs](pairs.csv)

## What the agents saw

Each of the 30 [fictional source sets](../../../synthetic-v1/README.md) corresponds to two real recorded forms in the same occupation and career stage. The source-only profile builders had no access to the forms. Separate agents worked from the original sources and recorded questions to decide what could be answered. The answer agents saw the profile, the recorded form and the [4.5 interpretation](../phase-04-5/README.md) with its written checks. They had no reference answers. The [pilot scenario](../phase-05/scenario.md) applied separately to each assigned employer. An ordinary contact location does not establish a home address.

The three pilot profiles and six pilot references stayed frozen. Three builders prepared the other 27 profiles. Six independent batches supplied the reference decisions for the remaining 54 forms. Before answering we reconciled commitments, location uncertainties and citations, then required confirmation for two links with no named destination (D18-010 and D46-019). That last change took the reference from 293 to 291 answers and from 245 to 243 required answers. Both versions remain available locally.

One fresh agent handled the six pilot forms with the revised task. Six others handled the remaining 54 forms in batches. Reviewers checked the pilot sides blind, then three reviewers checked the other 953 controls, including matching decisions and reasons. They had access to the original evidence and reference. This is agent review with manager adjudication. No real applicant validated these examples. All workers used the session default in Codex. Instructions separated the packets in a shared workspace. There was no model comparison, seed control or repeated trial on the 54 additional applications.

## Where the reference and review differ

The first pass matched the exact action and value on 1,022 of 1,068 controls. There were 43 action differences and three value differences. A text match alone missed one unsupported answer, the school linked to graduation on D06-011. Review accepted 283 of the 291 answers expected in the key and eight answers elsewhere. The identical totals of 291 are coincidental.

- The eight keyed answers without accepted answers were D06-011, D12-014, D15-011, D17-011, D21-013, D38-012, D44-019 and D46-013. In four cases the reviewer accepted restraint or use of a different field. Host configuration did not prove infrastructure ownership, a work sample was already linked, forecast accuracy did not establish realized business impact and dated coursework did not prove continued enrollment.
- The eight additional accepted answers were D17-005, D17-010, D33-011, D33-040, D42-019, D50-019, D50-020 and D58-005. They involve general location, placement of a public sample, a subject catchall, supervisory duties, a closest-major choice and optional course dates. The dates were in a displayed education record with no mandatory fields. The original inactive labels remain visible.
- Treat both general-location judgments as open to challenge. D17-005 relies on an explicit desire to stay in the area. D58-005 combines matching contact, current in-person work and search geography. Neither would justify a residential address. Excluding both lowers accepted answers by two and required coverage by one before setup. Neither is on a fully answered initial form.
- For traceability, read the D03-008 permission with work sample line 2, the D44-006 state with résumé line 2 and the D46-007 current status with résumé line 4. These supporting lines supplement the frozen citations. The [pilot notes](../phase-05/verification.md) still apply to the reused profiles.

## Setup and review

We added seven records per person in a second revision. The three synthetic confirmations cover a selected phone with calling country, present home and base at city, state and country level, and a working LinkedIn URL. We supplied fictional phones or URLs where needed. Existing facts and evidence stayed intact. These assumptions favor availability and say nothing about how often real applicants have a profile to share.

The panel used the archived reference codes for telephone, location, address, site, LinkedIn and professional profile choice. A new reviewer checked all 222 decisions, including 21 literal differences. D44-019 still missed the travel ceiling. D03-012 used the distance from all named areas and D18-015 found the state in the expanded v05 list. Both received credit beyond the key. D42-027 is a single residence question. Its key cites a compound condition in error, but the agent used the correct reasoning. D28-005 uses national digits separately from the calling country. The selector remains unverified.

We kept the independent grades and recorded one stricter judgment separately. D27-009 is marked uncertain with an unsupported proposal risk because posting-level instructions specify public visibility. The explicit grant covers sharing a selected link. The concern is whether the link fits the employer's request. That one item reduces the independent result from eight to seven complete plans. No other review grade changed. The three setup readers were new agents. An independent panel check found no further answerable item among the 846 carried forward.

## How to recount

Start with [decisions.csv](decisions.csv) and replace the rows matching the 222 references in [setup.csv](setup.csv) for the second view. Keep the other 846 rows once. Join the first three characters of each reference to [pairs.csv](pairs.csv). Group by the role and level in the cell. All [occupation and layer combinations](occupations.csv) are present, including empty ones.

- `mapping` requires the archived strict interpretation. `same` requires the reference decision and literal value. `grade` is the reviewed result for the action, evidence, scope and reasoning. Only an answer with a passing grade supplies a value. `cause` describes the review finding. The code `key` marks a defensible departure from the reference.
- In [summary.csv](summary.csv) and the breakdowns, `handled` includes correct asks, deferrals and skips. `both` also requires strict mapping. `recovered` counts accepted answers on keyed answers. `additional` counts accepted answers elsewhere. `acceptedRequired` includes both kinds on required controls. See [actions.csv](actions.csv) for decision agreement.
- `eligible` requires every required field to be answerable according to the reference. `complete` requires accepted answers on all active required fields and no unsupported or unauthorized proposals anywhere on the form. `allHandled` requires every decision to pass, including correct handoffs. We score recorded controls only. Inactive and unresolved optional branches never establish that a later step would be clear.
- [Layers](layers.csv) are disjoint. [Core families](core.csv) include mixed questions and can overlap. [Groups](groups.csv) separate the pilot, subsequent 54, unrestricted subset, career stages and occupations. [Forms](forms.csv) preserve each denominator. [Blockers](blockers.csv) use the first reason in the frozen reference per required field, even if review accepted a different decision.
- In the blocker table, subtract accepted answers, asks and deferrals from required fields to recover rejected proposals. Both stages have four, one originally keyed as supported and three as missing. Five failed asks remain at each stage, four on personal decisions and one on a keyed answer.
- Count a raw ask group once within the same form. The agents sometimes grouped independent requests such as locality and proximity or budget and leadership. These labels estimate batching only. A handoff may still require applicant work. No turn count, elapsed time or user satisfaction was measured.

## Verification record

The [starting checkpoint](https://github.com/neonwatty/job-apply-plugin/commit/4abe8fd2b1e241ea3270aed632211d2903058cb5) supplied the baseline. We verified the 60 inventories, 624 images and 299 text views against the earlier freeze. Both profile revisions passed schema and source-range checks. The first revision contains 743 facts, 208 role evidence records and 1,006 source references. Structural validation cannot establish that a claim follows from the cited material.

| Local manifest | SHA-256 |
|---|---|
| Inputs | `675ac5c740a76ade86c6f9dd906208576e5bca9853bb5eb13b4e23b1f80db6af` |
| Comparison basis | `3006f9ef069d541db2bb7319664479fd9b967ba26c65f2ab91ef080ec34d57df` |
| Profile and key manifests, instructions and amendments | `96cb18e0321def23b227da11005d010d8130b57cac41ca214278c1c1196565c2` |
| First pass | `692e3d503c3cd4ec298ff8249c1c90e8c2653c57f7a512b4c9c8b6575c809e1c` |
| Setup pass | `d26400a9138e7f8e828f8e3092b08e2d84c84e2c7ae5a9252cd3902779405011` |
| Decision reviews and adjudication | `9098330953595a202fc4f426022cea8e7961317aecd87a234a39b725d6e08400` |

An independent recount found no discrepancies across 8,286 aggregate cells, 400 comparisons with the earlier interpretation groups, 10,320 field checks against private records and 425 manifest entries. The reviewer also checked the paired decisions and the 106 interpretations. This confirms the arithmetic and record alignment. The original judgments remain open to review.

All original forms, captures, values, evidence records, reviewer rationales and local manifests stay private. The published counts and codes allow a recount. A fresh semantic review requires the private evidence.
