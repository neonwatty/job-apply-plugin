# Can the candidate profile serve as a universal application?

**Keep one vocabulary. Give each candidate a reusable profile and each employer a separate list of requests.** An agent can build a filled copy of a particular form by connecting the two. Store the answer to that occurrence with the application attempt. Save a new reusable fact only when the candidate confirms its meaning and scope.

[Study and checklist](README.md) · [System map](../../job-apply-system.md) · [Answer experiment](offline-mapping/reuse-01/README.md)

## What the 60 forms show

Each required control counts once under the [corrected reference](offline-mapping/repeat-01/corrections.csv). Exact match compares the codes shown to the answering agent with that reference. The final two columns use the enriched fictional profiles in the [paired results](offline-mapping/reuse-01/fields.csv). A usable answer has supporting evidence and a way to enter it in the recorded control. Browser acceptance and submission were outside the study.

| What the control asks for | Required | Exact match | Usable answers | Rejected proposals |
|---|---:|---:|---:|---:|
| One named profile field | 421 | 414 | 326 | 6 |
| Several named profile fields | 42 | 40 | 25 | 3 |
| Profile fields plus application context | 10 | 3 | 7 | 1 |
| Application context or evidence assessment only | 206 | 193 | 28 | 1 |
| **Total** | **679** | **650** | **386** | **11** |

Only **14 of 60** forms use named profile fields for every observed requirement. All 11 fully covered forms fall in that group. D25 still needed names and a location option, D29 a confirmed calling country and D56 a location option and total cash target. The other 46 forms require at least one context code. A contextual question can still be answerable from the profile. For example, an agent can compare a dated credential with an employer's licensing requirement. A privacy agreement needs a decision about the actual notice.

These groups describe requested codes. The [schema layers](phase-04-5/boundary.md) classify questions by purpose. For example, 15 requirements sit in the mixed layer, but only 10 combine profile and context codes. The other five combine profile fields. The earlier count of 462 profile-only requirements rose to 463 when D05-015 was corrected to base pay. The original study totals remain intact.

## What to reuse

| Record | Present evidence | What the agent needs |
|---|---|---|
| Observed application | 1,068 ordered controls. Each points to a captured view. The packets include 624 screenshots and 299 text snapshots. | Keep one occurrence per control with its section, step, wording, required state, repeated group, choices, choice coverage and source view. Preserve instructions and conditions visible in the source. |
| Interpreted request | The [mapping instructions](offline-mapping/repeat-01/prompt.md) use [71 profile fields](fields.csv) and [26 context codes](contexts.csv). [14 specialist topics](phase-04-5/topics.csv) guide evidence lookup. | Keep requested concepts distinct from supporting evidence. Preserve time, scope, polarity, alternatives, conditions and the source of each material qualification. |
| Candidate knowledge | All 71 IDs and value types agree with the [candidate JSON Schema](candidate.schema.json). It separates scoped facts from evidence such as credentials and projects. | Use confirmed values with their sources and record IDs. Keep unknown, explicitly absent and false distinct. Preserve corrections. |
| Answer for this attempt | The [reader](offline-mapping/reuse-01/reader.md) proposes a value with citations, marks missing menu evidence or leaves a gap. | Link each decision to the occurrence and profile revision. Track verification separately from the proposed answer. A personal choice stays local unless the applicant approves reuse within a defined scope. |

For example, 35 of the 42 multi-field profile requests combine just present and future sponsorship. A negative answer requires evidence for both periods under the applicable employer and country rules. Another form may ask them separately. Retain two facts and the wording of each occurrence. A single generic sponsorship answer loses information.

**One narrow distinction to test.** The dictionary defines `dial` as the calling prefix. The [variation catalog](variations.csv) records 19 required calling-country selectors. A prefix can belong to multiple countries. Keep the selected country tied to the phone record when the menu needs it. In D08 and D29, test whether the existing scope can express that link reliably before adding a field. D08 also lacks the menu evidence.

**The live plugin has a narrower inventory.** Its [readiness packet](../../../../../skills/job-apply/references/readiness.md) carries a control ID, role and required flag. Verification is recorded separately. The plugin uses [confirmed résumé facts](../../../../../src/contracts/workspace/resume-facts.ts) and [saved answer matching](../../../../../src/workspace-core/answer-match.ts). Keep research labels, instructions and candidate values out of the readiness packet. A future connection can associate the private request with the corresponding control ID and observation revision.

## Where the design needs testing

1. **Application extraction.** The [pilot](../pilot-01.md) compared readers and reconciled observations. The [mapping study](phase-04/prompt.md) supplied the field inventory. Its scores cannot tell us how often an agent misses a control when starting from the views alone. We found a consistent form packet format and no corresponding standalone application JSON Schema in this study. Of the 624 views, 299 have both an image and text and 325 have an image alone. Preserve their order and any later [menu evidence](phase-05i/README.md) as distinct versions.
2. **Candidate extraction.** The [parked résumé pilot](../../synthetic-v1/profile-v1/README.md) used a different schema. Its single sponsorship field and résumé locality need fresh review under the current [profile rules](profile.md). In the [reuse study](offline-mapping/reuse-01/protocol.md), 30 candidate pairs received matching additions, but 12 pairs started from different revisions. Comparing enriched records without regard to order, seven pairs still differed. Three differed on phone and calling prefix, four on LinkedIn. The reader saw a compact rendering of the records, without the full source pointers. We still need to test one identical profile across two employers and check source retrieval independently.
3. **Matching and answering.** All 11 rejected proposals and all four recoverable misses had the expected requested codes. One wrong major belongs to both counts. Conversely, 12 usable answers came from the 29 controls with differing codes. Exact codes alone cannot establish a sound answer. Core coverage was 333/399 and specialist coverage was 5/31. Keep both visible.

**Country scope deserves a controlled comparison.** In all nine country cases flagged in the [grading review](offline-mapping/reuse-01/review.md), the supplied interpretation or check mentioned the US. The original question alone left the country unresolved under the study rule. Reviewers rejected six proposals and agents left three questions open. A US role may be plausible, but the answer rule requires stronger evidence. The run cannot establish whether the interpretation caused the errors. In future, mark country as explicit, inherited with a source, or unresolved. Keep assumptions out of the observed question.

## Proposed next checks

Start with the three résumé pilot candidates and their [six existing development forms](phase-05d/pairs.csv). These are three pairs across four platforms. Together they contain 144 controls, including 73 required, 63 optional and eight required inside optional entries. Both multi-step forms in the development set are included. This small set lacks required controls that use both profile and context codes, so test those ten separately before drawing conclusions about them.

| Fictional candidate | Forms | Systems | Required / observed |
|---|---|---|---:|
| s01 · Early nursing | D01, D31 | Greenhouse, SmartRecruiters | 29 / 57 |
| s02 · Mid-career software | D02, D03 | Ashby, Lever | 23 / 31 |
| s25 · Senior retail | D04, D05 | SmartRecruiters, Greenhouse | 21 / 56 |

- [ ] **Extract the application first.** Freeze the existing inventories. Give independent agents only ordered, anonymized views, without the inventory, mappings, candidate or answers. Count missing, invented, duplicated and misgrouped controls, wrong requirements, omitted instructions and lost choices. Review disagreements against the actual views and distinguish absent capture evidence from reader mistakes. Report whole forms with every requirement recovered.
- [ ] **Recheck the candidate side.** Use the three [original résumé sources](../../synthetic-v1/profile-v1/README.md) to freeze independent v0.1 expectations. Compare a fresh extraction with those expectations for facts, scope, evidence and restraint around unknowns. Use one frozen candidate revision at both employers. Keep later replies separate.
- [ ] **Isolate downstream effects.** Compare answers with reviewed inputs, then replace only the application extraction, only the candidate extraction, and finally both. Separately test the nine country cases with the original and source-qualified interpretations. Hold the vocabulary and evidence rules fixed. Report lost and gained usable answers, rejected guesses, missing menu evidence and fully covered forms by core and occupation. Leave the six holdouts sealed.

## Recount

This audit used the development evidence at [e4fb3f8e](https://github.com/neonwatty/job-apply-plugin/commit/e4fb3f8e1be1e5cd78844df3b26459e40578ea54). We checked the frozen mapping inputs, the form-to-view pointers and the original and enriched profiles against v0.1. For each required occurrence, partition the corrected reference codes by membership in the field and context dictionaries. Join the field ID to the enriched result and compare the supplied mapping with the corrected reference as unordered sets. Count forms only after checking every required occurrence.

An independent review reproduced the four groups and the overlap of errors with exact matches. The [paired table](offline-mapping/repeat-01/paired.csv) gives the public reference totals. To check the overlap, use the first reading in the [three-run history](offline-mapping/repeat-03/history.csv). Required controls absent from the history matched in all three runs. Repeating the full join requires the private development packets. The six holdouts stayed sealed. No prompts, schemas or product behavior changed.
