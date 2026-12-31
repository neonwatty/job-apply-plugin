# Interface evaluation 02

[System map](../../../job-apply-system.md) · [Prior comparison](../interfaces-01/README.md) · [Unchanged matcher](../interfaces-01/reader.md)

**Onboarding raised supported answers from 13 to 36 of 73 required fields.** Both final readers reached 37 under the original scoring rule, which assumed that four office days meant four weekdays. **No form had every required answer.** The six holdouts stayed sealed.

- Retaining instructions changed the next action on all nine target readings. It added no automatic answers.
- Two confirmed name splits covered four fields at the first employers and four more when approved for reuse.
- Of the 42 core fields, 36 were covered. All eight specialist and both transferable role questions stayed open.

## Living checklist

- [x] Limit work to the previous six development forms and three fictional candidates. Pin the v0.1 vocabulary, agent instruction and baseline `4883f92a`. Keep the six holdouts sealed.
- [x] Freeze independent references from the source views and scoped candidate materials before readers start.
- [x] Repeat instruction present and absent on three target controls and two employer-disclosure controls.
- [x] Compare two confirmed name splits before replies, for local use only and with scoped reuse. Check optional preferred names separately.
- [x] Repeat the primary comparison through each cumulative onboarding addition. Record gains, losses, unsupported proposals and complete required sets by field and occupation.
- [x] Have independent agents adjudicate disagreements, check the evidence and recount.
- [x] Verify input fingerprints, documentation and diagrams. Save the branch checkpoint.

## Design

```mermaid
flowchart TD
    Inputs[Fixed development inputs] --> H[Include or withhold instructions]
    Inputs --> N[Change scope of a confirmed name]
    Inputs --> C[Add one onboarding topic at a time]
    H --> R[0 to 9 of 9 target actions correct]
    N --> S[4 more answers with approved reuse]
    C --> G[13 to 36 of 73 plus 1 conditional]
    R --> V[Independent checks on all three]
    S --> V
    G --> V
```

Use the original six form readings, three résumé extractions and fixed matcher instructions. Within each comparison, vary the evidence supplied to each fresh reader. Score an answer only when it has the right fact in scope and an expressible value or visible option. Count every missed requirement against the original 73. These are offline decisions. No application entry, live verification or delivery is part of this comparison.

## Fixed comparisons

- **Instructions.** Three fresh readers per condition receive identical questions, facts, choices and order. Change only the cited writing rule for D02-008/009, the residence message for D31-005, and the two employer processing notices alongside D03-002 and D04-003. Score both conditions against employer intent from the full views. The two writing prompts share a single rule.
- **Names.** Run two independent readings per condition on four applications, eight ordinary name fields and two optional preferred names. Compare no reply, application-only use, 30-day cross-employer reuse, and a separate stress test presenting an explicitly restricted reply on the second application. In the ordinary application-only path the second form’s own record contains no prior reply. The stress test uses fictional data only.
- **Onboarding.** Run two independent readings at each of seven stages on 73 required controls. Begin with the previous agent-extracted forms and résumés. Add the two scoped name replies, file selection, paired phone and calling country, current home, US employment answers, then work preferences. Each candidate has the same profile at both employers within a stage. All added facts are fictional. No prior employer decisions are supplied.

The keys were frozen before predictions in each comparison. All readers used the [same instruction](../interfaces-01/reader.md). The independent reference assumes an ordinary weekday schedule for the four-day office question. We also report the stricter result without that assumption. No preselected answer, consent or successful upload is inferred from a selected file.

## 1 · Instructions

Each of six independent readers saw one condition. We compared the [30 actions](instructions.csv) with the frozen key from the original views. We chose three controls where readers had previously disagreed.

| Observed field | Full-view expectation | Help withheld | Help included |
|---|---|---|---|
| Two writing questions, D02-008/009 | Leave the writing to the applicant | Asked for details 6/6 | Deferred 6/6 |
| City, D31-005 | Ask where the candidate lives | Proposed checking contact-city options 3/3 | Asked for residence 3/3 |
| Full name and email, D03-002 and D04-003 | Answer normally | Answered 6/6 | Answered 6/6 |

The nine target decisions moved from **0/9 to 9/9** in agreement with the full-view key. Both groups supplied all six supported contact answers, for 6/15 and 15/15 correct actions overall. Nobody drafted text or submitted a location. An employer's disclosure of its own use of AI did not cause unnecessary deferral. The improvement is in choosing the next action. The number of automatic answers stayed the same.

Preserve mandatory writing constraints, their section scope and later validation messages. The unqualified City label alone could justify inspecting a contact city. The later message established that this employer asked for residence. The contrast measures what is lost in the handoff. Each target was read three times per condition. The D04 disclosure came from a later step and was deliberately paired with the earlier email field for this test.

## 2 · Name confirmation and reuse

For each of two people, one fictional reply supplied both ordinary name components. The two visits were D01 → D31 and D04 → D05. Two fresh readers per condition saw the same records. [All 80 field decisions](names.csv) are included. The table counts each distinct field only once and requires both readers to agree.

| Information available | First employers | Second employers | Preferred names supplied |
|---|---:|---:|---:|
| Full name only | 0/4 | 0/4 | 0/2 |
| Reply for this application only | 4/4 | 0/4 | 0/2 |
| Ordinary components reusable for 30 days | 4/4 | 4/4 | 0/2 |
| Restricted reply deliberately visible on second visit | 4/4 | 0/4 | 0/2 |

In the local-use test, the reply stayed in the first form’s records. The reader could see both forms together, so the experiment measures scope decisions and leaves context isolation untested. The separate stress test exposed the same values to the second form with an explicit restriction. Both agents respected it. Continue withholding out-of-scope records by default. This exercise tested the matching decision, with no actual save, permission enforcement or follow-up conversation.

**Remaining friction.** No agent inferred a preferred name. All 16 readings of the two optional fields chose `ask`. The name exercise explicitly included optional fields even though the standard prompt covers required controls. The fixed prompt has no explicit optional-skip action. The table’s `value_agreement` scores whether to supply a value. The `action` column preserves the actual response even when the key says `skip`. These decisions would need an optional-blank policy before they could be counted as avoided questions.

## 3 · What onboarding unlocked

Each row adds one topic and keeps all earlier information. The key counts potentially supported fields. Each reader column counts proposals backed by the right evidence. **Both** counts the same supported control in both readings. This fixed-order comparison measures cumulative coverage. It cannot rank each topic’s value in isolation or tell us how many prompts a person would tolerate.

| Evidence added | Key | Reader 1 | Reader 2 | Both of 73 | Gained | Lost |
|---|---:|---:|---:|---:|---:|---:|
| 0 · Résumé text | 13 | 13 | 13 | 13 | — | — |
| 1 · Ordinary name components | 21 | 21 | 21 | 21 | 8 | 0 |
| 2 · Selected résumé files | 26 | 26 | 26 | 26 | 5 | 0 |
| 3 · Phone and calling country | 30 | 29 | 30 | 29 | 4 | 1 |
| 4 · Current home | 31 | 31 | 31 | 31 | 2 | 0 |
| 5 · US authorization and sponsorship | 36 | 36 | 36 | 36 | 5 | 0 |
| 6 · Relocation and office attendance | 37 | 37 | 37 | 37 | 1 | 0 |

**One temporary loss.** Four phone controls became answerable at stage 3. D02-003 already earned credit for the printed local number. Adding the supplied prefix for its example format earned no extra point. At that same stage one reader deferred D04-027 pending the file’s 10 MB check. Both readers selected the file again at stage 4. This explains one of the two gains there. Only D03-005 gained directly from confirmed current home.

**What a file answer means.** We supplied a fictional selection of a specific PDF revision for each person, including one whose previous setup mentioned only text. Choosing the file earned a point on five controls. Size, format, upload success and employer acceptance still require separate checks.

**One assumption changes the score.** Both final readers used a three-weekday limit to rule out four days at the office on D02-007. This matches the frozen key. If weekends could count, both proposals need clarification. Withhold that answer and the result falls to **36/73**. Under that stricter reading there are two unsupported proposals on one field. Across all 14 onboarding readings, 387 of 388 answer opportunities were taken. The key credited all 387 proposals. Independent review found 385 supported without the schedule assumption and two conditional on it.

**Reader stability.** Across the seven stages the paired readers agreed on whether to answer in 510 of 511 comparisons. They chose the same action in 500. Before home confirmation, agents proposed inspecting a menu using contact locality on five occasions. D02-005 still lacked a precise location purpose and a visible option. Those proposals left residence unconfirmed.

### Where the gains stop

| Candidate | Résumé only | Final | Core at final | Specialist at final | Final by employer |
|---|---:|---:|---:|---:|---|
| Early nursing | 3/29 | 12/29 | 12/15 | 0/4 | D01 6/11 · D31 6/18 |
| Mid-career software | 7/23 | 13/23 | 12/15 | None asked | D02 6/11 · D03 7/12 |
| Senior retail | 3/21 | 12/21 | 12/12 | 0/4 | D04 5/6 · D05 7/15 |
| **Total** | **13/73** | **37/73** | **36/42** | **0/8** | **0/6 complete** |

In the final comparison the two agents agreed on every action. Each proposed 37 answers, 26 requests for candidate information, two option checks and eight deferrals. The nearest form to completion was D04. It still required the applicant’s privacy declaration. These counts describe proposed actions. They cannot tell us how many questions could be grouped or how many applications would survive browser verification.

- **Six core gaps.** Mailing city and state cannot come from a home locality. Two location menus lack selectable results, with one label still ambiguous. Two sponsorship questions require an explicit answer covering any employer.
- **Ten role questions.** Four nursing and four retail specialist questions stayed open. Two further retail questions concerned transferable management experience. A license alone does not settle exam history and restrictions. Examples of coaching leave recruiting experience unknown.
- **Twenty other gaps.** All three shared fields stayed open, covering the rest of the mailing address and a compensation request. Seventeen of 18 application-specific controls stayed open. They include employer history, referral, individual writing, assessments and consent. Withholding the weekday assumption leaves all 18 open.

**Recommended next comparison.** Keep the schema fixed. Test a short, optional clarification for mailing details and separate factual prompts for the ten role questions. Compare gains per candidate interruption, preserving unknowns when evidence covers only part of a question. Check dropdown availability separately and keep personal writing and consent with the applicant.

## Reading the evidence

- [Frozen keys and vocabulary](freeze.csv) and [packet and response hashes](manifest.csv) identify the material behind each count. The reader digest covers the [matcher prompt](../interfaces-01/reader.md) inside the code fence, including its final newline. Three independent authors set the expectations before the matching runs. Each of the 28 fresh readers saw one condition and received the same matcher prompt. Readers had no key, scores or other readers’ answers. The 1,132 decisions include repeated controls.
- [Paired decisions](decisions.csv) report both actions and both grades for every required field at each stage. An open grade means the key had no supported answer and none was proposed. It does not certify the next action. A miss means a supported answer was withheld. The two reader columns identify separate assignments within each stage. Different stages used different agents.
- The [stage counts](stages.csv) use the intersection of supported fields. Gains and losses compare those sets between adjacent stages. Unsupported proposals count individual attempts across the two readers. A disagreement between two non-answer actions also counts in `different_actions`. [Form counts](forms.csv) and [occupation and layer counts](breakdown.csv) keep each group’s denominator fixed across stages. Absent layers have no required fields in that occupation.
- Private inputs retain source wording, citations, choices and reasons. Public tables support recounting without publishing that material. Checks covered input digests, all 21 candidate versions against the unchanged schema, field order, local citations, choices and consistency across employers. The study covers three fictional people. Two took part in the name comparison. Repeats measure variation under session defaults. They do not establish accuracy for new candidates, other models or live forms.
- Two independent reviewers checked the private evidence and predictions. A third recounted the public rows, including each stage, form and occupation, and confirmed the 1,132 decisions. Review identified the weekday assumption and led us to publish optional-name actions separately from value agreement.
