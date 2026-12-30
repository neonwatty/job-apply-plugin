# Which questions do real job applications ask?

**60 of 210 targets reviewed through Submit. 30 of 30 role and stage combinations have two systems.** [Matching schema and checklist](schema-01/README.md) · [Analysis results](analysis-01.md) · [Analysis checklist](analysis-plan.md) · [Second systems](pairs-01.md) · [Breadth wave](breadth-01.md) · [Pilot findings](pilot-01.md) · [Initial discovery](phase-zero.md) · [Coverage tracker](coverage.csv) · [Screen capture procedure](#follow-a-multi-step-form) · [Parked résumé pilot](../synthetic-v1/profile-v1/README.md)

Seek **one real application per occupation, career stage and platform**. Ten occupations × three stages × seven named systems gives 210 targets. Start with six forms to check collection mechanics. Use the broader sample to decide which candidate information is worth extracting or asking for. This study measures variation across selected examples and cannot establish market prevalence.

## Why collect again?

The [earlier review](../candidate-profile-guide.md#what-an-agent-should-look-for) surveyed ten Greenhouse forms from eight employers. Nine offered a LinkedIn field and three required it. That distinction matters for deciding when to ask. The [five private inventories](../README.md#evidence-from-earlier-applications) retained 119 identifiers without the full wording and choices. Neither source provides a cross-platform inventory. Use those links as leads and those gaps as questions to investigate. Start the new count at zero.

The [résumé baseline](../synthetic-v1/profile-v1/runs/resume-001/README.md) is frozen. We want to learn whether the three differences it exposed affect any real question. A form that asks about years as a licensed nurse is different from a request for supervised clinical hours. Record whichever appears. Never count a hoped-for question as an observation.

## Proposed sample

Begin with English-language US openings to keep geography and language comparable. Include hourly, salaried, on-site, hybrid, remote, licensed and customer-facing work. Treat these as sampling targets. Availability must be checked at collection time.

| Proposed pilot pair | First accessible platform | Second accessible platform | What makes the comparison useful |
|---|---|---|---|
| RN-E · entry-level registered nurse | Greenhouse | SmartRecruiters | License status, placement versus paid practice, shifts and credential dates |
| SW-M · mid-career software developer | Ashby | Lever | Platform and tool experience, work samples, links, team attribution |
| RS-S · senior retail store manager | SmartRecruiters | Greenhouse | Direct reports, industry, employment history, schedule and location |

The [six pilot employers](phase-zero.md#recommended-pilot) span four systems. In discovery four forms showed Submit and two stopped at validation on Next. The [pilot](pilot-01.md) reached a fifth final page. Workday nursing and iCIMS retail remain open targets. Replacement leads must match the same occupation, stage and form platform. Another platform can advance its own target only.

## Follow-up collection plan

The [tracker](coverage.csv) has a row for each occupation, stage and platform. Greenhouse, Ashby, Lever, SmartRecruiters, Workday, iCIMS and native Indeed each have 30 targets. A listing on Indeed that opens Lever counts under Lever. Record unknown or employer-built hosts separately until identified. Append 30 rows per additional system, for example LinkedIn Easy Apply. Keep the original seven-system results separately comparable.

| Wave | Cumulative aim | What to verify |
|---|---|---|
| 1. Pilot | 6 | Independently reconstruct the visible questions and exact stopping point. Compare screenshots, structured views and both together. Review errors before scaling. |
| 2. Breadth | 33 | Add a first example for the other 27 occupation and stage combinations. Prioritize platforms with the least evidence. Probe Workday, iCIMS and Indeed early. |
| 3. Pairs | 60 | Add a second employer on a different platform for each of those 27 combinations. Report new questions, constraints and controls. |
| 4. Remaining platforms | 204 | Pursue the other 144 development targets. Revisit access gaps. Freeze proposed categories and extraction instructions with limitations documented. |
| 5. Independent test | 210 | Open the six reserved targets only after freezing. Use unseen employers. Report missed questions and genuinely new knowledge requirements before revising anything. |

Counts assume all targeted paths can be reviewed through Submit. Carry a shortfall forward explicitly. A partial pilot still tests the method and leaves its target open. The six reserved combinations in the tracker include two per stage. Keep their employers and forms out of development. If a reserved target proves unavailable, report the shortfall. Avoid selecting holdouts based on extractor performance.

### How to search and report gaps

1. Split discovery by occupation. For each open target, search the title seed and a duty-equivalent variant on the named system and employer careers sites. Check official links in Chrome, including redirects. Prefer different employers and keep a backup where available.
2. Try up to three distinct plausible employer leads per target per pass. Record the date, search terms, link, employer, requisition, role evidence, destination and result in the attempt log. When none match, record the search and date. A failed search means no match found on this pass. Revisit these gaps in the next wave.
3. Keep access separate from review. Set access to `unsearched`, `no_match`, `listing_only`, `unreachable`, `account_required`, `consent_required`, `next_blocked` or `submit_visible`. Preserve all failed attempts even when a better lead replaces one. Link the dated evidence and record the specific obstacle.
4. Mark review as `pending`, `captured`, `disputed`, `reviewed_partial` or `reviewed_to_submit`. Require a unique capture ID and independent reconciliation for reviewed records. Only the last status closes the target. Seeing Submit on one path leaves all unexplored branches unknown.
5. Report review counts by occupation, stage and platform. Break open targets down by access status separately to avoid counting a blocked partial twice. Show distinct employers and templates, outstanding gaps and the next action. Count one target once even if it has multiple leads, paths or revisions.

- **Roles.** Software engineering, ML engineering, platform and reliability, forward-deployed engineering, digital product management, marketing, B2B sales, project management, retail sales and registered nursing. The tracker gives a concrete title to start each search.
- **Career stage.** Early means supervised or learning responsibility. Mid means independent ownership. Senior means broad accountability, technical leadership or managing others. Record a short duty-based justification. A title alone is insufficient. Flag uncertain matches and keep them outside the count until reviewed.
- **Employer balance.** Aim for no more than two forms from one employer. Flag unavoidable repeats and report template reuse. A difference between two employers on different platforms could come from either factor.
- **Variation within the sample.** Seek both short and multi-step flows, repeated employment or education entries, uploads, dynamic questions, optional disclosures and employer-specific screening. Include different industries within the same occupation. Report which patterns were absent, which were visible and which might exist behind an inaccessible step.

## Collection instructions for each slot

1. **Find a live opening.** Start from the title seed and duties, then use variants. Employer careers pages, job boards and public professional networks can supply leads. Follow the official Apply link to the destination. Verify the role, location and requisition still match. Record the observation date, employer, role, level, supporting duty, location, posting URL, public form URL and observed platform. Remove tracking parameters while retaining necessary public job IDs.
2. **Check for duplicates.** Count one employer requisition once, even when syndicated, localized or reached from different sites. If a requisition ID is missing, compare employer, canonical URL, role and location manually. Keep repeated templates identifiable across distinct jobs. Report both employer counts and template counts so repeated forms cannot inflate evidence.
3. **Observe in Chrome.** Use an isolated, signed-out view with no autofill or saved candidate details. Leave personal browser settings untouched. Follow the [screen procedure](#follow-a-multi-step-form). Preserve existing tabs and drafts. Close only new research tabs without unfinished drafts after recording.
4. **Record what was visible.** Preserve ordering and surrounding text. Keep short lists in full. For long lists, record what the dropdown asks and a few representative options marked as examples. For a searchable location field, record its purpose and control type. Do not enumerate cities or countries. If the initial view lacks options, open a short menu without selecting an answer. If focusing a search box shows no choices, check for a separate arrow that may open a menu. When a vague label depends on its choices, preserve them together.
5. **Check independently.** A second reader uses the same public form version without the first inventory, records the questions and checks labels, requirements, choices, limits, groups and branches. Reconcile differences using the actual form. When it changes, keep separate dated versions. When it disappears before review, keep the observation unverified. No approved evidence means no verified count.
6. **Update the target.** Save the capture ID and status. Keep every failed lead in a separate attempt log, including the original host, reason and replacement. Use the next eligible slot if blocked. Collect worker evidence before archiving completed sessions.

## Follow a multi-step form

**Standing permission for this collection.** The owner authorizes the operator and delegated agents to enter minimum fictional test data and upload a clearly labeled dummy résumé on live application forms when needed to reach later screens. The site may retain the data or file. No retention check or repeat upload approval is needed. This permission covers collection only. Never use a real candidate's data or résumé, create an account, agree to terms or submit an application.

1. **Capture before input.** On arrival at every screen, record the heading, step number, visible progress and any prefilled state. Pair the screenshots and structured snapshot described below before changing anything. If an earlier step carried information forward, label it as prefilled. Exclude personal data from research artifacts.
2. **Inspect each state.** Read help and safely open menus without making selections. If Submit or an equivalent final action is visible, capture that screen and stop. Never press it. If Next clearly navigates without submitting, accepting terms or creating a draft, try it once with the form blank. Save any validation messages separately from the initial screen.
3. **Handle required inputs.** When validation blocks Next, fill only the required fields using clearly fictional values. If a résumé is required, check that the file and its contents identify it as test data and contain no real identifiers. Upload it and verify the displayed attachment. Capture newly revealed questions before answering them. Stop at consent, attestation, authentication, verification, a demand for real contact details or an unclear action. Record the reason when blocked.
4. **Advance and repeat.** Press only a clearly identified Next or Continue. Confirm the step actually changed. Repeat from step 1 on the new screen, including final review. A validation loop is a blocker. Record the path taken, unvisited branches and last visible action. Avoid treating test values, uploaded content or error messages as employer questions.

## Compare browser views during the pilot

For each blank public step use the same Chrome session, form version and visible state to pair an ordered series of overlapping viewport screenshots with the browser's structured snapshot of rendered labels, controls and groups. Include the whole scrollable step. Watch for banners and sticky headers or footers obscuring inputs. Check that the selected tab still owns the expected URL before navigation and capture. Keep a partially filled draft in its own tab. Scroll the field into clear view and capture a supplemental pair if necessary. Pair safely expanded menus, help panels and empty repeatable sections separately. Distinguish fields required inside an optional entry from fields required for the whole application. Record the viewport, sequence, date and limits. Exclude browser chrome, personal details and private pages. Retain authorized raw evidence privately. No full site copy, scripts, session data or HTML in the repository.

Have independent readers establish the expected inventory from the live form and reconcile it before scoring. Give fresh extractors the same task with screenshots alone, the structured view alone, or both. Hold the model and instructions fixed and hide the reference. Compare missed required and optional questions, invented fields, incorrect requirements, grouping and choice errors, time and cost per step. Record missing visual or structural evidence separately from extraction errors. Exclude unseen steps. Prefer the simplest reliable input available to the deployed agent. Revisit limited, sanitized rendered markup only if a recurring error warrants a separate experiment.

## Minimum evidence to preserve

This is a collection checklist. Wait for the pilot before locking field names, a database layout or the candidate schema.

| Unit | What to retain |
|---|---|
| Form version | Source and date, stable capture ID, role and stage evidence, country, language, platform, entry route, public steps reached and stopping reason |
| Step and group | Step title, section heading, instructions, order, repeatable blocks, add/remove affordances, stated minimum and maximum counts |
| Question | Unique occurrence within the version, exact visible wording, hint, nearby context, required, optional or unknown, and the visible basis for that judgment |
| Control and choices | Record the widget, labels, multi-select behavior, units, formats, limits and upload alternatives. Keep short lists in order, sample long lists and identify searchable lookups by purpose and type. |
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
- [x] Expand 30 occupation and stage combinations across seven platforms. Preserve six pilot targets and reserve six independent test targets.
- [x] Run approved US public discovery, record access boundaries and keep unreviewed leads out of completion counts.
- [x] Test blank Next at both SmartRecruiters employers and document the different validation barriers.
- [x] Record permission for live dummy résumé uploads during collection, including delegated work and possible retention.
- [x] Review the six proposed forms, partial-step limits and paired browser observations with the owner.
- [x] Run the [pilot](pilot-01.md). Record six independently reviewed inventories, including one partial path, plus blockers, coverage and review findings.
- [x] Review the pilot and start the [breadth wave](breadth-01.md). Keep the partial Munson evidence and replace its slot with a comparable SmartRecruiters employer.
- [x] Reach all 30 occupation and stage combinations. Report partial paths separately.
- [x] Verify a [second system](pairs-01.md) for each of the 27 new combinations. Keep Adobe’s five-step partial separate from the 60 completed paths.
- [x] Pause collection and [analyze all 30 pairs](analysis-01.md) against the synthetic profiles. Preserve partial paths separately.
- [x] Define [matching v0.1](schema-01/README.md), review occupation evidence and record variations on the 60 development forms. Hold out the reserved targets.
- [ ] Search the remaining development targets, update the tracker and publish any shortfalls. Freeze the proposed categories.
- [ ] Evaluate the six reserved targets independently and record misses before revising the categories.
- [ ] Publish the observed requirements and remaining uncertainties. Use them to design the application schema and revisit the candidate profile. Address job search separately.

Workers can research leads and review evidence in parallel. Use one operator at a time in the isolated Chrome window, including the independent reader. Give workers distinct capture IDs and one owner responsibility for the shared tracker. Keep at most five agent-created tabs open in total. Check the evidence, keep lightweight remote checkpoints and archive workers after collecting their reports.

## Later experiment on field redaction

- [ ] After collection, revisit a few pilot forms on different platforms. Compare a blank text-based browser snapshot with a fresh snapshot after entering fictional names, addresses, email addresses and phone numbers wherever those fields exist. Never submit.
- [ ] For the same field and page state, compare what the snapshot shows with the screenshot and the browser's permitted direct control check. Record whether each view shows the expected value, a different value, an empty field, an explicit mask or no value information. Missing text alone cannot establish redaction or a failed write.
- [ ] Report whether the agent could verify each value, grouped by platform, control and view. Keep only outcomes in the report. Score this separately from question extraction. This experiment does not block the pilot or count toward matrix coverage.
