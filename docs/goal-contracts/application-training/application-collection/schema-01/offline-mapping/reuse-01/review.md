# How the evidence was graded

[Results](README.md) · [Protocol](protocol.md) · [Decisions](fields.csv)

## Independent readings

Six fresh agents established expectations for 10 forms each using both profiles. We sealed those decisions before starting 12 independent answer readers. Each reader saw 10 different candidates, five original and five enriched. No reader saw both conditions for a form or the second employer for that candidate. The 60 forms had identical questions, hints and numbered options across conditions. We used the host defaults. Exact model build and reasoning effort were not independently recorded.

Six other agents checked the proposals against the evidence and keys. The displayed sides were randomly swapped for each question. Judges saw which records were available, so they could sometimes infer the condition. Four additional agents examined disputed country, location, education and compensation rules without seeing the original predictions. The manager resolved differences. A correct answer needs both applicable evidence and a way to express it in the supplied control. Usable negative answers count even when a role appears unsuitable.

## Adjudication

Key builders initially found 319 and 401 usable values. Readers proposed 316 and 396, before evidence checks. The reviewed expectations support 318 and 390. Readers earned credit for 316 and 386. Eleven enriched proposals failed review. Ten were proposed control entries and one was a proposed value awaiting menu evidence.

| Cases | Decision |
|---|---|
| D07-014/015, D22-009/010, D42-013/014 | Asking about the role country without an explicit country in the eligibility question or resolved antecedent left scope uncertain. Three enriched proposals were rejected. The other three requests for clarification stand. |
| D17-013, D20-017, D33-018 | A US visa example was the only country clue in the question. Reviewers disagreed. We excluded all three proposals. Accepting those examples would add three fields and zero forms. |
| D10-013/014 | The candidate explicitly specified the intended work base, independently establishing the country referenced by the next questions. The country menu itself remains unverified. |
| D24-008/010/011 | Home and a refusal to move do not strictly confirm the intended work city. We rejected that proposal despite the first review. The incompatible office requirement does permit a negative answer. Ordinary sponsorship need in an explicitly named country does not assert a filing or visa type. |
| D32-017/018 | A home locality does not establish the city and state for a separately requested street address. Both proposals failed, including the tentative state value. |
| D36-020, D28-011 | A future degree and a work schedule do not guarantee present enrollment. The enriched affirmative failed. A single certificate does not establish the highest attainment. Both readers left the certificate question open. |
| D42-019 | The form asks for the closest major. The enriched reader chose the residual category despite a closer option. This was the only lost supported answer. |
| D21-013 | The reader reproduced an explicit minimum at its original precision in a free-text requirement field, without converting it to annual pay or total compensation. This follows the [earlier pay review](../../phase-05k-extension/README.md). The first reader missed it. |
| D03-012, D06-014, D48-011 | The original and enriched readers missed the proximity negative. Two enriched readers also missed a decisive negative for present authorization and an affirmative supported by an explicit need for employment visa sponsorship. |
| D53-005 | An explicit statement about keeping an existing home base corroborated the résumé locality. An ordinary location entry is supported in both readings. It does not establish a street address. |

The reviewed evidence category stayed the same on 596 requirements. Of those, 584 kept the same outcome, one became supported, ten went from open to rejected and one from supported to rejected. The country and intent calls reflect a conservative judgment after review. Before the final scope checks, graders accepted 394 enriched entries and 12 complete required sets. The seven additional rejections on country or work city plus one on enrollment reduce those counts to 386 and 11. These are judgments about sufficiency of evidence. They do not show that every excluded value was factually false.

## Remaining evidence gaps

All 11 newly supported values still awaiting an option were locations. The full text for D18-015 includes a matching state omitted from the short numbered list on both sides. D32-018 also has a matching state in the archive, but lacks evidence for the address purpose. Keep the primary option set unchanged. D08-011, D40-013 and D46-018 deserve follow-up after their triggering selections. They lack required markers and are outside the 679-field score. The full workflows remain untested.

## How to read the tables

- [Manifest](manifest.csv) identifies the two employers per candidate, the initial revision, added record count and SHA-256 digests of the shared candidate bundle and question packet. Sixteen initial visits already included a confirmed current home and four had a current authorization answer. Every added candidate statement is hypothetical.
- [Paired fields](fields.csv) keeps the initial key, reviewed expectation, proposal and reviewed result separate. A ready result is usable offline. A menu result needs additional control evidence. Open means no proposal and error means rejected. Added citations record which new facts the reader referenced. A plus joins multiple inputs. The review columns mark changes or reviewed disputes. Final means manager adjudication.
- [Group scores](scores.csv) use actual for supported control answers, knowledge for those answers plus known values awaiting menus, and potential for evidence available under the reviewed key. Form counts in each layer require every field in that layer only. [Occupation detail](occupations.csv) includes zero-denominator groups.
- [Paired reuse](reuse.csv) counts newly usable answers citing additions on each form. Shared inputs intersect the linked citations across the two employers. Location components count as one home confirmation. Current and future sponsorship stay distinct. One work statement may cover several different conditions. A citation alone cannot prove which input caused a gain.

Private evidence remains outside Git. The sealed input and key manifest has SHA-256 digest `2ec71bede72ef5300c79d8007bb0811bcff9be71832278babdf91b1e327e85d3`. The 120 reader outputs have manifest digest `23c22e0ff351faf58cabe19b1c7495316677b58890560d7d6dadb16773fcbdbd`. Public tables permit a recount. Regrading or rerunning the experiment requires the private records.
