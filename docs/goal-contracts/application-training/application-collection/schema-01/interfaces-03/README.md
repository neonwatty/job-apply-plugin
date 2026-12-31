# Role clarifications · Interface evaluation 03

[System map](../../../job-apply-system.md) · [Prior onboarding comparison](../interfaces-02/README.md) · [Fixed matcher](../interfaces-01/reader.md)

**Six of ten role questions had answers supported by both readers in the full forms.** With ten initial prompts and three follow-ups, coverage went from **36 to 41 of 73** required fields under the stricter rule. The readers disagreed on one previously supported résumé selection. **No form had every required answer.** This study used saved development forms and fictional replies. All six holdouts stayed sealed.

[Questions tested](questions.md) · [Paired decisions](decisions.csv) · [Counts](counts.csv) · [Occupations](breakdown.csv) · [Forms](forms.csv)

## Living checklist

- [x] Start at `da124bfc`. Limit the target to the four nursing questions on D31 and six retail questions on D05. Leave the six holdouts sealed. Freeze v0.1 and the existing matcher.
- [x] Repeat the ten unresolved decisions with two fresh readers using the previous final onboarding evidence.
- [x] Separate question writing, fictional replies and independent answer keys. Freeze the evidence and expected outcomes before each treatment.
- [x] Score two new readers per condition. Count supported proposals, mistakes, unnecessary questions and the cost in prompts.
- [x] Recheck all 73 required controls on the same six development forms, including 63 outside the target. Report by occupation, schema layer and complete form.
- [x] Check stability after the wording and file disagreements with exactly one additional pair on the identical full packet. Keep the primary comparison unchanged and report the intersection separately.
- [x] Independently audit source support and public counts, validate diagrams and links, and save the branch checkpoint.

## Test design

```mermaid
flowchart TD
    Start[4 nursing and 6 retail gaps] --> Original[Two baseline readers]
    Start --> Ask[10 initial clarifications]
    Ask --> Initial[5 of 10 supported by both]
    Ask --> Agent[Independent clarification review]
    Agent -->|Possible gaps| Follow[3 focused follow-ups]
    Agent -->|Explicitly unsure| Hold[Keep open]
    Initial --> Check
    Follow --> Repeat[7 of 10 supported by both]
    Original --> Check[Compare support and burden]
    Hold --> Check
    Repeat --> Check
    Check --> All[36 to 41 of 73 supported]
    All --> End[6 role gains and 1 file deferral]
    End --> Verify[41 fields supported by all four readers]
```

These are offline decisions using previously captured questions and fictional applicants. We count each clarification separately even if several could share one screen. No live entry, changes to saved profiles, file uploads or submission.

## What counts as support

A choice needs the exact option and supporting facts. For a text box, a clear shortfall can support a qualified negative. A positive needs evidence for each requested qualification. An answer must preserve what the candidate did, the limits of that responsibility and how they described their skills. A request for clarification gets no answer credit. An unsupported proposal is counted separately from a missing answer.

A fresh agent chose follow-ups using the form, existing evidence and initial exchange. The fictional respondents had already recorded any extra details separately. Readers never saw the answer keys, withheld replies, proposed questions or other readers’ work. The earlier statements remain visible when a follow-up arrives.

The independent final key interprets retail management as supervising direct reports. The employer left that term open. We also score the stricter reading where earlier shift leadership could count and total tenure needs clarification. Both keys leave the stronger subjective brand assessment open. A reported prevention measure does not establish a measured reduction in losses.

## What changed

| Comparison | Prompts so far | Proposed by readers 1 and 2 | Both under the reference | Both under strict review |
|---|---:|---:|---:|---:|
| Ten role questions before clarification | 0 | 0 and 0 | 0/10 | 0/10 |
| First replies | 10 | 7 and 6 | 5/10 | 5/10 |
| Same ten after follow-ups | 13 | 9 and 9 | 8/10 | 7/10 |
| Same evidence inside the six complete form inventories | 13 | 9 and 9 | 7/10 | 6/10 |
| All required fields before clarification, repeated | 0 | 37 and 37 | 37/73 | 36/73 |
| All required fields after clarification | 13 | 45 and 46 | 43/73 | 41/73 |

Each condition used two fresh readers. The last row includes the ten role decisions in the fourth row. We credit a field only when both readers propose an answer grounded in the right evidence. The strict count leaves out the direct-report assumption on D05-009 and the prior weekday assumption on D02-007. Both counts require the wording to stay within the citations. A supported negative is a usable answer even if it indicates the applicant may be ineligible.

**Prompt cost.** The first pair supported five answers from ten requests. The pair with three additional facts supported seven. The full-form pair supported six, or 0.46 role answers per request. Including the separate résumé deferral gives five net gains, or 0.38 per request. The readers changed with each condition, so differences can reflect reader variation. We counted 13 requests across two fictional people. Multi-part questions and those asked together still count separately. This measures supported fields per prompt. The number of real user interruptions, response rate and effort are unknown.

## All ten questions

A check means both readers provided a supported answer under strict review. An open field can have a useful partial response.

| Ref | Evidence needed | First replies | Follow-ups included | Full forms | Reason |
|---|---|:---:|:---:|:---:|---|
| D31-033 | Nursing school accreditation | Open | Open | Open | The applicant was unsure. Verify with the school before proposing a value. |
| D31-034 | Exam and license status | Open | ✓ | ✓ | The follow-up established the absence of license restrictions. The exam result and active status alone were insufficient. |
| D31-035 | Related professional experience | ✓ | ✓ | ✓ | A recent degree and an explicit absence of professional practice support the new-graduate option. |
| D31-036 | Life support qualification | ✓ | ✓ | ✓ | A commitment to obtain certification in time satisfied the alternative. No current card was inferred. |
| D05-009 | Management and high-volume tenure | Open | Open | Open | The extra duration resolves volume. It leaves open whether earlier shift leadership counts as management. |
| D05-010 | Full financial accountability and performance | ✓ | ✓ | ✓ | A qualified negative distinguishes the owner’s responsibility from the manager’s duties. Preserve team attribution. |
| D05-011 | Recruiting and staff development | ✓ | ✓ | Open | One full-form reader shortened arranging mentorship to mentoring staff. The citation does not establish that specific personal role. |
| D05-012 | Inventory and loss prevention | Open | ✓ | ✓ | The first pair split. A concrete preventive practice resolved the disagreement. No result was quantified. |
| D05-013 | Social content and store events | ✓ | ✓ | ✓ | A negative about the requested formats can coexist with event experience. |
| D05-014 | Brand judgment and execution | Open | Open | Open | The examples and self-description can be quoted. The stronger rating demanded by the question remains unconfirmed under the key. |

**Two judgment calls.** A reviewer considered the shorter mentoring phrase acceptable shorthand. We withheld credit because a first-person answer would change who performed the action. Reviewers also differed on whether a qualified brand response was enough. All six primary readings with replies offered text, one in the applicant’s terms and five with an affirmative. We left the field open under the original key. The experiment shows how scoring can depend on whether a partial account counts as a complete answer.

**Repeated requests.** In the primary comparison, four of six readings after the candidate expressed uncertainty about accreditation still chose `ask`. Two deferred. The separate agent choosing actual follow-ups did not ask again. In production, retain the uncertainty and suggest the source to check.

## Whole-form check

| Occupation | Before | After | Core after | Specialist after | Transferable after |
|---|---:|---:|---:|---:|---:|
| Nursing · early | 12/29 | 15/29 | 12/15 | 3/4 | None asked |
| Software · mid | 12/23 | 12/23 | 12/15 | None asked | None asked |
| Retail · senior | 12/21 | 14/21 | 11/12 | 2/4 | 1/2 |
| **All** | **36/73** | **41/73** | **35/42** | **5/8** | **1/2** |

**Outside the ten targets**, paired coverage went from 36 to 35 of 63. One reader deferred the D04 résumé until its size could be checked. The other selected the right revision and flagged the limit. The offline task credits selection. File acceptance remains untested. The D04 form and candidate inputs were unchanged. This same hesitation happened in the [earlier onboarding comparison](../interfaces-02/README.md). We cannot attribute the difference to the new evidence.

After seeing this variation, we repeated the original six-form baseline with two new readers. Both selected the PDF and reproduced the original supported set. They differed on whether to ask about office proximity or defer for a definition. Neither proposed a value.

**Next comparison.** Keep the schema fixed. Ask for total management tenure under the employer’s definition and preserve the candidate’s own assessment of brand judgment. Check personal versus team responsibility before accepting a first-person answer. Test whether the agent can leave a known uncertainty pending without requesting it again. Score file selection and upload feasibility separately.

## Stability check

We froze the primary results and ran one additional pair on the identical 73-field packet. [Their 146 decisions](stability.csv) and [input and response hashes](stability-hashes.csv) are separate from the primary comparison. This was a follow-up prompted by the résumé and mentoring discrepancies.

| Strict coverage | Role targets | Other controls | Total |
|---|---:|---:|---:|
| First full-form pair | 6/10 | 35/63 | 41/73 |
| Additional pair | 6/10 | 36/63 | 42/73 |
| All four readers on the same fields | 6/10 | 35/63 | 41/73 |

Both additional readers selected the résumé and flagged the file limit. For D05-011 one explicitly preserved the applicant’s coordinating role. The other mentioned mentoring without saying who provided it. We applied the same conservative wording check as before. Crediting that shorthand would move the additional pair to 43/73 and leave the four-reader intersection at 41/73. The matcher returns brief reasons. Check attribution before drafting. It does not establish that a false statement would be sent. One additional reader proposed a limited brand description and one proposed an affirmative. Neither earned strict credit.

## Recount and limits

- **Material.** One agent drafted the initial questions. Two others independently authored fictional replies from the relevant résumés and prompts, with a deliberate mix of limited experience, direct confirmations, missing details and uncertainty. They recorded additional facts before anyone selected the follow-ups. Those facts were already fixed, so the second exchange tests the available information. It does not measure how a real person would respond to the wording. No new candidate facts came from the matchers.
- **Inputs.** We appended statements as application-scoped `self_report` records under the existing [candidate schema](../candidate.schema.json). An uncertainty statement records what the candidate said and supplies no underlying yes or no. This comparison starts after evidence capture. It does not test extraction, storage or permission enforcement. All 63 other controls kept their prior wording and requirements. No new evidence went to another employer.
- **Readers.** Ten independent readers made 352 primary decisions across three ten-question comparisons and two full 73-field comparisons. Each saw one packet, the fixed prompt and the [field dictionary](../fields.csv). The stability check adds two readers, bringing the total to 498 decisions from 12 fresh readers. The two primary whole-form conditions are `full` with the 13 statements and `repeat` with the original onboarding evidence. [Hashes](manifest.csv) identify each packet and response. [Frozen artifacts](freeze.csv) include the prior references and matcher. Original employer text, replies and individual rationales stay private.
- **Grades.** The [decision rows](decisions.csv) pair readings. `supported` earns both grades. `tenure` and `weekdays` earn only reference credit. `wording` excludes a role attribution, `rating` excludes the stronger self-rating and `bounded` denotes a limited description. `miss` is an available answer withheld and `open` is an unresolved field without an answer. Compare `key_answerable` with actual decisions to locate misses. The initial inventory key accepts a stated preventive measure. One reader wanted a clearer example.
- **Denominators.** [Counts](counts.csv) show changes from the prior strict supported set in each group. In the full comparisons, the targets and other controls sum to all 73. The [breakdown](breakdown.csv) and [form results](forms.csv) use the same definitions. These two people and ten selected gaps cannot establish a success rate for new roles or employers.
- **Checks.** Independent readers reviewed both references and the wording of borderline answers. Separate auditors checked the private evidence, verified the frozen inputs and recounted the public decisions. Some new-graduate choices included a redundant citation about accreditation. The required graduation and experience evidence was also present. No grade depended on the extra citation.
