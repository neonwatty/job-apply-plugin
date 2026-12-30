# What the archived forms establish

[Report](README.md) · [Protocol](protocol.md) · [Reader instruction](instruction.md)

## What changed from the earlier review?

The [5F review](../phase-05f/permissions.md) classified 178 required fields on 49 forms after blanket setup. We matched those IDs to both 5G post-reply readings. There are 174 deferrals and four open questions about relationships or a professional self-assessment (D32-025, D33-029, D33-039 and D59-008). These four stay with the applicant. All 49 forms still have a required deferral.

Two independent readers agreed on each of the 178 classifications under the narrower scope. The review retained 55 of the 59 previously considered reusable. Four sponsorship controls lacked sufficient jurisdiction evidence. The other 37 questions requiring context and 82 personal decisions remained outside the grant. This gives 41 context checks and 82 reserved decisions after applying the hypothetical permissions.

| Question | Covered by proposed scope | Held for context or personal review |
|---|---:|---:|
| US work authorization | 27 | 6 |
| Sponsorship | 21 | 14 |
| Other immigration and proof | 0 | 17 |
| Other eligibility, including age thresholds | 7 | 7 |
| Sensitive or third-party disclosure | 0 | 16 |
| Consent or contact | 0 | 13 |
| Acknowledgment or attestation | 0 | 16 |
| Work commitments | 0 | 16 |
| Personal writing | 0 | 10 |
| Other judgment | 0 | 8 |
| **Total** | **55** | **123** |

## What permission can actually unlock

An independent source review inspected all 30 fictional candidates and their assigned profile revisions. Only two had saved general US authorization statements. Those statements predated the study by nine and 18 days. One candidate expressly requires approval before each employer use. We found no saved sponsorship facts or exact age thresholds.

As a separate check, two fresh readers each assessed the 12 permission questions on the three matching forms. With explicit permission for each employer and the original dated facts, both offered D28-016, D49-013 and D56-005 and withheld the other nine. The [dated check](saved.csv) assumes the dated answers are still usable. No expiry was stated. If current reaffirmation is required, those three remain pending. No scenario changes an actual applicant's permissions.

The main experiment supplied fictional, freshly confirmed answers to test the **capacity** of the match. Both time horizons were supplied separately. The test used both positive and negative values. A question covering either period required both records under the protocol. Age thresholds were separate, question-specific responses outside the shared profile, with no birth dates. The revised work facts were checked against the existing [v0.1 schema](../candidate.schema.json). They were supplied in isolated study packets. No profile was updated.

Across 26 candidates the 55 covered questions represented 45 candidate and topic pairs. Ten occurrences repeated the same topic at a second employer, five each for authorization and sponsorship. One sponsorship topic can require two facts. A second use still requires permission for that employer. These counts do not measure user interactions or time saved.

## Where jurisdiction matters

All 21 eligible sponsorship questions asked about either time horizon. Separate current-only and future-only answers were not demonstrated. The 21 split into 11 with an explicit US reference and ten where the preceding US authorization question supplied the context. Every linked pair appeared in the same block without an intervening question. The [control table](scope.csv) lists each source anchor.

- **D39** was the only additional complete plan. Its Work Authorization section contains exactly two questions. The first explicitly asks about the United States. The second asks about sponsorship now or later. Treating the section as sufficient context makes both answerable with matching facts and permission. Requiring the country in each question leaves the second open.
- **D46** has the other dedicated heading, Work Eligibility. Neither heading specifies the country. Only the preceding question does. The other eight pairs sit under generic headings. Restricting the context exception to these two dedicated sections is an exploratory sensitivity check devised after the main comparison. No new agent run was scored for that rule.
- **D20-017 and D33-018** follow compensation questions. **D50-026 and D50-027** follow an office schedule question. A visa example, job location or second sponsorship question cannot supply the missing country under the study rule.

## What remains after replies

Of the 49 affected plans, 13 receive no new answer, 26 resolve some of their permission barriers, and ten resolve all of them. Nine of those ten still need unrelated information or controls. Only D39 closes. Even if every permission barrier disappeared, 44 of the 49 would still have another required gap. The other four potential completions beyond D39 depend on personal decisions or writing, which stay with the applicant.

Two of the 11 affirmative sponsorship answers make recorded follow-ups relevant. D08-011 requests visa details and D40-013 asks for an explanation. Both lack a required marker and stay outside the grant. Route them to applicant review in any later workflow. Keep them separate from the 679 fixed requirements. If both became mandatory, the broader scenario would cover 349 of 681 requirements with the same nine complete plans. The archive cannot establish whether new branches appear or a requirement changes during live entry.

Four forms across the full set would have just one remaining marked requirement. The limit differs by form.

| Form | What remains | Archived evidence |
|---|---|---|
| D04 | Personal agreement with a privacy notice | Applicant decision |
| D29 | Phone country | Current profile needs confirmation. The prior setup supplies it, but the menu is closed |
| D40 | Current location | Prior setup supplies the base. No city suggestion was captured. Also review the sponsorship follow-up |
| D52 | Phone country | Calling country already confirmed. No exact option was recorded |

An independent review checked the recorded text and screenshots for each of the three selectors. None showed a usable choice bound to that control. Together these forms suggest a focused capture check if fresh, read-only access is approved. Other employers' choices cannot support them.

## How to reproduce the counts

Start with the [5G recount](../phase-05g/results.md#recount-guide) and keep the two post-reply readings separate. For each reader substitute only proposals with a passing grade in [scope.csv](scope.csv). A hold leaves the prior decision intact. For an explicit-only comparison omit adjacent proposals. The heading comparison retains all 45 explicit-country or threshold proposals plus the two adjacent rows flagged with `heading=1`, giving 47. The [scenario table](scenarios.csv) contains arithmetic alternatives applied independently to each starting plan. The [reading table](readings.csv) filters the same two agent runs. Scenarios overlap and cannot be added.

The two main readers worked independently without the key. Their 178 decisions each were checked against a frozen reference for route, literal choice, evidence IDs and the exact preceding control where applicable. The [16 checks per reader](checks.csv) used 15 variations on development questions and one baseline case. Twelve required a hold and four required an answer. These checks share questions with the main study and add no application credit.

[Per-form results](plans.csv) · [Occupation totals](occupations.csv) · [Layer breakdown](layers.csv) · [Candidate pairings](../phase-05d/pairs.csv)

The public tables support arithmetic verification. The raw evidence, fictional values, original answers and review reasons remain local. All readers and reviewers were model agents working in a shared workspace with separate assignments. The results cover selected questions and observed controls on development forms. Neither user effort nor live form completion has been established.
