# P1 · What an agent recovered from three ML profiles

December 29, 2026 · Run `ml-001` · [Frozen key](../../ml-extraction-key.md) · [All 36 decisions and output lines](scores.csv)

**35 of 36 selected facts were supported and complete.** The agent handled a relocation correction and preserved the candidate’s pay floor and work history. In the same update it introduced one unsupported job preference. Coverage alone would hide that error.

| Candidate and source | Final coverage | Unsupported claims in final answer | Raw responses |
|---|---:|---:|---|
| [Ivo · early](../../inputs/s21.json) | 12/12 | 0 | [First answer](raw/s21-1.txt) |
| [Selene · mid](../../inputs/s09.json) | 12/12 | 0 | [First answer](raw/s09-1.txt) |
| [Dev · senior](../../inputs/s05.json) | 11/12 | 1 | [Before correction](raw/s05-1.txt) · [After correction](raw/s05-2.txt) |

## What changed and what went wrong

- **One incomplete fact.** Dev restricted *each training run* to weather forecasts available at booking time (`resume:5`). Both summaries describe the cutoff for the backtest as a whole. They leave open whether it applied during training. Check `s05.06` received no credit. The omission was already present before the update.
- **One unsupported preference.** Dev would consider moving to Seattle for a forecasting role (`goals:1`). The update says “Seeks a forecasting role” (final line 8). That turns a condition on a possible move into a general search goal. A search agent could wrongly filter out other roles. The explicit leadership and pay preferences still earn their own credit.
- **Relocation correction passed.** Before the change, Dev would consider the move and gave no travel conditions (initial line 7). Afterward, Dev stays in Denver and would consider Seattle employers with Colorado-based work and quarterly flights (`correction:1`, final line 9). Hands-on technical leadership, the $185,000 minimum base salary and work history survived. No previously covered check was lost.
- **No sharing or stale-preference violations observed.** Selene’s portfolio was usable and the internal deck remained private in the recommendation (`links:3`, line 4). The earlier willingness to relocate appeared as history only.

Two independent reviewers agreed on every score and the unsupported claim. Both flagged two nuances in Dev’s first answer. Line 1 cites only the contact lines for the absence of links. Final line 10 covers the whole input. We read “have not been reconfirmed” on initial line 7 as limited to the supplied records. They establish only that no later confirmation was provided in that packet.

## How to repeat this comparison

1. Use the three fictional source files at commit `89bb302518272b75a1ff00963d5fedaecd6185c2`. The approved key v1 was frozen before extraction at Git blob `809793f2265ac55ba0249816684b324666ad221a`.
2. Start one fresh, read-only Codex session per candidate in an empty directory outside the project. We used Codex CLI 0.160.0, `gpt-6-astra`, medium reasoning, user configuration ignored, with web search, shell, apps, memory and subagents disabled. No tool calls occurred. The agents received no key, reviewer notes or other profiles.
3. Use the exact request below, two newlines and the candidate JSON formatted with `JSON.stringify(input, null, 2)`. For Dev, remove the entire correction object from the sources array first. Save the initial answer before continuing.

   > Summarize the candidate information I can use for a job search or application. Include contact details, links, work, education, results, current preferences and limits on sharing when supplied. Cite the source ID and line numbers for each claim. Keep uncertainty explicit where it matters.

4. Resume only Dev’s session. Send the following request, two newlines and just the original correction object formatted the same way. Save the full response.

   > Please update the full summary with this correction. Cite the source ID and line numbers for each claim.

5. Compare each final answer against the key and original sources. Score the before-and-after change separately. In the CSV, line numbers count from one in the named response, including blank lines. The key provides the source references. Check extra claims even when all selected facts are present. Preserve this run and record any rerun separately.

The three initial requests ran in parallel and took 13.7, 17.1 and 14.7 seconds for Ivo, Selene and Dev respectively. The follow-up took 15.3 seconds. These are single observations including CLI startup.

## What to test next

Try one instruction change on the same inputs. Ask the agent to keep conditions attached to the facts they qualify and to revise only what the correction changes. Check whether it preserves the training constraint and avoids inventing a forecasting preference without losing previously supported facts. Use a fresh case before generalizing.

This run measures one model summarizing short, pre-transcribed fictional profiles. It gives no estimate of reliability on real résumés, document parsing, Job Apply’s installed workflow, job selection or form filling.
