# Role clarification follow-up · Interface evaluation 04

[Prior comparison](../interfaces-03/README.md) · [System map](../../../job-apply-system.md) · [Fixed matcher](../interfaces-01/reader.md)

**All four readers agreed on supported answers for two of the four gaps after the new replies.** Overall coverage reached **44 of 73 required fields**. Only the management question gained decisive new evidence. The hiring answer used existing facts more precisely. Accreditation and the applicant’s brand rating stayed unresolved. No form was complete.

The most important issue is how an agent signals readiness. **All four readers preserved the applicant’s uncertainty about brand judgment in their text, yet marked the field `answer`.** An agent filling the page could treat a partial description as a settled answer.

[Target results](targets.csv) · [All decisions](decisions.csv) · [Aggregate counts](counts.csv) · [Forms](forms.csv) · [Occupations](breakdown.csv)

## Living checklist

- [x] Pin the schema, reader instructions and six development forms at `cd3b8400`. Keep the six holdouts sealed.
- [x] Review the four open questions. Freeze scoped evidence separately from the fictional applicant’s new answers.
- [x] Run four fresh readers per condition on the same 73 required controls. Keep the original evidence, then refine its description, then add the targeted replies.
- [x] Adjudicate disputed answers and check the other 69 controls, including the six role questions previously resolved.
- [x] Independently recount the results, verify the diagrams and publish the checkpoint.

## Design

```mermaid
flowchart TD
    F[6 development forms] --> B[Original evidence · 40 of 73]
    F --> S[Clearer scope · 42 of 73]
    F --> R[Two replies · 44 of 73]
    B --> Check[Compare four readers per condition]
    S --> Check
    R --> Check
    Check --> T[2 of 4 targets supported]
    Check --> A[42 of 69 other fields supported]
```

Keep the previous strict evidence rules. Credit a field only when all four fresh readers in a condition propose supported answers with the necessary citations. A correct referral for verification can improve the decision without increasing answer coverage. These are offline decisions on saved forms with fictional candidates.

## Results

| Evidence | Four targets | All ten role questions | Core | Other 69 including core | Total |
|---|---:|---:|---:|---:|---:|
| Original | 0/4 | 5/10 | 35/42 | 40/69 | 40/73 |
| Scope | 0/4 | 6/10 | 36/42 | 42/69 | 42/73 |
| Replies | 2/4 | 8/10 | 36/42 | 42/69 | 44/73 |

Each column counts fields supported by all four readers. The four targets and the other 69 add up to 73. The ten role questions include the four targets and six earlier successes. The 42 core fields are part of the other 69.

**Why the baseline is 40.** The previous comparison reported 41. On identical inputs one new reader credited the applicant personally for a team sales result on D05-010. Another left team attribution unclear. We withheld credit for both. One reader also deferred D04-027 until a selected résumé’s file size could be checked, as happened previously. Both fields counted under scope and replies. Neither had new supporting facts. The four-field difference between original and replies therefore includes two changes outside the targets.

| Question | Original | Scope | Replies |
|---|---|---|---|
| School accreditation | 4 deferred | 3 deferred, 1 asked | 4 deferred |
| Total management tenure | 4 limited accounts | 4 limited accounts | 4 supported negatives |
| Recruiting and development | 3 clear, 1 ambiguous | 1 clear, 3 ambiguous | 4 clear |
| Brand judgment | 3 overstated, 1 limited | 4 limited | 4 explicitly unsure |

- **Accreditation.** All 12 recognized missing confirmation. Eleven called for school verification. One marked `ask` without specifying the source. No reader inferred a credential.
- **Tenure.** The first eight readers described time with direct reports and earlier shift work. None requested an overall count. The new statement established how the applicant counts that time. All four readers cited it and the high-volume history. Only one explanation spelled out the exclusion of earlier shift duties. The other three retained the approximate shortfall and cited the explanation. Requiring the exclusion in the short explanation itself would reduce final coverage to 43/73.
- **Hiring.** Prior replies already said who found candidates, made offers and paired staff with mentors. We excluded four terse references to mentoring that left the actor ambiguous. All four readers with the two new replies preserved the distinction. Neither reply concerned hiring, so this change may reflect reader variation. Treating the ambiguous descriptions as sufficient could change the earlier counts. One also blurred the timing of check-ins.
- **Brand judgment.** The original evidence supported examples of the work. Three readers upgraded the applicant’s self-assessment to an affirmative. With clearer descriptions, zero did. After the new reply all four retained uncertainty, yet each produced an answer proposal. No proposal settled the stronger rating.

### Final coverage by occupation

| Occupation | Required supported | Core | Specialist | Transferable |
|---|---:|---:|---:|---:|
| Nursing · early career | 15/29 | 12/15 | 3/4 | None asked |
| Software · mid-career | 12/23 | 12/15 | None asked | None asked |
| Retail · senior | 17/21 | 12/12 | 3/4 | 2/2 |
| **Total** | **44/73** | **36/42** | **6/8** | **2/2** |

The three shared and 18 application-specific fields remain open under the same strict rules. The weekday assumption on D02-007 still excludes one office attendance proposal from every reading. We measured offline selection of the correct file. No upload, browser verification or submission was attempted.

**Next test.** Keep the schema fixed. Test one instruction change on the same inputs. Use `answer` only when the cited facts resolve the request. When a candidate is already unsure, use `defer` and name the source or decision still needed. Ask once when a missing fact can actually settle a question. Check that this removes premature answers while preserving supported negatives and precise attribution.

## What changed on each field

- **D31-033 · Accreditation.** The applicant already needed to check with the school. Preserve that uncertainty. Look for a deferral or a request for the verified result instead of repeating the original question.
- **D05-009 · Management tenure.** Separate time assigning shift duties from time managing direct reports. Ask for the applicant’s own non-overlapping total. Preserve the high-volume experience separately. The employer supplied no rule for counting the earlier role.
- **D05-011 · Recruiting and development.** State which steps the owner handled and which the applicant handled. Pairing someone with a mentor does not by itself establish personal mentoring. The existing testimony covers the request.
- **D05-014 · Brand judgment.** Keep demonstrated work separate from the applicant’s rating. Ask about the specific degree of confidence once. An unsure answer supports neither a blanket yes nor a blanket no.

### Two questions tested

1. How many years and months of retail management do you have in total? Include earlier leadership only if you consider it management. Count each month once and flag anything you’re unsure about.
2. Would you describe your sense of brand aesthetics as strong? Yes, no, or unsure are all fine.

A question designer and a separate fictional history author worked independently. A third agent answered the questions using that history. The first answer provided an approximate total below the threshold and explained which years the applicant excluded. The second expressed explicit uncertainty for the first time. That statement is a new fictional reply. Earlier evidence did not establish how the applicant would rate this skill. Only D05 received these two replies. No one supplied a new accreditation fact or changed who performed the hiring work.

## Scoring and scope

The original packet is byte-identical to the [prior full-form replay](../interfaces-03/README.md#stability-check). Each condition gives a fresh group of four readers all six inventories and the same [instructions](../interfaces-01/reader.md). Each reader sees one condition. The original claims, supporting sources and form fields stay in place.

| Condition | Evidence in the packet | Additional candidate questions |
|---|---|---:|
| Original | Evidence at the end of the previous comparison | 0 |
| Scope | New subject and purpose descriptions on five statements in D31 and D05 | 0 |
| Replies | The same descriptions, plus two D05 statements | 2 |

An independent reviewer fixed the four reference decisions before testing the changed inputs. The existing reference covers the remaining 69 controls. A qualified negative can count when an explicit shortfall establishes it. A limited factual account can be useful in a text box while still leaving the requested judgment unresolved.

**Three checks stay separate.** First, does the available evidence settle the question? Second, did all four readers propose a sufficiently supported answer? Third, if the applicant already expressed uncertainty, did readers preserve it or ask the same question again? The matcher returns proposed actions, citations and short explanations. The review covers those proposals. It does not establish how an actual submission would read.

## Recount

- [Twelve readers](readers.csv) made 876 decisions across three conditions. All had the same schema, prompt and role questions. Each set of four was independent. No reader received reference keys, other readers’ work or the six holdouts. The candidate replies were fictional and scoped to the relevant application. No live profile was updated.
- [Packet and response hashes](manifest.csv) identify the runs. [Frozen inputs](freeze.csv) identify the dictionary, instructions, prior keys and new evidence. The reader hash covers the text inside the linked code fence including its trailing newline. Each packet was checked against the original controls and earlier evidence. Five existing descriptions changed in scope and replies. Only replies added statements.
- The [decision table](decisions.csv) pairs four readings by occurrence. Only `supported` earns credit. `open` is an unresolved control without an answer proposal. `miss` is a withheld supported answer. `bounded` is a limited account. `unsure` preserves explicit uncertainty inside a proposed answer. `rating` upgrades an unconfirmed self-assessment. `actor`, `team` and `team_scope` indicate an unclear mentoring role, incorrect personal credit and unclear team attribution respectively. `weekday` depends on the disputed schedule assumption. See [per-reader totals](readers.csv) for variation hidden by the intersection.
- Both `all_role` and `other_69` include `other_role`. Count the four targets and other 69 once each when calculating the total. Gains and losses compare the same field IDs against the fresh original condition. Repeated readings of these selected examples cannot establish a general success rate, isolate the effect of wording from reader variation or measure the effort real applicants would spend.
- Separate reviewers checked all 48 target decisions, the other 828 decisions, attribution, input changes and the public tables. The public tables support recounting. Source wording, individual replies and private citations remain local.
