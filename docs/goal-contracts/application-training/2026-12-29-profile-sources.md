# Where the first 30 profiles could come from

December 29, 2026 · [Role selection](2026-12-29-role-review.md) · [Sourcing plan](candidate-sourcing.md)

**21 of 30 slots have a plausible real work history.** For the remaining nine, seek volunteers first. This feasibility check did not import any real candidates. The separate [synthetic collection](synthetic-v1/README.md) covers all 30 slots with fictional examples.

**Zero of 30 has a verified interest decision.** The source material can support tests of what an agent can learn about experience. To test whether the agent understands someone's goals, we still need that person's priorities and independent decision on a real posting. Keep constructed preferences and decisions separate from that score.

## Work evidence found in the English Djinni release

Each cell summarizes responsibility evidence from a different source record. These are provisional stage assessments, not verified identities, employment histories or current search goals. Early examples may be supervised work or training. Mid-level examples show direct delivery. Senior examples show responsibility for complex work, standards or other people.

| Role | Early | Mid | Senior |
|---|---|---|---|
| Software engineering | Web projects during front-end training | Implemented interface features and worked with back-end developers on data exchange | Led interface design and code reviews and coached peers |
| Machine learning engineering | Coursework and a personal model project | Built language models and checked their performance | Managed a team and planned technical work across language and forecasting systems |
| Platform and reliability | Personal deployment pipeline and monitoring setup | Configured backups and monitoring for cloud infrastructure | Hired and mentored engineers while delivering infrastructure automation |
| Digital product management | Assisted a product manager with a roadmap and documentation | Managed a roadmap and developed hypotheses to test | Supervised product owners and analysts on mobile strategy |
| Marketing | Junior email campaign and audience work | Managed paid campaigns for customer acquisition | Led cross-functional campaigns across multiple channels |
| B2B sales | Cold calling and CRM support for business customers | Handled the sales cycle and closed deals | Ran a B2B sales department |
| Project management | Planned an implementation during training | Owned a schedule, work plan and risk controls | Mentored project managers and managed project risk |

**Cases to double-check.** The junior sales example describes tasks but gives little evidence of supervision. Confirm scope before using it. Check whether the senior ML example led model work directly. In sales, a record in the middle experience range described running a department. The review treated that example as senior and used a separate record for independent selling.

## Nine gaps and how to fill them

**LinkedIn adds evidence of real work for all nine slots.** Public career stories and employer spotlights illustrated each stage below. They leave nine gaps in reusable candidate records. A story can describe one project or a whole team without establishing an individual's complete work history. The stage refers to the scope illustrated. It does not establish a person's formal level or location.

The sources below describe real work. Each link is a guide to what an original example might plausibly contain. A job requirement does not establish that a person has done the work, wants the role or accepts its schedule.

| Role | Early | Mid | Senior |
|---|---|---|---|
| Forward-deployed engineering | [C3 AI](https://c3.ai/job-description/8804558002?gh_jid=8804558002) · Support an enterprise deployment and test customer workflows | [Telnyx](https://job-boards.greenhouse.io/telnyx54/jobs/7638348003) · Take a custom integration from pilot to launch | [Cloudflare](https://job-boards.greenhouse.io/cloudflare/jobs/8385867) · Guide several customer teams and build reusable implementations |
| Retail sales | [Gap](https://www.gapinc.com/en-us/jobs/w35/19/retail-sales-associate-natick-mall) · Learn floor, fitting room and checkout duties | [Reformation](https://job-boards.greenhouse.io/reformation/jobs/8302315) · Independently meet sales goals and serve returning customers | [LAKE](https://job-boards.greenhouse.io/lakeweekendwearllc/jobs/4512450009) · Coach peers and guide store performance |
| Registered nursing | [Mayo Clinic residency](https://jobs.mayoclinic.org/nurseresidencyprograms/) · Transition into practice with mentorship | [Mayo Clinic rehabilitation](https://jobs.mayoclinic.org/job/rochester/registered-nurse-short-term-rehabilitation-center-charter-house-senior-living-rn/33647/105024436576) · Deliver care on a regular night rotation | [Mayo Clinic supervisor](https://jobs.mayoclinic.org/job/austin/patient-care-supervisor-registered-nurse-rn/33647/104773675216) · Coordinate patient care and staffing |

- **Forward deployment.** Some records mentioned customer migrations or support. In the reviewed material, we could not confidently tie hands-on engineering, direct customer collaboration and deployment ownership together at a particular stage. Retain adjacent consulting experience as a lead.
- **Retail and nursing.** The release has no direct tag for either. [Kickresume's terms](https://www.kickresume.com/terms/) restrict copying. [UCSF's donated nursing examples](https://career.ucsf.edu/professional/nursing/cvs-resumes-cover-letters) are provided for reference. We did not establish permission to reuse those documents in this benchmark.
- **If a slot stays open.** Build an original composite using occupational tasks and multiple employers' examples. Leave unsupplied preferences unknown. Reserve a different posting for evaluation so the candidate isn't written to fit the test. If a real participant later fills the slot, preserve the earlier synthetic result separately.

## Using LinkedIn as a work history

Accept a volunteer's own redacted Experience section or the Positions file from [LinkedIn's data export](https://www.linkedin.com/help/linkedin/answer/a1339364) in place of a résumé. Positions can include employer, title, dates, location and a description. Ask for only the relevant entries, with employer names optional. Exclude contact details, third-party names and confidential client or patient information. Record the source format so we can compare missing evidence across formats.

1. Confirm the person's permission for local evaluation, retention and any model use. [LinkedIn's User Agreement, section 8.2](https://www.linkedin.com/legal/user-agreement) restricts scraping and copying member content without authorization. Keep public profile text and member identifiers out of the dataset.
2. Check for a concrete example of responsibility. If the entry lists only a title and the distinction matters, ask which part the person handled independently, with guidance or by guiding others. Leave the stage open if their evidence is inconclusive.
3. For the interest test, ask separately for their current priorities and judgment on one real posting. Keep that judgment hidden from the agent. If a person contributes both a résumé and a LinkedIn export, count one participant and keep both formats in the same evaluation split.

## How the source check worked

The [versioned English dataset](https://huggingface.co/datasets/lang-uk/recruitment-dataset-candidate-profiles-english/tree/86255174c6c378a2b52cd7e81d79002c64d899a6) contains profile text from Ukraine's tech market in 2020–23. The [dataset card](https://huggingface.co/datasets/lang-uk/recruitment-dataset-candidate-profiles-english/blob/main/README.md) and [authors' paper](https://aclanthology.org/2024.unlp-1.2.pdf) specify MIT licensing. The authors report residual personal information. Preserve license notices and attribution on reuse. Individual opt-in for this project is undocumented. No assumption of U.S. location, authorization or current availability follows from an English profile.

- We sampled nine blocks of the published Parquet file, selecting 6,623 tag-matched records. The zero-based row groups were JavaScript 37, Data Science 25, DevOps 29, Product Manager 126 and 129, Marketing 109, Sales 160 and 161, and Project Manager 133. These were deliberately chosen for coverage, so the sample cannot estimate prevalence.
- Tags, reported experience ranges and work-related words narrowed the sample. An agent reviewed masked work evidence from `Moreinfo` and `Highlights` for responsibility and scope. A title, tag or number of years alone was insufficient. Work evidence can be incomplete after masking. This was an exploratory review, not an accuracy test of the product.
- The 21 selected examples had distinct work text in memory. This does not prove 21 unique people. The report retains only general work summaries and group-level references. It contains no raw profiles, row identifiers or candidate contact information. Individual examples must be selected and checked again before import.

## What to do first

Keep the [six-person pilot](candidate-sourcing.md#how-to-collect-the-first-six). Prioritize volunteers in retail and nursing because both lack reusable profiles and real interest judgments. A volunteer can supply both for one case. Before recording a case, verify the posting and stage, agree on permitted use, and collect the person's own decision before showing the agent's recommendation. Start with the [four views of one decision](knowledge-gap-assessment.md#first-evidence-test).
