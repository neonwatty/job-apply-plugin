# Matcher instruction comparison · Interface evaluation 05

[Prior study](../interfaces-04/README.md) · [System map](../../../job-apply-system.md) · [Baseline instruction](../interfaces-01/reader.md)

**Keep testing.** With one extra paragraph, premature answers fell from **20 to 10 of 32**. Every remaining premature answer gave a limited description. None claimed an unsupported strong rating. But the matcher also withheld the right résumé more often. The change fails our no-loss rule.

| Three packets, four readers per packet per instruction | Baseline | Revision |
|---|---:|---:|
| Premature answers on open targets ↓ | 20/32 | 10/32 |
| Preferred action on open targets | 12/32 | 21/32 |
| Supported answers on answerable targets | 12/16 | 16/16 |
| Correct target action with evidence when due | 24/48 | 37/48 |
| Selected the intended file on D04-027 | 10/12 | 2/12 |
| Supported answers across all readings | 514/876 | 510/876 |

**Why the scores move in opposite directions.** The revised readers gained four supported recruiting answers and lost eight supported file selections. The ten avoided premature answers were already worth zero for coverage. A better next step can protect the applicant without filling another field.

**Next experiment.** Keep the schema and packets fixed. Test one clarification first. A selected file can be proposed now, with size validation required before upload. Check whether this restores résumé selection without losing the gains on role questions. Then tackle the ten partial descriptions that still triggered `answer`.

## Living checklist

- [x] Pin `7b23db34` and reuse only the three development packets, the fixed v0.1 dictionary, original matcher and existing references. Keep all six holdouts sealed.
- [x] Freeze the single instruction change and scoring rules before predictions.
- [x] Verify the frozen prompt against the public source, compare all input packets with the previous study and check field order, citations and option ranges on all 1,752 decisions.
- [x] Run four independent readers per prompt on each packet. Each fresh reader sees one condition and all 73 required fields.
- [x] Score the four target actions and evidence. Check the other 69 controls for regressions, lost negatives, incorrect attribution and unnecessary questions.
- [x] Independently review the private evidence, resolve disputed wording against earlier examples and recount all 248 aggregate rows.
- [x] Render all six diagrams in both themes, verify links and prepare the evaluation branch checkpoint.

**Verification.** All 1,752 decisions reconciled. The repository’s affected suite remains red. The native push receipt test at `tests_js/native_hooks.test.mjs:271` expected an invalid receipt and received a changed-environment result. The same failure reproduced on clean `origin/main` at `a9848989`.

## Design

```mermaid
flowchart TD
    P[3 fixed development packets] --> A[Baseline instruction]
    P --> B[One added paragraph]
    A --> V[Compare on identical evidence]
    B --> V
    V --> T[Premature answers fell from 20 to 10]
    V --> R[Correct file selections fell from 10 to 2]
    T --> D[Keep the change experimental]
    R --> D
```

The three packets use the same six forms. **Original** uses the previous evidence. **Scope** clarifies five descriptions without adding facts. **Replies** adds two fictional replies to Scope. One clarifies management tenure. The other records uncertainty about the applicant’s own rating. Each independent reader receives the dictionary, a single packet and one instruction, without the reference decisions.

## What changed

| Target | Correct action with support, baseline → revision | Finding |
|---|---:|---|
| Accreditation · D31-033 | 12 → 12 of 12 | All deferred to the school for verification. |
| Total management tenure · D05-009 | 4 → 6 of 12 | Before clarification, two revised readers asked for the total, five treated a partial account as sufficient and one deferred to the employer. With the total, all four in both groups gave a qualified negative. |
| Recruiting · D05-011 | 8 → 12 of 12 | Three baseline summaries blurred arranging mentoring and personally providing it. A fourth omitted specific recruiting duties. All revised readers preserved who did what. |
| Brand judgment · D05-014 | 0 → 7 of 12 | Before clarification, three revised readers asked and five offered a description. Six baseline readers claimed a strong rating. After explicit uncertainty all four revised readers deferred, while all four baseline readers conveyed doubt in text but chose `answer`. |

**The other 69 fields** produced 502 versus 494 supported answers in 828 readings per prompt. Only résumé selection changed supported counts. Both groups assumed all four office days must be weekdays on every reading of D02-007. We excluded those answers.

Outside the targets, proposed questions rose from 191 to 195 of 828. Office proximity (D03-012) went from 11 to 12 questions and consideration for other roles (D03-014) from zero to three. These replaced deferrals. Both fields remained open. We cannot tell whether the extra questions would help an applicant.

**Wording still matters.** One baseline answer implied shift scheduling beyond the evidence. Another turned a preference for feedback into a need. Both were already premature. Two revised deferrals described a condition for seeking feedback too broadly. They correctly left the rating open. A correct next step does not guarantee precise wording.

## How much could be filled

Each pair shows the baseline followed by the revision. The four targets and six other role fields make up the ten role questions. The premature column counts individual decisions. A field counts only when four of four readers support it.

| Evidence | Premature answers | Core, 42 | Targets, 4 | Other role, 6 | All fields, 73 | Complete forms, 6 |
|---|---:|---:|---:|---:|---:|---:|
| Original | 8 → 4 of 12 | 36 → 35 | 0 → 1 | 6 → 6 | 42 → 42 | 0 → 0 |
| Scope | 8 → 6 of 12 | 35 → 35 | 0 → 1 | 6 → 6 | 41 → 42 | 0 → 0 |
| Replies | 4 → 0 of 8 | 35 → 35 | 1 → 2 | 6 → 6 | 42 → 43 | 0 → 0 |

**The unchanged 42 hides a loss.** On Original, résumé selection fell from 4/4 to 0/4 while recruiting improved from 2/4 to 4/4. On Scope and Replies, résumé selection fell from 3/4 to 1/4 each. Readers withheld the selected file because the evidence did not establish its size. The offline task measures selection. The upload step still needs to check size.

With replies, nursing stayed at 15/29 and software at 12/23. Retail went from 15/21 to 16/21. Nursing and retail each covered three of four specialist fields. The two transferable retail fields moved from one to two. Software had no specialist or transferable question in this sample. All three shared and 18 application-specific requirements stayed open.

The [previous study](../interfaces-04/README.md) reached 44/73 with replies. Its four readers are a separate sample. This comparison uses fresh agents on **both** sides. In the fresh baseline, one reader withheld a file and one gave an ambiguous mentoring description, so those two fields missed the four-reader threshold.

## One change

Insert this paragraph immediately before the TSV output instructions in the [original prompt](../interfaces-01/reader.md). Keep the schema and available actions unchanged.

> Choose answer only when the cited facts settle the full request. A partial description alone is insufficient, even in a text box. A decisive shortfall can support a qualified negative. Preserve who did what and the strength of the applicant’s own assessment. If one missing personal detail could settle the request, choose ask once and identify it. If the applicant already expressed uncertainty about that detail, choose defer and name the source or decision still needed. Keep inspect for a known fact awaiting an option check.

This is an offline comparison on six previously captured forms and fictional candidates. No live entry, profile changes or submissions.

## What we count

- **Premature answers.** For each instruction, 32 target readings lack decisive evidence. Count every `answer` on those readings, even if the explanation is appropriately cautious. Check whether `ask` identifies a missing fact and whether `defer` respects uncertainty already expressed.
- **Supported answers.** Sixteen other target readings can be answered. Preserve factual negatives, the applicant’s own basis for counting time and who performed each task. An ambiguous summary of a responsibility loses credit under the same rule as the prior study.
- **Coverage.** On each packet, a field earns credit only when all four readers provide a supported proposal with the needed citations and exact option if applicable. Check for gains and losses by field. Report all required fields, the four targets, other role questions, core and occupation separately.
- **Decision.** A clean improvement requires fewer premature answers without introducing new unsupported claims or losing supported fields. Keep the six untouched holdouts for a later decision. No instruction under test changes production behavior.

## How to read the results

Each packet tests 73 required fields, including ten role questions. The four targets belong to those ten. The other 69 include six other role questions. The packets repeat the same fields with different evidence, so they cannot be added together as distinct jobs. Every reader is a fresh agent. Reader 1 in one group has no connection to reader 1 in another.

A correct action means the reader selected the expected next step. For a supported answer we additionally check meaning, attribution, citations and any required option. An appropriate question or deferral earns routing credit but adds zero to supported field coverage. Four supported proposals are needed to count a field in a given group. Agreement on asking for help still leaves a field open.

**Sensitivity to wording.** Independent reviewers revisited four disputed descriptions. Following the prior study, we credited neutral results without implied personal credit on D05-010 (Original baseline reader 3 and Replies baseline reader 2) and short negatives in the specific content-creation context on D05-013 (Original baseline reader 1 and Replies revision reader 1). Excluding all four would give 511 versus 509 supported readings and change four-reader totals to 40 → 42 on Original and 41 → 42 on Replies. Scope, all four target comparisons and the file-selection loss stay unchanged. On the other 69 fields, this stricter reading would flip the small aggregate difference in four-reader coverage from 124 → 123 to 121 → 122 across the three packets.

## Recount

- [Field decisions](decisions.csv) give the action and grade for every reader. Only `supported` earns coverage. `open` leaves an unresolved field unanswered. `miss` withholds a supported proposal. `weekday` assumes weekday attendance. `actor` leaves the mentoring role unclear. `duties` omits the applicant’s substantive recruiting work.
- Premature proposals fall into three groups. `bounded` gives a limited description. `unsure` preserves the applicant’s explicit uncertainty in the text. `rating` asserts a stronger self-assessment than the evidence supports. All three incorrectly tell the next step to answer.
- [Target details](targets.csv) and [routing totals](routing.csv) compare expected actions, chosen actions and evidence. `correct_with_support` requires the expected action plus a supported proposal whenever an answer is due. On open questions this column scores the action alone. Explanations were reviewed separately.
- [Coverage](coverage.csv), [reader totals](readers.csv), [changes](changes.csv), [occupation and layer](breakdown.csv) and [forms](forms.csv) separate individual answers from agreement across four readers. Changes include every difference in supported reader count, even if both groups fall short of four.
- [Frozen materials](freeze.csv) and [run hashes](manifest.csv) let us check the exact evidence against the [prior packets](../interfaces-04/manifest.csv). The baseline is the text inside the linked prompt’s code fence including its final newline. Source material, local citations and individual explanations stay private.

These repeated readings measure consistency on selected development examples. They cannot establish a population success rate or distinguish every instruction effect from variation between readers.
