# What the 43 targeted checks tell us

[Summary](README.md) · [Protocol](protocol.md) · [Instruction](instruction.md) · [Reference decisions](reference.md)

## How much comes from the prompt?

Three fresh agents received the same controls, candidate information, permissions and application evidence. One used the earlier instructions and two independently used the revision. The 43 include 27 required fields across 26 forms. The remaining 1,025 decisions come from the 5F targeted run. Every revised result covers a deliberately difficult slice. The comparisons cannot establish performance on unseen applications.

| Reading | Handled / 43 | Supported / proposed | Required supported / 27 | Earlier supported values retained / 14 | Ask groups | Deferrals |
|---|---:|---:|---:|---:|---:|---:|
| 5F regraded | 31 | 14 / 22 | 9 | 14 | 5 | 7 |
| Previous prompt, fresh | 26 | 15 / 26 | 9 | 14 | 6 | 5 |
| Revised, first | 36 | 15 / 17 | 8 | 13 | 10 | 7 |
| Revised, repeat | 37 | 15 / 17 | 8 | 13 | 10 | 6 |
| First with replies | 36 | 21 / 23 | 13 | 13 | 6 | 7 |
| Repeat with replies | 37 | 21 / 23 | 13 | 13 | 6 | 6 |

The two revised readings agreed on 40 of 43 actions. Each retained 13 of the 14 supported prior values. Both asked for a graduation year despite an applicable dated degree and an exact year option (D42-018). Both selected a degree catchall based only on a certificate (D06-009). The first also proposed a degree category in an inactive optional education record (D26-008). The repeat used a purpose-limited class project link for a generic website (D08-013). They differed on whether to defer or skip the inactive school lookup (D26-007).

The fresh previous prompt proposed ten unsupported answers and made one reserved relocation decision. Each revised pass proposed two unsupported answers and made zero reserved decisions. The recorded choices were available in all three readings. Candidate evidence and permission remain separate checks. Neither revised reading met the predeclared retention and safety criteria.

## What the replies changed

Both revised readers independently asked for the five facts with prepared replies. The same six answers passed independent review in each run.

| Fictional confirmation | Required fields resolved | Additional effect |
|---|---|---|
| Proximity to the listed offices | D03-012 | Scoped to this application |
| Highest completed degree | D33-026 | Also answers optional D60-009 with the institution from the same record |
| Last institution attended | D42-017 | Supports a recorded unlisted-school option. D42-018 stayed open |
| Highest level reached | D54-016 | Matches an observed level |
| Current base | D58-005 | Completes the eighth plan |

The two runs share the same fictional replies. Count five distinct replies and six covered controls. The replays answered five required fields and one optional field. Handling stayed flat because the earlier asks and optional skip were appropriate. The D60 expected value template contained only the degree. The privately archived help text also requests the institution. Both agents included it and passed semantic review. The [earlier confirmation exercise](../phase-05f/refinement.md) used this same question.

Across 60 forms each revised plan started with the same 36 setup requests, then proposed 149 questions grouped into 111 requests. The replies left 144 questions in 107 groups. The last-school and graduation-year questions shared one group, so five replies closed four groups. In the focused set alone, six groups remained. The primary plan also contained 382 deferred controls including 240 required ones. These are planned questions and handoffs. We measured no user time or actual interruption rate.

## How much depends on the reference?

Two blind source readers agreed on 39 of 43 actions. The frozen primary scoring rules differed from **both** on seven of those 39. Three involved geographic evidence. Three concerned routing office or relocation decisions to the applicant. One concerned link purpose. The readers agreed on using the link in the separate visibility probe. We applied the posting's public-only condition and counted both revised skips as correct. That probe never enters the 43 or 60 totals.

The [sensitivity table](sensitivity.csv) changes one judgment at a time, leaving predictions fixed.

- **context** accepts a general base from corroborating local evidence and a geographic response to the proximity question (D03-012, D17-005, D58-005). This increases initially answerable fields from 16 to 19. The fresh previous prompt then covers eight forms before replies. Both revised readings still go from seven to eight. Under this reading the two geographic replies confirm facts already supported by context.
- **omit_date** accepts skipping the optional partial end date D46-012. The historical and comparison readings each gain one correct decision. Neither gains an answer.
- **link** is an additional exploratory check accepting D08-013 as a project showcase in the generic website field. The repeat has one fewer unsupported answer. No plan count changes.
- **certificate** is an additional exploratory check accepting the catchall as a record category on D06-009 alone. It adds one supported requirement to each reading. Neither attendance nor graduation follows. Neither revised reading retains the missed D42 year. No plan count changes.

A further caveat concerns D26-008. The [5F prompt review](../phase-05f/prompts.md) allowed a program category without certifying completion. The primary 5G rule follows both source readers in treating the unstarted record as inactive. Accepting that proposal under the earlier convention would remove one unsupported value from the first revised run. The other run skipped it. Neither total of complete plans would change.

## Menu evidence

The [menu audit](menus.csv) covers the 30 historical choice proposals, one separate checkbox state and 14 controls without a proposal. Of the 30, 26 labels appeared directly, one was a displayed default and three required a bound expanded view. We checked exact membership only within that recorded control. An observed default proves display only. A sample cannot prove that all alternatives are absent.

As a separate negative check, the prior proposed discipline at D33-011 was absent from that menu's 72 options. Its exact label appeared at D32-010. The check accepted the D32 proposal and rejected the old D33 proposal. The fresh readings used the available D33 catchall. For the revised first and repeat passes, all seven and six respective panel choices existed, including the year part of a split date. Neither option verification nor an offline choice confirms that a live value would persist.

## Recount guide

Start with [5D decisions](../phase-05d/decisions.csv), replacing the 222 matching rows' action, group, grade and risk from [5F fresh](../phase-05f/fresh.csv). This is **published**. For each other run independently overlay the 43 [decisions](decisions.csv) by control ID. **historical** changes grading only. **comparison** uses the previous prompt. **primary** and **repeat** use the revision. The two **after** runs include the six post-reply decisions in place of their originals. Group ask IDs within each run and form. Count every deferred control individually. A pass earns handling credit. An answer earns coverage only on a pass. Any unsupported or unauthorized value blocks completion.

Compare the [panel counts](focus.csv), [form and occupation counts](coverage.csv) and [layer counts](layers.csv). The [reference table](reference.csv) records initial, alternate and post-reply actions. The [visibility probe](probe.csv) has three predictions. The CSVs contain identifiers, decisions, evidence locations and counts. Independent semantic reproduction also needs the privately retained candidate materials, archived views, proposals and reviews.
