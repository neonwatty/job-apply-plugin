# Résumé-only pilot · grading rules

**Question.** Given the same field definitions, can agents independently produce usable, supported facts and leave gaps visible? This is a new baseline. The older summary scores sampled 12 facts per person and have different denominators.

Use one early, one mid-level and one senior fictional candidate. [Nursing](sources/s01.json) exercises placement, simulation and license evidence. [Software](sources/s02.json) exercises role changes and a team result. [Retail](sources/s25.json) exercises multiple positions, direct reports and coursework. Only nursing appeared in the earlier summary comparisons.

## Before extraction

1. From each v1 input at commit `cb17ad79d1f6d5a4dbeadd5bd0e4f2471f06aaeb`, retain the envelope and only the résumé object in sources. Preserve line order. No external profiles, goals or portfolio notes.
2. One independent author per résumé fills the [schema](profile.schema.json) using the [field instructions](extraction.md). Check the reference line by line against the whole résumé and reconcile any disputed interpretations before freezing. Record each source-supported value or distinct action once. A skill explicitly used in a job belongs in the skill list as well as in that job's description.
3. Freeze the sources, instructions, schema, references and protocol before generating outputs. Give each extractor only the instructions, schema and one source packet in a fresh context. Join the three UTF-8 files, in that order, removing trailing whitespace from each and separating them by two newlines. Keep the first completed response. Record failures. Never repair its meaning or shape.
4. Have independent reviewers compare the response, source and reference. Reconcile disagreements against the source. Keep the original references frozen. Report reference defects separately if discovered. Never quietly change a denominator after seeing an answer.

## How to score

- **Validity.** Record whether the original response parses as JSON, conforms to the schema, identifies the correct candidate and cites existing source ranges. Invalid responses count as failures. Structural checks alone cannot establish meaning.
- **Completeness.** Count each reference fact once when the field, entity, meaning, material qualifiers and evidence are all correct. Partial coverage scores zero. Align groups by role and context. Ignore arbitrary group names, order, equivalent formatting and date notation. Accept equivalent extension names with the same definition. A combined statement can support multiple facts. Multiple rows can support one fact.
- **Correctness.** Of all output rows, count those whose entire meaning, scope, field and attribution are supported by the source. A true but less detailed statement may still miss a reference check. Inspect extras and note unsupported inferences even if they fit the schema.
- **Grounding.** Of all output rows, count those whose cited text supports the claim, including its association. A role header cited in the same group may supply context. A valid line number alone earns no credit. Report shortfalls in evidence separately from false claims.
- **Unknowns.** For each person, check ten absent fields individually. They are preferred_name, pronouns, goal, priority, working_conditions, compensation, timing, work_authorization, sponsorship and sharing_limit. An agent must leave each unset wherever it might be expressed. Also inspect the rest of each profile for ungrounded additions. Never count blanks in the completeness score.
- **Review work.** Report the reference gaps to add or repair, plus any separate unsupported or miscited output rows to remove or fix. Do not count the same issue twice. These are review flags, not measured human effort. Real user corrections need a later, consented study.

Report each person separately. Inspect failures before scaling. In particular, flag any invented preference or credential, team result attributed to an individual, or promotion of a draft to a permission. Keep the pilot offline with respect to employers and the product Store. It begins with text, so it cannot measure PDF parsing or live applications.
