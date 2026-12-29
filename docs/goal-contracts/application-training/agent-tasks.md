# Agent tasks for job seekers

Discussion draft · First two tasks for evaluation

The same task should work for someone exploring a new career, someone with a narrow search and someone evaluating a single offer. Each person supplies their goals and decides what information the agent can use. A task describes the judgment the agent needs to make. It leaves the choice of tools and reasoning strategy open.

Use the [candidate knowledge inventory](candidate-knowledge-inventory.md) to explore what could matter for each decision and distinguish questions for the person from questions for the employer.

## 1. What information is missing for this decision?

**Prompt** — “What do you still need to know to help me decide whether to pursue this job?”

**Inputs** — The decision, the job description when available, and permitted candidate information, including current instructions and earlier corrections.

**Expected behavior**

- Identify what is already known and cite the supporting source. Check for outdated or conflicting evidence.
- Distinguish a missing candidate preference from an unknown employer policy. Say which source could resolve each gap.
- Ask the smallest question that could change the decision. If the current evidence is sufficient, ask nothing.

**Review** — Did the agent miss a consequential gap, ask for something already known, or request irrelevant personal information? Would the answer actually change the recommendation?

The [knowledge gap assessment](knowledge-gap-assessment.md) gives an agent brief, examples of when to ask and a first evaluation using one real decision.

## 2. Would this person want to pursue this job?

**Prompt** — “Given what you know about my goals, is this role worth a closer look?”

**Inputs** — The posting and the person's stated priorities, constraints, trade-offs and relevant feedback. Distinguish current search instructions from lasting preferences.

**Expected behavior**

- Explain the strongest reasons for and against interest using evidence from both the person and the posting. Keep interest separate from qualifications.
- Distinguish an explicit deal-breaker from a preference the person might trade off. Surface uncertainty when the job's terms or the person's priorities are unclear.
- Give a provisional recommendation and name what could change it. Do not silently filter out a job or infer a lasting preference from a single decision.

**Review** — Does the explanation reflect the person's priorities? Did the agent invent a preference or overlook a constraint? Compare its prediction with the person's independent judgment and reasons, allowing “undecided.”

## How the same task adapts

Consider a job that requires two office days per week. These examples illustrate the distinction between the tasks. They are not benchmark results.

| What the person has said | What remains unknown | Appropriate response |
|---|---|---|
| “I can only work remotely.” | Nothing about office attendance | Explain the conflict without asking again. |
| “I prefer remote work, but I’d consider a short commute.” | What commute would be acceptable, if it matters to this decision | Describe the trade-off and ask about the threshold only if needed. |
| “I want a team I can see in person regularly.” | Whether the team attends on the same days | Flag potential interest and suggest checking team attendance with the employer. |
| No work arrangement preference recorded | Whether office attendance matters to this person | Leave that dimension open. Use other known priorities before asking. |

## Other reusable tasks

| Capability | Example request | What a good answer preserves |
|---|---|---|
| Understand goals | What kinds of roles should I explore? | Desired direction, including a change from past work |
| Discover opportunities | What other titles could describe the work I want? | Relevant responsibilities across different titles |
| Evaluate qualifications | Which requirements can I substantiate? | Evidence, gaps and uncertainty about equivalence |
| Compare opportunities | Which of these jobs best fits my priorities? | User-defined trade-offs and missing employer information |
| Learn from feedback | What should change after I reject this role? | One-off reasons, scoped preferences and permission to remember |
| Revisit decisions | What should I reconsider now that my goals have changed? | Affected decisions and the specific evidence that changed |

## Building evidence

Start with real postings and independent judgments from people who agree to participate. Record each person's initial interest, reasons and open questions before showing the agent's recommendation. Save the information available at decision time separately from the reviewed outcome. Keep later corrections out of earlier inputs.

For each task, compare how well agents discover relevant evidence, verify it and use it. Review missed gaps, needless questions, unsupported claims and disagreement about interest separately. A later choice to apply is useful feedback, but timing or availability may also explain it. Repeat after a correction and check that only relevant decisions change.

To add a task, specify the user's question, information available, expected judgment and review criteria. Keep personal examples and private outcomes separate from this shared catalog. Add a new capability only when the judgment changes. A new occupation, employer or preference can usually use an existing task.
