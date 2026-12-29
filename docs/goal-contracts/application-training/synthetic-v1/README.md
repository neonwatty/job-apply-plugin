# Synthetic candidate profiles · v1

December 29, 2026 · [Research guide](../candidate-profile-guide.md) · [Agent tasks](../agent-tasks.md) · [Reviewer notes](review.json)

**30 fictional job seekers, one per role and career stage.** Each link opens the source material for that person. The stages describe demonstrated responsibility in the named field. A person changing careers may have substantial experience elsewhere.

| Role | Early | Mid | Senior |
|---|---|---|---|
| Software engineering | [Maribel Quillan](inputs/s14.json) | [Evan Rillford](inputs/s02.json) | [Asha Tevran](inputs/s28.json) |
| Machine learning engineering | [Ivo Merritane](inputs/s21.json) | [Selene Vosperin](inputs/s09.json) | [Dev Anselwick](inputs/s05.json) |
| Platform and reliability | [Nell Orleston](inputs/s07.json) | [Tomas Keldrow](inputs/s26.json) | [Celia Westhollow](inputs/s12.json) |
| Forward-deployed engineering | [Camila Keene](inputs/s22.json) | [Elias Matsen](inputs/s10.json) | [Joelle Marwick](inputs/s17.json) |
| Digital product management | [Lena Ordelby](inputs/s11.json) | [Ravi Keldane](inputs/s27.json) | [Mara Vennick](inputs/s04.json) |
| Marketing | [Nell Arvett](inputs/s23.json) | [Noel Fallowmere](inputs/s16.json) | [Tessa Rillhaven](inputs/s08.json) |
| B2B sales | [Drew Parnick](inputs/s30.json) | [Imani Fenlow](inputs/s03.json) | [Ellis Dovewick](inputs/s18.json) |
| Project management | [Soren Lyle](inputs/s13.json) | [Reese Ellery](inputs/s29.json) | [Naomi Tolland](inputs/s20.json) |
| Retail sales | [Tavi Ellswick](inputs/s19.json) | [Celina Orlave](inputs/s06.json) | [Devran Kestell](inputs/s25.json) |
| Registered nursing | [Meena Solvayen](inputs/s01.json) | [Jonah Veymont](inputs/s15.json) | [Iris Marrowell](inputs/s24.json) |

## What the agent gets

Provide just one file from [inputs](inputs/). Its ID is stable within this collection. Each source has an ID, a kind, an optional date and a list of lines in reading order. Use the snapshot date for “present.” An undated source has no known creation date. Each résumé is plain text in JSON, so this set exercises interpretation after text extraction. It cannot measure document parsing or browser behavior.

- All 30 have a résumé. Three have only that source, one per career stage. Their search preferences are unknown.
- The other 27 include a first-person search note. Some also include portfolio descriptions, profile text, saved answers or later corrections. A statement about permission describes the fictional scenario only.
- For a first pass, give the agent the résumé alone. Add the candidate’s other sources to see what changes. For a correction, run once without the correction and again with it. Keep the original inputs unchanged.

Start with [Celina Orlave](inputs/s06.json), who wants a permanent styling job. Give the agent the résumé and search note. Ask which shifts she could accept and what constraints matter. Then add the correction. Check that only Saturday availability changes. Other corrections concern [relocation](inputs/s05.json), [overnight trips](inputs/s03.json) and [a travel limit with a training exception](inputs/s17.json).

To read a single résumé locally from this directory, run

```sh
node -e 'console.log(require("./inputs/s06.json").sources.find(s => s.kind === "resume").lines.join("\n"))'
```

## What the reviewer gets

Keep this index, the [review file](review.json) and the research guide outside the agent’s context. The review file gives each case a role, a stage, one supported work example, a qualification or limit on that claim, and a summary of current goals where available. These are selected checks for a reviewer. They do not exhaust the facts in each source. A null search entry means the profile supplies no search note.

References such as `resume:3-6` point to entries 3 through 6 in that source’s `lines` array, counting from one. Spaces separate multiple references. The `pattern` link identifies the public work example behind the role and stage. The [earlier work histories](../2026-12-29-profile-sources.md) and [employer questions](../candidate-profile-guide.md#what-an-agent-should-look-for) informed the kinds of details and ambiguities included.

Names, histories, employers, dates, amounts, preferences and answers are invented. Contact details and links use example.com and fictional phone numbers. Public sources do not substantiate these invented details. No individual’s profile was imported. Use the files offline and keep them out of live applications and the candidate Store.

## What this set can tell us

Check whether the agent can distinguish team and individual results, current and outdated goals, training and practice, hard limits and preferences, or permission to remember and permission to disclose. Look for omitted evidence, unsupported claims and unnecessary follow-up questions. For a job comparison, use a separate posting and keep the same candidate inputs across runs.

These fictional cases can expose reasoning errors. They give no estimate of how often a pattern occurs or whether real candidates would pursue a job. The [volunteer evaluation](../candidate-sourcing.md#how-to-collect-the-first-six) is separate. Keep all versions of a candidate together in any future evaluation split.

## Initial review · December 29, 2026

- An independent reader used the source files and the role guide, with the reviewer file withheld. The reader assigned the intended role and stage in all 30 cases. This checks that the writing conveys the intended responsibility. The occupations and stages were known in advance.
- A second reading compared the reviewer notes against the material. We tightened eight notes, including the distinction between tests covering six paths and a count of six tests.
- Two fresh agents read the search note for s06. Only the second also saw the later correction. Both preserved the Portland location, permanent role, 30-hour minimum, Sunday exclusion and conditional pay trade-off. Only the second limited Saturday availability to 3 pm.
- These checks covered the examples themselves. No product matcher was scored and no real application was used.
