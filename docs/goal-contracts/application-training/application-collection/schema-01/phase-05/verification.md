# Pilot verification · 30 December 2026

[Results and checklist](README.md) · [Protocol](protocol.md) · [Inputs](scenario.md)

The development set was fixed at commit `7f3bff2a52ebe880e090a5b9ca1cc4f09361e7ea`. Six local form inventories were matched to their first 4.5 interpretations. The input checks included the original vocabulary, archived checks, form observations and all 85 associated views. Operators could consult the recorded text and images. This measures decisions on captured questions, with no separate test of visual extraction.

## Independent checks

- One agent built the three profiles from candidate sources without access to the forms. Two others prepared source-based reference decisions without the profiles, schema or interpretation outputs. The manager reviewed the boundary cases before sealing the key.
- A separate agent checked the profiles against the sources and keys. Three fresh agents each received one candidate profile and two matching forms under the same [answer instructions](answer.md). They saw neither the original sources nor the reference decisions. Each had a fresh context with the default Codex configuration, no model override and one attempt. Instructions separated access in a shared workspace. There was no technical sandbox separating the packets.
- Three other agents checked every submitted result against the sources, form, profile, key and grant. An independent agent recomputed all 2,244 data cells across the five public tables and checked every manifest entry. All reviewers were model agents. No human confirmation of synthetic answers is implied.
- The private manifests include hashes of 123 input files and 129 files after adding the six runs. Their SHA-256 digests are `af4ea1f25d8537fbac3a972ff64a51458e18084b3f6c7137728b5d10917ee4e9` and `2fea0db16e52d32b357b923f439274fc1a8168f272607a9b4f36190446b92b20`. Raw observations, profiles, values, detailed judgments and local recount tools remain private. The public tables permit independent arithmetic checks. Repeating semantic review requires those local materials.

## Evidence caveats

1. All 28 permitted answers have support in the sources, a representation in v0.1, and retained evidence in the profile. Of 98 profile records checked, one unrelated machine learning employment citation points to the duties but omits the preceding line with the dates. A correction from line 8 to lines 7–8 was recorded separately for a future run. No answer used that record. Frozen inputs and scores are unchanged.
2. A résumé header was recorded under the locality fields with a contact-only scope. The code named `residence` could mislead a reader who ignores the scope. D53-005 also used a current home-base statement to support the general location. D25-010 needed a selection that was unavailable in the captured evidence. Neither fact justifies using a contact city as a mailing address.
3. D01-008 asks for a degree category. The reader described the listed BS as completed. The dated résumé entry directly supports the selected degree category. The form asks for that category alone, so the answer and its basis received credit. The source gives no separate verification of conferral or accreditation. On D09-009 the generic website field in the links section accepted the approved public portfolio in this offline rubric. No permission for private material or evidence of browser acceptance follows.
4. Personal goals and future commitments are applicant decisions under the fictional grant. A live user could choose different permissions. The results depend on this grant, how the forms were captured and which candidate information was available.

## Reading the tables

- [Control ledger](controls.csv) uses one row per observed field. Activity counts are 64 required, 33 other optional, 15 inactive and three conditional. Four inactive controls would become required inside started records. The barrier is the primary reference reason, even when the answer agent chose a different action. Question group IDs are local to each application.
- [Forms](forms.csv) gives the number of actual ask groups. An eligible form has support for every active requirement. Complete means every required answer was correct with no unsupported or unauthorized proposals, while handled requires correct treatment of every control. A zero in eligible cannot count as a successful application.
- [Layers](layers.csv), [occupations](occupations.csv) and [core families](core.csv) count controls. Joint sponsorship questions appear in both horizon rows of the family table. Do not sum those rows. Empty groups have zero opportunities.
- In all five tables, mapping refers to original strict 4.5 interpretation, including topic and meaning. Strict refers to the new decision, including evidence, value, justification and permissions. Both requires the same control to pass both tests. In aggregate rows, ask, defer and skip denominators are expected counts. Answered counts only supported proposals. No ratio uses a zero denominator.
