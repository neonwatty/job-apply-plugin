# Where to get candidate evidence

Discussion draft · The first [two agent tasks](agent-tasks.md) are identifying consequential gaps and judging interest in a job.

**Start with six volunteers across six families, two at each career stage.** Their independent decisions about specific jobs are the reference for interest. The [role review](2026-12-29-role-review.md) proposes ten roles for the first comparison and nine for later testing.

The first ten include [four engineering roles](2026-12-29-us-postings.md), digital product management, marketing, B2B sales, project management, retail sales and nursing. Together they test different decisions about work, pay, travel and schedules. Keep all 19 tracks in 15 families in the sourcing inventory.

The [source check for the first 30 profiles](2026-12-29-profile-sources.md) found work evidence for seven roles at all three stages. Forward-deployed engineering, retail sales and nursing still need volunteer examples at each stage. No role has independently confirmed job-interest decisions yet.

The [first synthetic collection](synthetic-v1/README.md) now covers each of the 30 combinations for exploratory checks. Count these examples separately from the volunteer targets below.

Before collecting a case, [verify a current posting](2026-12-29-us-postings.md#repeat-before-adding-a-profile-or-refreshing-an-evaluation) for the target role and stage. Keep the availability of résumés, current openings and independently confirmed job decisions separate.

## Which career stages should we cover?

| Stage | Evidence to look for in the target field |
|---|---|
| Early | Learning the work through training, supervised assignments or first independent projects |
| Mid | Independently delivering routine work and handling common exceptions |
| Senior | Handling complex cases, setting standards or guiding others as a specialist or manager |

Use the scope of work the person has demonstrated. Titles and years of experience are supporting clues. Keep career changes, management experience and desired next role separate. For example, a senior salesperson moving into software can be early in development while bringing substantial customer expertise. Leave the stage open when evidence is unclear.

**First comparison** — Include the pilot participants in the first ten roles. Aim for at least two different stages per role (20 profiles), then all three (30). Across the full inventory those targets become 38 and 57. Count each person once, even if they supply several résumés or job decisions. Track synthetic examples separately so remaining gaps in real profiles stay visible.

## Which job families should we cover?

Group people by the work they want to do. Record their prior work separately so a career change stays visible. These categories guide sampling only. For a full-stack developer, use the primary target role and preserve evidence of work on both sides. Leave ambiguous cases unassigned until reviewed.

For product development, start with [digital product managers](https://understand-digital-data-roles-skills.service.gov.uk/role/product-manager) who decide which problems to solve and [industrial designers](https://www.bls.gov/ooh/arts-and-design/industrial-designers.htm) who develop physical products. Keep [project management](https://www.bls.gov/ooh/business-and-financial/project-management-specialists.htm) under business operations for work centered on schedules, resources and budgets. An ambiguous “PM” title needs evidence of responsibilities.

Assume English-language materials and U.S. target jobs for the pilot. The two columns of numbers below come from different populations and cannot be joined by person or compared as rates. The last column suggests what to investigate only when relevant to the person.

| Job family / role track | Example U.S. occupation and code | Below bachelor's, age 25+ | Example Djinni tag and profile count | What might matter |
|---|---|---:|---|---|
| Software and IT / Software engineering | Software developer (15-1252) | 14.0% | JavaScript · 33,980 and Node.js · 4,896 and iOS · 3,200 | Front-end, back-end, full-stack or mobile product ownership |
| Software and IT / Machine learning engineering | — | — | Data Science · 2,571 | Training, evaluation and production model performance |
| Software and IT / Forward-deployed engineering | — | — | — | Customer-facing delivery, integrations and travel requirements |
| Software and IT / Platform and reliability engineering | — | — | DevOps · 4,120 | Internal infrastructure, deployment pipelines and on-call duties |
| Product development / Digital product management | — | — | Product Manager · 4,048 | Customer discovery, prioritization and product outcomes |
| Product development / Physical product design | Industrial designer (27-1021) | 21.4% | — | Prototypes, user testing and manufacturing constraints |
| Data and analytics | Data scientist (15-2051)† | 13.7% | Data Science · 2,571 | Analysis vs production ownership |
| Marketing and communications | Marketing specialist (13-1161) | 18.8% | Marketing · 8,984 | Channel ownership, campaign results vs targets |
| Sales and business development | Nontechnical wholesale or manufacturing rep (41-4012)† | 50.4% | Sales · 3,784 | Base pay vs commission, territory travel |
| Business operations and project management | Project management specialist (13-1082) | 27.6% | Business Analyst · 4,431 and Project Manager · 12,499 | Project leadership vs direct reports |
| Finance and accounting | Accountant or auditor (13-2011) | 11.1% | — | Credential status and closing deadlines |
| HR and recruiting | HR specialist (13-1071)† | 33.5% | Recruiter · 4,865 | Agency vs in-house work, hiring scope |
| Design and creative | Graphic designer (27-1024) | 30.0% | Design · 15,068 | Portfolio credit and freelance overlaps |
| Customer support | Customer service rep (43-4051) | 70.8% | Support · 4,597 | Channel, language and shift availability |
| Retail and hospitality | Retail salesperson (41-2031) | 71.5% | — | Seasonal jobs, hours and weekend availability |
| Education | Elementary school teacher (25-2021)† | 5.4% | — | Grade range and credential jurisdiction |
| Clinical care | Registered nurse (29-1141) | 30.5% | — | License status, specialty and shift rotation |
| Skilled trades | Electrician (47-2111) | 90.7% | — | Apprenticeship stage, job sites and travel |
| Transportation and logistics | Heavy truck driver (53-3032)† | 90.9% | — | License class, routes and overnight travel |

- **U.S. context.** From [BLS table 5.3, 2023–24](https://www.bls.gov/emp/tables/educational-attainment.htm), sum the first four attainment percentages through associate's degree. Values are approximate because BLS rounds. † marks an imperfect match with the American Community Survey. A dash in the occupation column means we have left that comparison open. These figures describe workers in the example occupation. They set no requirements for a job or an individual.
- **Available profiles.** The [English split statistics](https://datasets-server.huggingface.co/statistics?dataset=lang-uk%2Frecruitment-dataset-candidate-profiles-english&config=default&split=train) give counts by `Primary Keyword`. Each listed tag is one possible source for that family. A dash means no direct tag was identified. Other tags may still contain relevant experience. The tags do not establish what work someone wants next.

## How much can we source today?

**11 of 19 proposed tracks have a possible source in all three experience ranges.** Machine learning and data science share a source tag. Check individual responsibilities before assigning either role. The [aggregate counts](djinni-experience.csv) group the [English Djinni release](https://huggingface.co/datasets/lang-uk/recruitment-dataset-candidate-profiles-english/tree/86255174c6c378a2b52cd7e81d79002c64d899a6) by primary keyword and reported years of experience. Use under 2, 2 to under 6, and 6 or more years to sample different histories. The blank keyword row covers 43 profiles. All tag totals reconcile with the publisher's statistics.

For example, the Product Manager tag has 381, 1,807 and 1,860 profiles across those ranges. JavaScript can include back-end work. Reported years may include work in other roles. Review role, scope and permitted use before counting a profile toward any stage. **No individual profile has been verified for the 57 places yet.**

Seek other sources first for forward-deployed engineering, physical product design, finance, retail, education, clinical care, trades and transportation. Keep these gaps visible until reviewed. The generic Design tag alone cannot establish physical product experience.

## Which sources can answer which questions?

| Source | Best use | Limit |
|---|---|---|
| Volunteered résumé, stated priorities and an independent decision on a real posting | Evaluate both tasks, including what to ask and when to stop | Requires a willing participant. No volunteers recruited yet. |
| [Volunteered LinkedIn work history](2026-12-29-profile-sources.md#using-linkedin-as-a-work-history) | Accept the person's redacted Experience entries or Positions export in place of a résumé. | Public posts can illustrate responsibilities. Personal reuse permission, career scope and interest in a specific job each need separate evidence. |
| [Djinni English profiles](https://huggingface.co/datasets/lang-uk/recruitment-dataset-candidate-profiles-english/blob/main/README.md) | Explore varied wording for experience, achievements and stated goals. Of 210,250 profiles, 102,055 have a non-null `Looking For` field (48.5%). | [Ukraine-focused tech platform, 2020–23](https://aclanthology.org/2024.unlp-1.2.pdf). Profile text lacks the original document layout. A populated field can still lack a useful preference. |
| [Careerflow ResumeBench](https://www.resumebench.ai/resumes) | Test PDF extraction against corrected labels. The publisher offers 20 examples under CC BY 4.0. Preserve attribution and check the source type per document. | The [full collection](https://huggingface.co/datasets/Careerflow/ResumeBench/blob/main/README.md) mixes 138 anonymized real, 153 synthetic and 9 handwritten documents. The remaining 280 require an agreement. |
| [JobHop v2](https://huggingface.co/datasets/aida-ugent/JobHop/blob/main/README.md) | Check career transitions against 355,315 résumé-derived histories from Flanders. | Processed occupation histories carry extraction errors and reflect a different labor market. |

For published data, check the source terms, provenance and residual identifying details before using individual records or sending text to any model. The Djinni card lists MIT. Individual permission for our planned use remains unverified. The first count used `Primary Keyword` and `Experience Years`. The later feasibility check reviewed masked work evidence. No raw profiles were added to the project.

## How to collect the first six

1. **Recruit by opt-in.** Invite a software developer, marketer, project manager, B2B sales rep, retail worker and registered nurse. Seek volunteers through alumni groups, professional associations and workforce centers. Ask partners to circulate an invitation so people can volunteer directly. Include a career changer and seek both sparse and detailed résumés.
2. **Keep collection small.** Ask for an existing redacted résumé, their current search priorities in their words and one actual posting they considered. Agree on private storage, retention, deletion and permitted model use. Keep documents and identifying details outside Git. A participant can share a work history without a PDF. Track the format.
3. **Get their answer first.** Before showing any agent recommendation, ask “Would you pursue this job, pass or need more information? What would change your decision? What would be unnecessary to ask?” Keep the decision and rationale hidden from the agent. A past application alone cannot answer those questions.
4. **Try one case before scaling.** Pick a decision with one decisive term documented on both sides. Run the [known, missing and corrected views](knowledge-gap-assessment.md#first-evidence-test). Remove duplicate clues from evaluation copies, including a combined CV if it repeats a withheld preference. Keep all versions of a person's case in the same evaluation split. Track whether the agent found evidence, asked the right party and recovered after feedback.
5. **Expand by observed gaps.** Repeat across the other five pilot families, then prioritize missing roles and stages. Report coverage by role, stage and source. Track separately which profiles include a person's decision on a real posting. One example per stage in a role can expose a failure but cannot establish how often it happens.

## If a family has no volunteer

Construct a fictional work history using [O*NET tasks](https://www.onetcenter.org/database.html), U.S. education patterns above and, where useful, aggregate transitions from JobHop. Use a real posting as the decision context. Vary one constraint at a time and leave some facts genuinely unknown. For example, two otherwise identical retail workers could differ in weekend availability. A third case could omit the store's weekend policy.

Label every invented statement and expected decision as synthetic. Keep a source reference for each real pattern used. Never infer willingness, personal circumstances or permission from an occupational average. Score these cases separately as checks of agent behavior. Only the person's own decision can validate a prediction of their interest.
