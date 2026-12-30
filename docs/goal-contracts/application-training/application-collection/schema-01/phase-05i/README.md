# Phase 5I · What opening the menus changed

[Study index](../README.md) · [Starting plans](../phase-05g/README.md) · [Permission scenarios](../phase-05h/README.md)

**One more complete offline plan with existing information.** Opening the three missing menus raised coverage from 294 to 295 of 679 required fields and from eight to nine of 60 development forms. D52, a B2B sales form, already had a confirmed calling country. Its other six requirements were covered.

We revisited the three original blank applications in Chrome on 30 December 2026. We opened the phone menus and briefly typed a city name into a location search, then cleared it. No option was committed. We entered no applicant information, uploaded no file and submitted nothing. This tests whether an agent can propose a supported option. Live acceptance and persistence remain untested.

## Three decisions

| Field | What the browser showed | What a reader can do |
|---|---|---|
| D52-004 · Sales · Greenhouse | The required country selector belongs to the phone group. Several countries share a prefix. | Match the confirmed calling country and code for the selected number. This completes the plan. |
| D29-004 · Retail · Greenhouse | A separate menu on this form showed the same options. | Ask for the calling country. The phone number alone cannot settle it. Completing this plan also needs separately authorized work eligibility information. |
| D40-005 · Platform engineering · Ashby | No choices before typing. Five same-name cities appeared after searching. The first was highlighted while the field still held the query. | Ask for the current base. A résumé contact location has narrower scope. Match city, region and country together. Two work questions also remain. |

**Collection rule.** When a required choice is missing from a snapshot, capture that control open, with its label and nearby context. Retain the exact matching choice and enough alternatives to show ambiguity. For a search field, record the query and visible suggestions. An automatic highlight is evidence of an available option. Verify the committed value separately after any future authorized entry.

## How much depends on other assumptions?

Each cell gives **covered requirements out of 679 · complete plans out of 60**. The columns are cumulative within a row. The rows are alternative [5H scenarios](../phase-05h/protocol.md). No real permissions changed.

| Permission scenario | Archived | Open menus | Menus and two fictional confirmations |
|---|---:|---:|---:|
| Existing 5G permissions | 294 · 8 | **295 · 9** | 297 · 9 |
| Separate permission for dated answers if still current | 297 · 8 | 298 · 9 | 300 · 9 |
| New confirmations and grants, US explicit in each work question, plus age thresholds | 339 · 8 | 340 · 9 | 342 · 10 |
| Also carry US context under dedicated eligibility headings | 341 · 9 | 342 · 10 | 344 · 11 |
| Also carry US context under generic headings | 349 · 9 | 350 · 10 | 352 · 12 |

D29 adds a plan only with both a confirmed phone country and the US authorization answer. D40 adds a plan only under the broadest interpretation. Its sponsorship question relies on the preceding US authorization question under a generic heading. Both time horizons need evidence. The unmarked explanation in D40-013 stays with the applicant. If it becomes mandatory, the last cell falls to **352 of 680 and 11 plans**. If D08-011 also becomes mandatory, the count is 352 of 681 and 11 plans.

## Coverage by occupation

Each occupation has six forms. The left and right numbers show **existing permissions with menus → broadest fictional scenario with menus and both confirmations**. The difference includes the 5H assumptions. Only sales gained a plan from observation alone. A dash means no required field in that layer. The all-fields column also includes other layers.

| Occupation | Core | Mixed | Specialist | All required | Complete |
|---|---:|---:|---:|---:|---:|
| Software engineering | 27 → 32 / 40 | 0 / 2 | — | 28 → 33 / 61 | 0 → 0 |
| Machine learning | 25 → 30 / 45 | 0 / 1 | 0 / 2 | 28 → 33 / 78 | 0 → 0 |
| Platform and reliability | 22 → 29 / 36 | 0 / 3 | 1 / 5 | 24 → 31 / 50 | 1 → 3 |
| Forward-deployed engineering | 27 → 28 / 37 | 0 / 1 | — | 29 → 30 / 58 | 1 → 1 |
| Product management | 29 → 36 / 42 | 0 / 3 | 0 / 2 | 30 → 38 / 67 | 1 → 1 |
| Marketing | 27 → 29 / 41 | 1 / 4 | 0 / 6 | 29 → 32 / 90 | 0 → 0 |
| B2B sales | 28 → 32 / 35 | — | — | 28 → 32 / 42 | 3 → 3 |
| Project management | 28 → 35 / 42 | — | 0 / 1 | 29 → 37 / 75 | 1 → 1 |
| Retail sales | 32 → 36 / 37 | — | 0 / 5 | 33 → 38 / 52 | 2 → 3 |
| Registered nursing | 27 → 35 / 44 | 0 / 1 | 1 / 10 | 37 → 48 / 106 | 0 → 0 |
| **All 60** | **272 → 322 / 399** | **1 / 15** | **2 / 31** | **295 → 352 / 679** | **9 → 12** |

## Evidence and recount

An independent reviewer compared all three URLs and arrival views with their originals. The only differences were changing iframe identifiers and tab focus. The private archive holds 24 paired screenshots and text snapshots plus three detail images. Each phone menu exposed 244 options in its text snapshot. We checked each form separately. The location search shows a sample of results for one query.

Two fresh readers each assessed the same three selectors twice, first with the targeted profile and then with the revised profile. They agreed on all six [decisions](decisions.csv), including the exact options and evidence for each answer. D52 was unchanged. Only the selected phone record for D29 and current base for D40 came from the [earlier fictional setup](../phase-05d/README.md). For the combined scenarios we assume a new permission tied to the updated revision for the same employer, application and scope. The earlier grant cannot carry over automatically.

To reproduce [the 30 scenario rows](scenarios.csv), start with the corresponding [5H row](../phase-05h/scenarios.csv) for each of the two readings. Pair the first reading with reader A and the repeat with B. Each archived row uses the corresponding 5H scenario’s 1,068 decisions. Its three selectors retain their original 5G actions. Change only D52 from defer to answer for the current stage. The revised stage additionally changes D29-004 and D40-005 from ask to answer. Count a plan only when all observed requirements have supported answers and no proposal, even optional, is unsupported or unauthorized. [Occupation counts](occupations.csv) retain both readings for the first and last permission scenarios.

Only three controls received new matching decisions. Each reading retains two unsupported proposals across the corpus, one on a required field. The 12-plan scenario still leaves 327 requirements open. These selected cases cannot estimate an unseen application's success rate.

**Next.** Keep the schema fixed. Recheck the [5G errors](../phase-05g/results.md) involving a certificate, inactive education record, purpose-limited link and missed graduation year before considering a prompt change or opening the six holdouts.

An independent recount reproduced all 12 reader decisions, 30 scenario rows and 132 occupation rows.

## Living checklist

- [x] Identify the exact three development requisitions and preserve the original plans and six holdouts.
- [x] Check the three selectors on blank forms in Chrome and retain paired evidence privately.
- [x] Independently verify form identity, control context, choices and capture limitations.
- [x] Compare two readers, separate hypothetical confirmations and recount both development readings.
- [x] Independently check the public tables and conclusions, then prepare the experimental checkpoint.

The local evidence and result manifest has SHA-256 digest `91154f09630ad6484fd42e2da450c4ad502ae9de7c06f1ba00c50efd1cdc2c77`.
