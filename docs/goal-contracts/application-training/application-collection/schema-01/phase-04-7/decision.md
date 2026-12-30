# Decision on the matching instruction

[Results](README.md) · [Baseline](../phase-04-5/prompt.md) · [Trial](../phase-04-6/prompt.md)

Keep 4.5 as the comparison baseline. Do not promote the complete 4.6 instruction. The study supports a narrower change to what the agent returns. It does not establish a need for more profile fields.

## What to retain

- State what the form requests separately from the supporting facts. For each conditional check, say when it applies and what would make it unnecessary.
- Keep the 4.6 distinction between experience in the required setting, professional experience overall and training. A credential explicitly requested within a broader question should be checked where held.
- Preserve the 4.5 emphasis on the smallest sufficient request, unresolved scope, consent and applicant-only work. A qualifier or example must not silently change the scope. Keep the specific sponsorship conditions, including time horizon, clear.

## Smallest next instruction to test

> List only what the form requests in the field codes. In the check, identify each additional fact that could change the decision and when to look it up. Stop once confirmed evidence settles an alternative. Keep the time, setting and scope of each qualification. If the choices leave a gap, name it and defer.

This wording is a proposal for a future trial. It has not been run. The current check can hold these details without a new candidate field. If the next agent needs structured inputs, the same distinction can be expressed in a separate evidence list attached to the question.

For example, D47-012 asks for a work-site decision. The supporting evidence is a confirmed willingness to move to an eligible hub or, if unresolved, direct confirmation of proximity to a relevant hub. The agent should consult the job context and clarify the proximity rule when necessary. The application does not request a home address.

## Why retain the baseline?

The reviewed request measure moved from 175 to 173 on the fixed 194. The original strict difference was nine questions. The difference narrows to two after allowing supporting lookups. The higher 4.6 count of explicit evidence codes could help a downstream agent that only receives codes. The location guidance already worked in both runs when the explanation was available.

Two of the remaining differences illustrate the limits of the current reference. On D21-012 both independent annotators proposed an explicit future work authorization code. On D24-008 the revised agent included city, region and country for intended work location. The original key uses the site code. The revised reference continues to distinguish intended work location from current base. Either case merits review if the product needs a different representation. Neither was relabeled to improve the trial.

The next decision should depend on correct evidence use, answer quality, appropriate deferral and unnecessary user questions. Continue reporting core, mixed and specialist outcomes separately. Do not count evidence lookup as permission to answer or submit.
