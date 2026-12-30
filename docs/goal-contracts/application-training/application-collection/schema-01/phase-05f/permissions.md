# Which questions could a candidate answer once?

[Report](README.md) · [178 decisions](permissions.csv) · [By occupation, category and layer](permission-groups.csv)

The 178 requirements on 49 forms were blocked by the [fictional grant](../phase-05/scenario.md) after the three setup confirmations. **All remain unanswered.** Two independent agents read each recorded question and its context. They agreed on 175 categories and 176 routes. Both saw the existing interpretation and blocker reason. The five disagreements were resolved before counting.

| What the employer asks | Potentially reusable under a separate grant | Check scope or state first | Applicant decides | Total |
|---|---:|---:|---:|---:|
| Authorization to work | 27 | 6 | 0 | 33 |
| Sponsorship | 25 | 10 | 0 | 35 |
| Other or combined immigration and proof questions | 0 | 17 | 0 | 17 |
| Other eligibility | 7 | 2 | 5 | 14 |
| Sensitive or third-party disclosure | 0 | 0 | 16 | 16 |
| Consent or contact choice | 0 | 1 | 12 | 13 |
| Acknowledgment or attestation | 0 | 1 | 15 | 16 |
| Work commitments | 0 | 0 | 16 | 16 |
| Applicant writing | 0 | 0 | 10 | 10 |
| Other judgment | 0 | 0 | 8 | 8 |
| **Total** | **59** | **37** | **82** | **178** |

## Implication for the product

- **59 fields across 37 forms** could merit a scoped reuse test. The 52 authorization and sponsorship questions still depend on country, employer, time horizon, wording and an explicit candidate answer and grant. The other seven are age thresholds. A future test can use a directly confirmed threshold and as-of date. Avoid collecting a full birth date for this purpose. These 59 fields include 11 candidate and topic combinations that occur at both employers. A repeated topic still needs a scope check.
- **37 require context.** A generic sponsorship answer may miss a transfer, renewal, proof request, employer-specific definition or jurisdiction. Check the actual condition before asking the applicant. A profile URL alone cannot establish that it has already been entered on a live form.
- **82 stay with the applicant.** Keep choices such as disclosures, attestations, consents, commitments, personal assessments and original writing separate from reusable facts. Group related review items without preselecting an answer.

As an upper bound, clearing every one of the 59 fields in isolation would remove the last required gaps on just **one** additional form, D39, which needs authorization and sponsorship. D39-013 relies on the preceding question for the country. Requiring the jurisdiction in the sponsorship question itself lowers that bound to zero. Including all 37 contextual fields brings the ceiling to one in either reading. Only five forms have all their remaining required gaps inside this entire 178-field set. These are arithmetic bounds on the prior setup run. No hypothetical answer earns completion credit.

## How the categories were resolved

D22-009 depends on the role country, so it needs clarification. D26-012 asks about an employer-initiated case. D49-014 and D51-007 ask about a broader immigration-related benefit. Those three belong with the contextual immigration questions. D44-016 needs a check of actual entry and link validity before any applicant attestation. The 85 questions across the first three rows include three questions about proof or visa need outside the earlier set of 82 controls carrying explicit authorization or sponsorship codes.

Seven demographic controls on D38 and D47 carry a required marker and offer a decline option. The user can decline disclosure. Choosing that response still belongs to the user. D54-020 displays a consent notice followed by a required text box. A separate yes/no consent choice follows it. Keep both observed controls and clarify what the text box expects. No website validation was attempted.
