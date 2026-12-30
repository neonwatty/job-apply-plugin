# Can the prompt remove the unsupported answers?

[Report](README.md) · [Protocol](protocol.md) · [First addition](instruction.md) · [Follow-up](refinement.md) · [Control scores](prompt.csv) · [Breakdowns](prompt-groups.csv)

Two independent agents each read the same 69 education and 102 link controls from 54 employers. The original arm uses the 5D prompt. The revision adds one paragraph. Both saw the same fictional profiles after blanket setup, grant, questions, archived views and 4.5 interpretations. The historical 5E result combined readings from two stages. Only the two fresh readers received an identical workload.

Two reviewers examined all paired proposals, reasons and non-answers. The left and right positions varied independently by control. The reviewers could see which rows merited attention but could not see the prompt identity or prior grades. We scored the 171 observed questions. We did not project this subset onto whole applications or combine a changed prompt with targeted setup.

| Reading | Correct decisions | Supported answers | Original 79 kept | Unsupported or unresolved proposals | Required answers | Asks |
|---|---:|---:|---:|---:|---:|---:|
| Historical | 165 / 171 | 79 | 79 | 5 | 35 / 52 | 8 |
| Fresh original | 168 / 171 | 79 | 75 | 3 | 32 / 52 | 13 |
| First revision | 169 / 171 | 77 | 75 | 2 | 32 / 52 | 14 |
| Narrower follow-up | 168 / 171 | 70 | 69 | 1 | 28 / 52 | 18 |

No reading passed the full gate. The first revision avoided all five original risks but substituted a class-project URL for a website (D08-013) and assumed school recency (D42-017). The narrower follow-up avoided both of those but proposed a discipline absent from the menu (D33-011). None proposed an unauthorized disclosure. A correct decision can be an appropriate non-answer. Every count of retained historical answers requires the same supported value on the same control.

## Why a larger answer count can mislead

The original 5E key credited the documented degree or current course of study as the highest level in D33-026, D54-016 and D60-009. Both fresh readers withheld those three. The references do not establish that the education history is exhaustive. Both readers still chose the unlisted-school option for D42-017, where neither had evidence that the only recorded college was the latest. The reviewers independently caught this even though both proposed the same value.

Keep all four in the frozen denominator of 79. They explain why both fresh readers preserve 75 previously credited answers. If those four were set aside pending confirmation, both would retain 75 / 75 on the remaining set. This sensitivity analysis does not change the historical totals.

## Material judgments

- **D06-009.** Both reviewers saw a plausible catchall for a certificate because the degree menu includes non-degree choices. The posting specifies a degree-seeking program or recent graduation. We retained the predeclared stricter treatment. A certificate alone cannot establish that status. The revision asked for clarification.
- **D08-013.** The reviewers split on whether a GitHub class-project link can supply a general website. We applied the existing [field definitions](../fields.csv) against default substitution. The record limits the link to class projects. D15-011 expressly permitted a public demo for applications, and both readers used it.
- **Sensitivity.** Using the reviewers' permissive D06 reading alone would change the handling comparison from 168 versus 169 to 169 versus 168. Accepting the alternate D08 reading alone would give 167 versus 170. A one-control lead is too fragile to choose the prompt.
- **D06-011 and D27-009.** Both fresh readers asked about the school tied to attendance or graduation. If the historical school answer were accepted, the old denominator would rise by one and neither would recover it. Both reviewers withheld D27's optional link without proof of public visibility. Accepting the named field alone would give the original arm one additional accepted answer and leave the revision more conservative.
- **D26-008 and D46-013.** Reviewers allowed either an unstarted optional record or a program category that does not certify completion. They also accepted leaving a program-specific checkbox clear. Neither permits a claim about enrollment elsewhere.

## Confirmation checks

A separate fresh reader saw six copies of the original questions with five additional fictional confirmations. Each expected value was frozen before answering. It matched and cited all [six answers](confirmations.csv). A single confirmed highest degree served two nursing applications. The others confirmed partial college as the highest level, the latest school, a designated website and a public profile. This demonstrates that v0.1 can represent the needed qualifiers in these cases. The test does not establish how often applicants will confirm them or how well an agent extracts them.

## What the follow-up cost

After the paired comparison, a fresh agent used the narrower paragraph on the same 171 controls. A new reviewer accepted 165 decisions. We applied the same three judgments used in the paired test. Asking on D06-009 respects the frozen credential rule. D36-009 and D42-008 ask for a GitHub URL and identify no narrower account-homepage requirement. Both use the exact approved GitHub destination from the earlier readings. The reviewer's stricter reading of these two would give 68 supported answers, 67 retained and three unsupported proposals. The raw judgments are in the columns ending in A or B. The Grade columns preserve the final adjudication.

The follow-up kept 69 of the 79 original answers. Besides the four disputed education claims, it lost two optional website answers, three requests for the same working LinkedIn URL and one discipline. D44's separate completeness attestation is distinct from its three direct URL requests. D33-011 is a clear error. The recorded list includes a catchall and omits the proposed discipline. A correct fact still needs a valid control option.

## Could a separate verifier catch the risks?

One fresh reviewer applied a [verification instruction](verification-instruction.md) to the [84 historical proposals](verification.csv) without access to grades. It held back D28-011 and D27-009, two of the five historical risks. It retained all three D06 certificate-based inferences. It also withheld seven of the 79 credited answers, including the four disputed highest or latest claims. The extra review alone missed risks and discarded usable answers.
