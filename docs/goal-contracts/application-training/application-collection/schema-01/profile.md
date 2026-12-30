# Candidate facts and role evidence · v0.1

[Study](README.md) · [Field dictionary](fields.csv) · [JSON Schema](candidate.schema.json) · [Application decisions](contexts.csv) · [Demand matrix](demand.csv) · [Occupations](occupations.md)

Use this as a lookup vocabulary for an agent. The candidate may have missing, contradictory or out-of-date information. Recognizing a field answers what to look for. The agent still has to check the evidence, scope and permission for this use.

## Shared fields

The 59 families contain 71 addressable fields. The first nine appeared in required questions at 21 or more employers each. The next most common appeared at six. Keep common fields available to everyone and populate only supported facts.

| Family | Required / visible employers | What the agent should look for |
|---|---:|---|
| Email | 60 / 60 | Selected address and any separate confirmation control |
| Résumé | 56 / 60 | Approved artifact and exact revision for the application |
| Ordinary name | 56 / 56 | Supplied given, family and full forms with spelling and order preserved |
| Phone | 43 / 52 | An explicitly paired calling code and number, even on split controls |
| Present sponsorship | 42 / 43 | Applicant’s answer for the current employer action and jurisdiction |
| Future sponsorship | 42 / 43 | Independent future answer, even for a combined question |
| Current work authorization | 38 / 40 | Country, employer scope and applicable time |
| Locality | 36 / 43 | City, state, country or a whole place with its purpose |
| LinkedIn | 21 / 50 | Selected LinkedIn profile and whether the employer allows an absence response |

All 60 employers required some form of name and email. Four employers required legal names instead of the ordinary name. All 60 exposed a résumé control and four left it optional. A family can appear in a mixed question that needs more evidence. Employer counts alone therefore do not measure how many controls could be answered.

**Four targeted additions** are current employer, legal name, preferred name and total cash. They had required demand at two, four, three and one employers respectively. Check for these when relevant. Distinguish cash including bonus from base salary and commission-inclusive total. Keep the other 46 families available for targeted lookup, including education, employment episodes, professional links, timing, additional eligibility facts and location details.

In [demand.csv](demand.csv), employers counts any visible demand. Required, occupation, stage and two-letter occupation columns count **required demand only**, once per employer. Occupations is the number of distinct disciplines. Each stage has 20 examples. Each occupation has six. SW, ML, PL, FD, PM, MK, BS, PJ, RS and RN correspond to software, machine learning, platform, forward-deployed, product, marketing, B2B sales, project management, retail and nursing.

## What counts as evidence?

| Source in the dictionary | Evidence and limits |
|---|---|
| contact | An approved résumé, user-supplied profile or direct correction. Verify the selected contact method, purpose and sharing preference. |
| document | A managed file or approved text with its revision. Never choose a different file silently. |
| history, education | A dated episode from supplied materials or an explicit correction. Keep the same record ID for all parts of one episode. |
| applicant | Direct statement or confirmed saved answer in matching scope. Ask if conditions changed. A résumé cannot establish sponsorship, consent or willingness. |

A source in the dictionary describes where to start. Inspect the referenced passage and retain a pointer to its revision. Preserve separate records across jobs, addresses, credentials and periods. A new source cannot silently replace a confirmed correction.

### Example of an isolated fact

This fictional record illustrates the JSON structure. A letter in a source locator stands for an internal evidence reference.

```json
{
  "version": "0.1",
  "profile_id": "example",
  "revision": 1,
  "facts": [{
    "id": "fact-01",
    "field": "sponsor_now",
    "value": false,
    "state": "confirmed",
    "scope": {
      "purpose": "Employment sponsorship",
      "jurisdiction": "Example jurisdiction",
      "employer": "Example employer",
      "horizon": "Now"
    },
    "as_of": "2026-12-29",
    "sources": [{"source": "applicant", "revision": 1, "locator": "answer-A"}]
  }],
  "role_evidence": []
}
```

The record supports a present-tense interpretation in this exact scope. The future remains unknown. A combined question still needs a future answer. No permission to disclose follows from this example.

## Rules for candidate knowledge

- **State.** Omission or unknown means no usable evidence. Proposed facts await review. Confirmed facts may be considered after rechecking them. Absent means a supported explicit absence, such as no LinkedIn account. Ambiguous, conflicting and stale records retain evidence without an operative value. A false boolean is a real answer.
- **Scope.** Use the purpose, date, location, role, employer, time horizon and qualifications that affect meaning. Link address and phone components to the right record. Do not substitute nearby facts when scope differs.
- **Role evidence.** Retrieve an experience, credential, project, achievement, education or self-report record by subject and scope. Keep dates, units, measurement basis and source with the claim. Apply the employer’s question to evidence at decision time. A credential for one jurisdiction cannot establish status elsewhere.
- **Permission.** The schema stores no authority to share. Separately check permission for the exact fact revision, recipient, application and purpose. Missing permission means no disclosure. Keep consent, personal declarations and protected responses under applicant control.
- **Validation.** The JSON Schema checks shape, required sourcing and field value types. Also check unique IDs, real dates, matching horizons, ordered numeric bounds, relevant units, credential validity and whether source passages actually support each claim. Conflicts require review. An independently consistent profile still cannot verify a browser entry.

## Extending the vocabulary

First look for an existing field with a different output format or additional condition. Then look for an evidence record that can answer the request. Keep a genuinely new requirement unresolved with an example ID. Propose a new field only when a missing distinction changes the answer or a consequential question cannot be represented. Version the dictionary and retain the old references for comparison. The [earlier résumé-only schema](../../synthetic-v1/profile-v1/README.md) remains a separate experiment.
