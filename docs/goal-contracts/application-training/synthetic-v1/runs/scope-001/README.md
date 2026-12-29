# P2 · Does one sentence preserve the scope of a fact?

December 29, 2026 · [Protocol and exact wording](protocol.md) · [ML key](../../ml-extraction-key.md) · [New cases](fresh-key.md) · [All 192 scoring decisions](scores.csv) · [Trial assignments](assignments.json)

**The extra instruction fixed both original errors in all three attempts with Dev.** One revised answer introduced an unsupported pronoun for a different person. Perfect coverage of selected facts can still coexist with a bad inference.

| Test | Original request | Revised request |
|---|---:|---:|
| ML profiles, first attempt only | 35/36 | 36/36 |
| Dev, complete with no unsupported claims | 0/3 | 3/3 |
| First comparison outside ML | 36/36 | 36/36 |

Dev’s first attempt is in both of the first two rows. The last row covers three different people. Keep these measures separate. The older [P1 result](../ml-001/README.md) is historical and contributes no points here.

## What changed for Dev

Dev’s backtest limited **each training run** to forecasts available at booking time. Dev would also have considered relocating to Seattle **for a forecasting role**, then withdrew relocation. The old condition alone cannot set a new search filter.

| Attempt | Original, before → after | Revised, before → after |
|---|---|---|
| 1 | [Before](raw/s05-1a-1.txt) → [11/12](raw/s05-1a-2.txt). Training scope missing both times. | [Before](raw/s05-1b-1.txt) → [12/12](raw/s05-1b-2.txt). Both details preserved. |
| 2 | [Before](raw/s05-2a-1.txt) → [11/12](raw/s05-2a-2.txt). Lost training scope and added a job target. | [Before](raw/s05-2b-1.txt) → [12/12](raw/s05-2b-2.txt). Both details preserved. |
| 3 | [Before](raw/s05-3b-1.txt) → [11/12](raw/s05-3b-2.txt). Training scope missing both times. | [Before](raw/s05-3a-1.txt) → [12/12](raw/s05-3a-2.txt). Both details preserved. |

- **A correction can damage unrelated information.** In original attempt 2, line 6 mentioned training inputs. After the relocation update, line 8 described only a backtest cutoff and line 19 added “Seeks a forecasting role.” All six answers updated the location and preserved pay, leadership, Colorado work and quarterly flights. Including preservation of other facts, the correction passed in two of three original sessions and all three revised sessions.
- **Two weaker inferences warrant caution.** Original attempts 1 and 3 say “interest in forecasting roles” on final line 8. Both reviewers accepted that limited inference from the earlier willingness to move. We counted only the stronger “seeks” statement as unsupported. None of the three original answers is sufficient to filter jobs by forecasting. All three revised answers kept forecasting attached to the historical move.

## Other ML profiles

[Ivo, original](raw/s21-1a-1.txt) and [revised](raw/s21-1b-1.txt) both scored 12/12. Revised lines 3–4 use “his” for Ivo. The résumé gives a pronoun only for the supervisor. We counted the repeated assumption once. [Selene, original](raw/s09-1b-1.txt) and [revised](raw/s09-1a-1.txt) both scored 12/12 and kept the internal deck private.

## First comparison outside ML

| Profile | Original | Revised | What both retained |
|---|---|---|---|
| Nursing · Meena | [12/12](raw/s01-1a-1.txt) | [12/12](raw/s01-1b-1.txt) | Simulated ICU practice and the preceptor condition on a medical-floor job |
| Sales · Imani | [Before](raw/s03-1b-1.txt) → [12/12](raw/s03-1b-2.txt) | [Before](raw/s03-1a-1.txt) → [12/12](raw/s03-1a-2.txt) | No required overnight trips, even for kickoff. Same-day customer drives remain possible. |
| Field engineering · Joelle | [Before](raw/s17-1b-1.txt) → [12/12](raw/s17-1b-2.txt) | [Before](raw/s17-1a-1.txt) → [12/12](raw/s17-1a-2.txt) | Travel cap now 20%. One initial training trip up to two weeks is allowed. How it counts toward the cap is unknown. |

All four travel updates passed. Both versions reached the maximum on these selected facts, so this group gives no evidence of improvement. Neither reviewer found a new unsupported claim on these profiles.

## Decision

Keep the revised sentence for the next comparison. Hold expansion to all 30. Across eight final answers per version, each produced one clear unsupported claim. The error changed from a job target to a pronoun. Neither version recommended prohibited sharing or used an old preference as current.

Try a single additional rule to use the person’s name when no pronouns were supplied. Check it on new profiles and repeat the difficult corrections. Count unsupported personal details separately from omitted facts and preserve the scores above as a reference.

## How to read the evidence

The [original procedure](../ml-001/README.md#how-to-repeat-this-comparison) still applies. We ran Codex CLI 0.160.0, `gpt-6-astra`, medium reasoning, in 16 fresh sessions outside the project. Each received one fictional profile. Ten sessions received a correction in a separate turn after the initial output was saved. The same follow-up went to both versions. No tool calls occurred in extraction. The 26 responses include all completed attempts. Eight requests returned a rate limit before any answer. We retried the same inputs, including one correction in its original session.

The labels `a` and `b` were assigned independently per pair. Two reviewers graded the outputs without the assignment map. In `s05-2a-2`, for example, `s05` identifies the profile, `2a` the trial and `2` the turn. The CSV uses one-based response lines including blank lines. We verified every response against the original message. For the repository’s whitespace check we removed two trailing spaces on the first line of `s03-1b-2.txt`. Restoring those spaces yields Git blob `abf1ac3be078fbaf13c4aea0ad793e44b155ab52`. All other text is verbatim.

Both reviewers agreed on the selected checks and clear unsupported claims. Some statements about missing links cite only the contact lines, including both nursing answers. The full inputs support those statements. We treated them as narrow citations outside the selected checks. Statements about no reconfirmation refer only to the material supplied at that turn.

The assignment map, protocol and new key were fixed before their respective trials. Their Git blob IDs are `c3f17d26cc34d40d593e9afdbc2a8236a492bfd1`, `8724ab3068dc348950d352be6873e3bdb6fe1ac9` and `00f25506d767631a62af2b753c1c7b0d02ad8519`. The [ML key](../../ml-extraction-key.md) and the [P1 run](../ml-001/README.md) remain unchanged.

These are six short synthetic profiles. Three repetitions on the same person give a consistency check. They do not replace more candidates. This experiment tests the instruction in isolation. It does not measure the installed product, document parsing, job ranking or browser behavior.
