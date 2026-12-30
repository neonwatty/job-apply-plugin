# When can two application questions use the same knowledge?

[Study and checklist](README.md) · [Variation catalog](variations.csv) · [Field dictionary](fields.csv) · [Other decisions](contexts.csv) · [Occupation evidence](occupations.md)

**Look at what would change a truthful answer.** The section, help, selected country, choices and time horizon can matter as much as the label. Map the meaning before proposing a value. A repeated question can still require a separate decision or verification.

## What the data shows

We grouped 1,068 observations into **390 variants**. Each variant describes one interpretation and handling pattern. Two variants describe unresolved controls. Different conditions can still occur within a variant. For example, an attendance question can require different numbers of office days.

| Comparison | Observed result | What to test |
|---|---|---|
| Same interpretation across phrasings | 64 variants had more than one normalized wording. | Retrieve the same kind of evidence when a label changes. |
| Same interpretation on different controls | 50 variants appeared in multiple control types. | Keep meaning stable across radio groups, menus, free text and other controls. |
| Same label with different handling | 24 of 472 normalized labels needed multiple variants. Nine of those needed different concept sets. | Check context before carrying an answer forward. |
| Repeated versus rare | 97 variants appeared at multiple employers and account for 771 controls. The remaining 293 appeared at one employer each. | Report first encounters and repeat performance separately. A rare decision still matters. |

The second employer in each pair contributes 525 controls. For 492 of them, the same set of broad concepts occurred somewhere among the first employers of the 30 pairs, ignoring the order of the codes. Only 356 had a matching variant there. Restricting both groups to required controls gives 299 concept matches and 193 variant matches among the second group’s 332 required controls. These are retrospective comparisons across two groups of employers. Both groups helped define the vocabulary. The [phase 4 findings](phase-04/findings.md) show how fresh agents interpreted these variations.

## Examples for a reviewer

Use the employer and one-based field number with [capture IDs](paths.csv). The exact questions and choices remain in the private development set.

| Pattern | Examples | Expected distinction |
|---|---|---|
| Same fact, many expressions | Concept Reply #009, Comfrt #016, Aviator Nation #011 | Current US work authorization appears in 11 normalized phrasings and four control types across 25 employers. Match the jurisdiction and time, then choose the right representation. |
| One word, different meaning | Perplexity #001 and Rev #001 | An unspecified name field differs from a legal-name instruction in help text. Check which components the first control expects. |
| Identical wording, different choices | Aviator Nation #011 and Vals AI #008 | A yes or no control needs current authorization. A status menu additionally needs the applicant’s actual category. Vals AI also requires a handoff. |
| Different records in one form | Salomon #011 and #019 | Employment and education descriptions belong to different records. Date labels can repeat in both sections as well. |
| One answer versus several facts | Perplexity #006, Concept Reply #010–011, Silverback #012 | The first combines both sponsorship horizons, the second separates them, and the third asks about authorization without sponsorship. Check polarity, jurisdiction and employer scope. Missing future evidence remains unknown. |
| Extra condition | Tekmetric #017, Cloaked #006, Rogo #014 | Check transfer, renewal or portability conditions explicitly. A generic sponsorship answer can be insufficient. |
| One fact, several checks | Liatrio #008, #015, #016 and #020 | Three link controls and one confirmation. Preserve every occurrence. Verify #008 and #015 before the declaration at #016. Check the later link at #020 separately. |
| Permitted alternatives | Rev #004, Cari #007, Rogo #008 | One accepted link, an allowed absence response, or a choice between notice and start date. Do not require all alternatives. |
| Who is deciding? | Quora #010, Palantir #010, Match Group #019 | A preferred interview programming language, self-reported language skills and desired opportunities all need different evidence. Ability does not establish intent. |
| Units and time | Silverback #011, Rev #015, SOVRA #007 | A monthly budget for one account differs from an annual budget directly owned or managed. Cash compensation requires the right components, period and currency. |
| No safe option | ZipRecruiter #012, Squishable #014, BetterUp #010 | Flag a missing date interval, overlapping or incomplete tenure bands, or no response for an applicant who cannot reach any listed office. Never choose the nearest answer solely to make progress. |
| Unclear meaning or requirement | Rocket Partners #011, Quiq #011, Tevora #020–021, Rev #011 | Two optional link destinations and one required textbox remain unresolved. Tevora’s next field handles consent separately. Rev’s starred pay question describes itself as optional. Keep its status unclear. |

## How to use the catalog

A concept identifies what to look up. A variant describes the way the employer asks. A control is a specific occurrence on one step. A plus sign in the catalog lists the concepts involved. Check the example for whether a condition, choice or combination applies. The example check belongs to the cited observation. Other instances may differ.

Preserve the original options and any selection limit. A sampled list shows examples only. A single preselected value is a default. Neither proves what the complete list contains. A control required inside a repeatable entry is only required when that entry is active. Treat unseen branches as unknown.

The 390 variants comprise 157 profile patterns, 50 role-evidence patterns and 183 other contextual patterns. These are review labels. A future agent should identify the needed concepts and explain the applicable distinctions in its own words. It should receive the field and context definitions plus the observed application, with this catalog and the answer key withheld.

For counting only, normalize Unicode, case, whitespace and trailing question marks, periods, colons or asterisks. Use the recorded required status separately. Group like search widgets together. Keep the original wording available for interpretation. No keyword rules assign meaning.
