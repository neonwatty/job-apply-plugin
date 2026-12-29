# Which questions do real job applications ask?

**Discovery complete · no new inventories captured.** [Phase zero results and recommended pairs](phase-zero.md) · [Coverage tracker](coverage.csv) · [Prior employer examples](../candidate-profile-guide.md#what-an-agent-should-look-for) · [Parked résumé pilot](../synthetic-v1/profile-v1/README.md)

Start with **six public forms**. For each of the three occupations in the résumé pilot, compare the same career stage at two employers using different application systems. Bring back the forms, coverage gaps and first examples of what a user would actually need to supply. Review that evidence before expanding or designing the application schema.

## Why collect again?

The [earlier review](../candidate-profile-guide.md#what-an-agent-should-look-for) surveyed ten Greenhouse forms from eight employers. Nine offered a LinkedIn field and three required it. That distinction matters for deciding when to ask. The [five private inventories](../README.md#evidence-from-earlier-applications) retained 119 identifiers without the full wording and choices. Neither source provides a cross-platform inventory. Use those links as leads and those gaps as questions to investigate. Start the new count at zero.

The [résumé baseline](../synthetic-v1/profile-v1/runs/resume-001/README.md) is frozen. We want to learn whether the three differences it exposed affect any real question. A form that asks about years as a licensed nurse is different from a request for supervised clinical hours. Record whichever appears. Never count a hoped-for question as an observation.

## Proposed sample

Begin with English-language US openings to keep geography and language comparable. Include hourly, salaried, on-site, hybrid, remote, licensed and customer-facing work. Treat these as sampling targets. Availability must be checked at collection time.

| Pilot pair | First platform to try | Second platform to try | What makes the comparison useful |
|---|---|---|---|
| RN-E · entry-level registered nurse | Greenhouse | Workday | License status, placement versus paid practice, shifts and credential dates |
| SW-M · mid-career software developer | Ashby | Lever | Platform and tool experience, work samples, links, team attribution |
| RS-S · senior retail store manager | SmartRecruiters | iCIMS | Direct reports, industry, employment history, schedule and location |

Use three pairs from six employers, with at least three application systems represented. The table lists the original search targets. [Discovery](phase-zero.md) records the actual access boundaries and alternatives. If an example is unavailable, try a different employer in the same role and stage on the target platform first. Then try a different underrepresented system. Keep the pair on distinct systems and log the original access outcome. If that fails, report an incomplete pair. Do not silently change roles or count an inaccessible employer as covered.

### Expand only after reviewing the pilot

The [tracker](coverage.csv) has 30 role and stage combinations, with two slots each. Target up to **60 distinct applications** in the first study. Slot A captures breadth. Slot B checks whether the questions change across employers and platforms. A paired difference can reflect either factor. This is a diversity sample, so report observed counts instead of market prevalence.

| Wave | Add | Running target | Verification before moving on |
|---|---:|---:|---|
| Pilot | 6 | 6 | Three reviewed pairs. Can another reader reconstruct every visible question and explain the limits of each capture? |
| Breadth | 27 | 33 | Fill the remaining A slots. Verify ten roles × early, mid and senior. Report vacancies separately. |
| Comparison | 21 | 54 | Fill non-reserved B slots. Compare variants, count genuinely new information needs and freeze the proposed field categories. |
| Independent check | 6 | 60 | Use the reserved B slots, two per stage, with employers unseen in development. Check whether the frozen categories work before revising them. |

- **Roles.** Software engineering, ML engineering, platform and reliability, forward-deployed engineering, digital product management, marketing, B2B sales, project management, retail sales and registered nursing. The tracker gives a concrete title to start each search.
- **Career stage.** Early means supervised or learning responsibility. Mid means independent ownership. Senior means broad accountability, technical leadership or managing others. Record a short duty-based justification. A title alone is insufficient. Flag uncertain matches and keep them outside the count until reviewed.
- **Platform balance.** For the full sample aim for at least five named systems with three distinct employers each. Cap any one system at 40% and any employer at two forms. Include alternate or employer-built systems when useful. Record the actual form host separately from the listing site. Keep unknown hosts separate.
- **Variation within the sample.** Seek both short and multi-step flows, repeated employment or education entries, uploads, dynamic questions, optional disclosures and employer-specific screening. Include different industries within the same occupation. Report which patterns were absent, which were visible and which might exist behind an inaccessible step.

## Collection instructions for each slot

1. **Find a live opening.** Start from the title seed and duties, then use variants. Employer careers pages, job boards and public professional networks can supply leads. Follow the official Apply link to the destination. Verify the role, location and requisition still match. Record the observation date, employer, role, level, supporting duty, location, posting URL, public form URL and observed platform. Remove tracking parameters while retaining necessary public job IDs.
2. **Check for duplicates.** Count one employer requisition once, even when syndicated, localized or reached from different sites. If a requisition ID is missing, compare employer, canonical URL, role and location manually. Keep repeated templates identifiable across distinct jobs. Report both employer counts and template counts so repeated forms cannot inflate evidence.
3. **Observe read-only in Chrome.** Use an isolated, signed-out view with no autofill or saved candidate details. Leave personal browser settings untouched. Inspect instructions, expandable help and available choices without selecting answers. Stop before any route that might start or save a draft, or that requires an account, verification, input, upload, consent or submission. Do not enter real or fictional candidate data. Preserve existing tabs and drafts. Close only new research tabs after recording.
4. **Record what was visible.** Follow the checklist below. Preserve ordering and surrounding text. Record a partial list as partial, especially for searchable menus. Never infer an option list from a familiar platform. Do not infer a branch from another employer’s form.
5. **Check independently.** A second reader uses the same public form version without the first inventory, records the questions and checks labels, requirements, choices, limits, groups and branches. Reconcile differences using the actual form. When it changes, keep separate dated versions. When it disappears before review, keep the observation unverified. No approved evidence means no verified count.
6. **Close the slot.** Save the capture ID and status. Keep every failed lead in a separate attempt log, including the original host, reason and replacement. Use the next eligible slot if blocked. Collect worker evidence before archiving completed sessions.

## Compare browser views during the pilot

For each blank public step use the same Chrome session, form version and visible state to pair an ordered series of overlapping viewport screenshots with the browser's structured snapshot of rendered labels, controls and groups. Include the whole scrollable step. Pair each safely expanded menu or help panel separately. Record the viewport, sequence, date and limits. Exclude browser chrome, personal details and private pages. Retain authorized raw evidence privately. No full site copy, scripts, session data or HTML in the repository.

Have independent readers establish the expected inventory from the live form and reconcile it before scoring. Give fresh extractors the same task with screenshots alone, the structured view alone, or both. Hold the model and instructions fixed and hide the reference. Compare missed required and optional questions, invented fields, incorrect requirements, grouping and choice errors, time and cost per step. Record missing visual or structural evidence separately from extraction errors. Exclude unseen steps. Prefer the simplest reliable input available to the deployed agent. Revisit limited, sanitized rendered markup only if a recurring error warrants a separate experiment.

## Minimum evidence to preserve

This is a collection checklist. Wait for the pilot before locking field names, a database layout or the candidate schema.

| Unit | What to retain |
|---|---|
| Form version | Source and date, stable capture ID, role and stage evidence, country, language, platform, entry route, public steps reached and stopping reason |
| Step and group | Step title, section heading, instructions, order, repeatable blocks, add/remove affordances, stated minimum and maximum counts |
| Question | Unique occurrence within the version, exact visible wording, hint, nearby context, required, optional or unknown, and the visible basis for that judgment |
| Control and choices | Text, number, date, checkbox group, radio, select, searchable list, link, file or other widget. Record labels, option order, multiple selection, units, formats, length, allowed files and alternatives where stated |
| Conditional behavior | Parent question, triggering condition, affected field or section, visibility and requirement changes. Distinguish observed behavior, written instruction and unknown. A named but unseen next step stays unseen. |
| Limits and review | Which questions or options could not be inspected, whether visible content was independently reconciled, reviewer notes and version changes |

Count one logical question with multiple controls once while preserving every control. Keep repeated occurrences tied to their record and section. A combined eligibility question can need two facts. Two separate eligibility questions remain two observations. Keep interpretation outside this evidence record.

Keep exact wording in the research evidence where authorized. Keep raw captures private by default. Share aggregate counts, safe links, reviewed paraphrases and field structure on the experimental branch. Exclude applicant answers, personal identifiers, session URLs, tokens, screenshots of private pages and HTML. Do not save answers or mutate the product Store. The live readiness packet and attempt history remain separate from this research.

## Breadth checklist for questions

These are topics to look for. Leave room for new categories and preserve unusual wording. Record whether a topic occurred on a visible step, was explicitly conditional, or could not be assessed.

| Family | Variations worth looking for |
|---|---|
| Identity and contact | Full, legal and preferred names, name components, pronunciation, email, phone and country code, contact method |
| Address and work location | Residence, postal code, work jurisdiction, commute, hub distance, location choice, relocation deadline, office days |
| Materials and links | Résumé, CV, cover letter, alternative pasted text, LinkedIn, GitHub, personal website, portfolio, transcripts and work samples |
| Employment history | Current and prior roles, employer, dates and precision, duties, reason for leaving, direct reports, supervisory contacts, permission to contact |
| Education and credentials | School, field, completion, expected graduation, GPA, licensing authority, status, specialty, expiry, continuing education |
| Experience thresholds | Years in a role, post-degree or post-license practice, recency, named skills, proficiency, language, customer context, personal versus team responsibility |
| Role-specific evidence | Production deployments, incident response, customer rollouts, product decisions, marketing spend, booked quota, budget authority, retail shifts, clinical settings |
| Work eligibility | Country, current authorization, present and future sponsorship, positive and negative phrasing, combined versus separate questions, explicit clearance requirements |
| Availability and terms | Start date, notice, weekdays, overnight travel, rotating weekends, on-call, remote conditions, contract type, pay range, currency, hourly or annual, base or total |
| Employer relationship and sourcing | Prior employment, earlier application, referral, discovery channel, conflicts, restrictions, references and third-party details |
| Narrative or task | Motivation, examples, short answers, length limits, written exercises, portfolio explanations, instructions about assistance |
| Voluntary or sensitive responses | Optional self-identification, decline options, accommodations and other sensitive prompts. Capture the blank question only. Never infer or preselect an answer. |
| Notices and decisions | Privacy notice, future contact, data retention, acknowledgments, certifications, signature and final submission. Preserve the exact decision boundary. |
| Workflow barriers | Account, manual verification, inaccessible step, assessment or external handoff. These explain limits of observation and do not become candidate facts. |

## What we need to prove

**The observations are reliable.** Track each lead as pending, duplicate, closed, inaccessible, captured, disputed or reviewed. A reviewed capture needs at least one actual application question. Report reviewed visible portions separately from forms whose entire path was verifiably visible. A partial capture can document an observed question. It cannot establish absence on later steps. Track access failures by platform and never impute answers or unseen requirements.

**The sample adds knowledge.** For each wave report roles, levels, employers, platforms, distinct templates and path coverage. For each topic partition all reviewed forms into present, verified absent and unknown. A partial form can show presence. It cannot prove absence. Among forms visibly asking the question, count required, optional, conditional and unknown separately. Compare employer counts too. Separate new wording, new controls and genuinely new information needs. Ten variants from one employer are weak evidence for a universal question.

**The collection can guide a first schema.** After the pilot, require exact agreement after review on every visible required or sensitive question, its choices where fully visible, and the declared stopping point. Resolve or explicitly flag all other discrepancies. After breadth and comparison, test the proposed categories on the six reserved forms. A new required information need, an unrepresented control, a missed disclosure boundary or a missing role or platform target calls for targeted follow-up. Publish the gaps with the results. Do not claim completeness from a fixed sample size.

**The result will change a decision.** After collection, maintain a separate interpretation for each observed question. Identify the evidence required and who could supply it. Candidate materials may support a fact. A calculation may need several dated facts. An explicit user preference may answer many forms. Employer-specific context, consent and one-time decisions may need a fresh question. Record uncertainty and permissions separately. Consider asking at setup only when the same unresolved need recurs across employers. Blank forms can show repetition. To measure interruptions saved later, freeze the proposed setup questions, then compare the same candidate evidence and reuse permissions on fresh forms with and without the questions. Count setup effort too.

## Living checklist and stopping point

- [x] Preserve the [résumé pilot checkpoint](https://github.com/neonwatty/job-apply-plugin/commit/48a792c7e9ae01673c9333236b234c34f95846de), its references, raw drafts, scores and open questions.
- [x] Prepare the 30-cell tracker, pilot pairs and six reserved comparison slots.
- [x] Run approved US public discovery, record access boundaries and keep unreviewed leads out of the tracker.
- [ ] Review the six proposed forms, partial-step limits and paired browser observations with the owner.
- [ ] Run only the pilot. Return six inventories or an explicit shortfall, a lead and blocker log, a coverage table and the independent review findings.
- [ ] Review the pilot before proceeding. Decide whether any unseen workflow warrants separately authorized observation. Never substitute a mock form for missing evidence.
- [ ] Expand in waves, update the tracker at each checkpoint and reserve the six independent checks until the categories are frozen.
- [ ] Publish the observed requirements and remaining uncertainties. Use them to design the application schema and revisit the candidate profile. Address job search separately.

Workers can research leads and review evidence in parallel. Use one operator at a time in the isolated Chrome window, including the independent reader. Give workers distinct capture IDs and one owner responsibility for the shared tracker. Keep at most five agent-created tabs open in total. Check the evidence, keep lightweight remote checkpoints and archive workers after collecting their reports.
