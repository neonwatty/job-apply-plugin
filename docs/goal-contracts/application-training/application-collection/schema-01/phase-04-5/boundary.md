# What belongs in the core?

[Results and checklist](README.md) · [15 components](core.csv) · [Occupation comparison](occupations.md) · [Original vocabulary](../fields.csv)

**Keep the nine families for now.** Each describes a fact or document a candidate can use across occupations. Each appeared in at least nine of ten occupations, and 21 to 60 employers required each one. The most widely required family outside that set was school, at six employers. See [the demand counts](../demand.csv). That gap supports retaining the boundary as a working choice. It does not make the nine families mandatory onboarding questions.

| Layer | What goes here | How the agent should use it |
|---|---|---|
| Core | Ordinary name, email, résumé, phone, locality, LinkedIn, current work authorization, sponsorship now and sponsorship later | Find the requested component. Match the record and scope. Check permission separately. |
| Other shared facts | Legal and preferred names, education, employment, pay, professional links and other reusable facts | Look up only what the request calls for. A question seen at one employer can still be transferable. |
| Shared evidence | Dated work, education, projects, credentials, achievements and applicant statements | Retrieve the right evidence, then evaluate the question's conditions. |
| Occupation-specific evidence | A subject requiring domain knowledge, such as clinical licensure or paid media budgets | Use a specialist topic to find existing evidence. Retain the actual jurisdiction, dates, responsibility, units and thresholds. |
| Application decisions | Preferences for this opening, attestations, consent, restrictions and unresolved choices | Preserve applicant control. A field match never authorizes sharing or agreement. |

The v0.1 candidate schema and its 71 named fields are unchanged. The 14 topics are a research vocabulary for finding evidence using the existing role evidence records. No new candidate property, employer-specific answer, or default has been added. One record can be useful to more than one occupation. No occupation can be inferred from a generic skill.

## Keeping the evidence separate

Start with the 50 controls previously labeled as role evidence. The question itself determines whether it requires specialist knowledge. The hiring department alone cannot establish that.

- **33 specialist controls.** The answer depends on a field-specific practice, qualification or setting. Clinical license status and paid media budget scope qualify.
- **11 transferable controls.** Team leadership, software use, generic tenure, financial management and project delivery may occur across occupations.
- **4 personal or application tasks.** A preferred engineering track, two self-assessments and a new technical explanation stay with the task.
- **2 ambiguous or mixed requirements.** One accepts either multisite or healthcare experience. Another requests a state license without specifying the profession or jurisdiction. A single specialist inference would overstate both.

Healthcare exclusions, clinical privacy, a proposed learning plan and shift commitments are separate application decisions. The absence of a reusable specialist field does not remove those questions from review.
