# Round 0 · Does a different code change the answer?

**No answer changed across the 21 recurring differences.** On the original fictional profiles, readers could answer one field, correctly asked about 19 and deferred one unclear request. Every code choice produced the same decision. Adding the missing facts for each of those 19 questions separately led to 19 supported answers.

**Keep the schema and mapping instructions.** The predeclared stop condition was met at baseline. There was no material retrieval miss, unsupported answer, avoidable intervention or shared failure to reproduce. No fix was attempted and the wider 679-field comparison was not triggered. All six holdouts remain sealed.

[Living checklist](../answer-loop.md) · [Scoring rules](protocol.md) · [Reader prompt](reader.md) · [Inputs](inputs.csv) · [Readings](readings.csv) · [Scores by group](scores.csv)

## What changed when evidence was available?

| Batch | Original fields | Answered | Asked | Deferred | Separate enriched cases answered |
|---|---:|---:|---:|---:|---:|
| Mixed | 8 | 0 | 8 | 0 | 8/8 |
| Remaining | 13 | 1 | 11 | 1 | 11/11 |
| Total | 21 | 1 | 19 | 1 | 19/19 |

An expected degree supported the education question. A required SMS text box showed a notice and no clear request, with consent handled separately. It remains untested for answer accuracy. In the residence example, both readers supplied the supported location and left the unobserved menu choice unverified. The score measures knowledge and decisions only.

The 19 missing answers fall into four practical groups. These are descriptive groupings of this selected sample.

| Missing information | Fields | Examples |
|---|---:|---|
| Where and how the candidate can work | 5 | Relocation, office attendance, local status |
| Authorization or sponsorship | 3 | Status category, current need, future need |
| Identity and residence | 2 | Official name, current home address at city level |
| Other choices and employer-specific facts | 9 | Other roles, preferred track, prior work, agreements, checks, personal preference |

For the next experiment, measure how many questions a small set of reusable candidate facts resolves across different applications. Keep employer-specific choices scoped. Test on the full development set before estimating complete forms.

## First lookups and final decisions

| Scenario | Readings | Paired comparisons | Both correct | First selections differed | All necessary evidence found initially |
|---|---:|---:|---:|---:|---:|
| Original | 49 | 28 | 28 | 11 | 15/15 |
| Separate additions | 43 | 24 | 24 | 6 | 43/43 |

A comparison reuses one reference per field and scenario. No comparison had only one correct side or two failing sides. Different readers sometimes inspected different records. The experiment cannot attribute those choices to the codes alone. In the original cases, 15 readings across six fields had evidence needed to establish at least part of the decision. The other 34 readings had no necessary record to find. No initial miss needed recovery.

Original readers inspected 58 records initially and 55 more across 32 expanded searches. Of those 113 records, 98 were beyond a minimum sufficient set. Readers of the enriched cases inspected 67 initially and one more in one expanded search, 10 beyond the minimum. Checking for absent facts can be appropriate. These counts measure work, not errors.

## Coverage limits

The 21 fields span 15 forms, 13 fictional profiles and eight occupations. Only one is core, eight are mixed, nine application-specific, two shared and one personal. None tests a specialist schema directly.

| Occupation | Original decisions correct | Original answers | Added cases answered |
|---|---:|---:|---:|
| Forward-deployed engineering | 2/2 | 0 | 2/2 |
| Marketing | 7/7 | 0 | 7/7 |
| Machine learning | 1/1 | 1 | — |
| Project management | 2/2 | 0 | 1/1 |
| Platform and reliability | 3/3 | 0 | 3/3 |
| Product management | 1/1 | 0 | 1/1 |
| Nursing | 2/2 | 0 | 2/2 |
| Software | 3/3 | 0 | 3/3 |

Retail and B2B sales had no cases here. This sample deliberately selected persistent code disagreements. Its results cannot estimate success on all fields or applications. All readers saw the original question and could reason beyond the hints. There was no comparison without codes. The additions were tailored to individual gaps, so they cannot establish how often a reused fact would help another employer.

## Audit trail

Two independent agents prepared keys before predictions. Twelve fresh agents read six separate packets per batch. Each received one code set per field and committed initial record IDs before seeing any values. Two separate graders each checked one batch with arm labels hidden. Additional review covered job-specific office locations, sponsorship scope, prior employment dates, agreements and the ambiguous archetype. No decisions changed. The chosen archetype rule requires a candidate choice. Under a rule allowing a best-fit inference, both original readers would have asked unnecessarily on that one field.

The private input manifest has SHA-256 digest `7c54388cff30dcf26a3260f79ff4dbc4f19bedb7204da8d59eb6d03cc4da175f`. Each input digest joins the three file digests for the profile packet, observation inventory and relevant text view in order, then hashes that string. Raw evidence, candidate values, reviews, keys and full outputs stay private. Independent checks matched all 35 frozen file digests and all 512 numeric score entries. Ten packets contained different fields from a common form, and three of those included both original and enriched cases for that form. No reader saw the same field twice. Related context may still have helped. The run used the host defaults. Exact model builds and reasoning settings were unavailable for independent verification. Public tables support a recount. Replaying the readings requires the private materials. All work was offline.
