# Why the résumé alone answered 13 of 73 required fields

[Extractor and onboarding pilot](pilot-02.md) · [Frozen comparison](pilot-02c.csv) · [Résumé selection](../synthetic-v1/profile-v1/protocol.md)

**The same 13 fields were answered with independently reviewed inputs and with agent-extracted inputs.** A fresh replay reproduced all 576 decisions across the four comparisons byte for byte. On these six development forms, substituting the reviewed references recovered zero additional answers.

## What the score measures

A field earns credit only if the matcher can produce the exact supported response in the form’s requested format and scope. The six forms required 73 active controls, including five file choices and two email confirmations. Eight more required controls belonged to optional work and education entries that had no active rows. No voluntary demographic question inflated the denominator. Hidden branches could add requirements later.

**62/62** measures recovery of the selected reference facts. Of those, 48 describe work or education. No active required control asked for any of those exact history keys. The forms requested some of that information in optional sections and asked broader questions about qualifications. The remaining 14 facts describe identity or contact details. Six distinct facts supplied the 13 answers across repeated forms.

| Occupation | Reviewed facts | Work or education | Distinct facts used on required fields | Required answers | Required core answers |
|---|---:|---:|---:|---:|---:|
| Nursing | 9 | 5 | 1 | 3/29 | 3/15 |
| Software | 23 | 17 | 4 | 7/23 | 7/15 |
| Retail | 30 | 26 | 1 | 3/21 | 3/12 |
| Total | 62 | 48 | 6 | 13/73 | 13/42 |

The three short fictional résumés contain all 32 lines from the original résumé sections. Separate search notes and a software portfolio were excluded by design. Only the software résumé contained a phone number. These cases demonstrate specific failure modes. They cannot estimate coverage for the broader applicant population.

## Where all 73 fields went

An independent reader checked the required counts against the captures. A second reader reviewed the résumés and questions without seeing scores. A third checked how the résumé inputs were built.

| Required control | Count | What the evidence supports |
|---|---:|---|
| Answered directly | 13 | Eight email entries, two full names, two phone numbers and one LinkedIn URL |
| Given and family names | 8 | Four forms ask for two components. The extractor preserves an unlabelled full name intact. Both component pairs in the separate replies agree with the original full names. |
| Résumé attachment | 5 | Reading résumé text gives no instruction to attach a particular file revision. |
| Phone and dialing country | 4 | Neither of the two candidates asked for these pairs supplied a number. A city alone cannot identify a phone record. |
| Address and location | 7 | Four mailing fields, one city picker, one generic location picker and one current location text field. All three headers include a contact locality. |
| Work eligibility or sponsorship | 7 | None of the three résumés supplies a scoped declaration. One question also carries an attestation. |
| Occupational or transferable experience | 10 | Four clinical and six retail prompts require interpretation. The current matcher defers these topics. |
| Other employer questions and actions | 19 | Includes personal disclosures, schedules, pay preferences, consent, original writing and a requested exercise link. |

**Evidence can still help on deferred fields.** Nursing school completion leaves accreditation unresolved. An active nursing license alone does not establish every assertion in the combined exam and unrestricted-license option. Four retail text areas have useful evidence about management, budgets, training or inventory. The résumé does not establish every part of the questions, including full profit and loss responsibility. Use that evidence to narrow a follow-up.

### What a reader could propose

The blind reader identified **13 more candidate entries** from text alone. Eight are plausible name components. Five reuse a city or state from a header for two mailing fields, one city picker, one generic location picker and one current location field. These are suggestions. Mailing and residence may differ, and neither picker exposed a usable choice in the capture. They receive no automatic answer credit. A proximity judgment and partial occupational drafts also stay out of the total.

## Isolated replay

Keep the forms, original reviewed profiles, field dictionary, scoring key and TypeScript matcher fixed. Start each comparison from the same baseline. Supply only the indicated facts from the existing fictional reply bank. Reuse the independently checked name grants for each source, value, revision, recipient and date. Check all 73 required occurrences for credited answers, losses and unsupported values.

| Additional evidence supplied | Nursing | Software | Retail | Total | Gain |
|---|---:|---:|---:|---:|---:|
| None | 3/29 | 7/23 | 3/21 | 13/73 | 0 |
| Confirmed name components | 7/29 | 7/23 | 7/21 | 21/73 | +8 |
| Selected file revisions | 4/29 | 9/23 | 5/21 | 18/73 | +5 |
| Both | 8/29 | 9/23 | 9/21 | 26/73 | +13 |
| Both and confirmed current location | 8/29 | 10/23 | 9/21 | 27/73 | +14 |

Only the current location text field gained an answer from that last addition. One city picker moved from asking the candidate to inspecting the options. Each comparison retained every original answer with zero unsupported required answers. None completed a form.

These controlled comparisons answer what would happen **if supplied**. They bypass question selection. The [earlier onboarding study](pilot-02.md#results) measured what the agents actually elicited. Its 18 and 26 totals included different fields. No files were uploaded, no live forms were visited and the six holdouts stayed sealed.

## Recommended measurement

Keep all 73 controls in the end-to-end score. Report three outcomes separately for the next study.

1. **Direct answers** with supporting evidence and correct scope.
2. **Proposals for confirmation** measured by how many the candidate accepts unchanged, corrects or declines.
3. **Remaining candidate work** measured in actual question groups and interactions, with unanswered controls and owner decisions visible.

Test the name, file and location confirmations first. Track whether each prevents repeated questions at the second employer. Use the occupational evidence to ask only about the missing claims.
