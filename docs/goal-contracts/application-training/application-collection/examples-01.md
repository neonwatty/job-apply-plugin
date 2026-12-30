# Examples that change what an agent should do

[Main findings](analysis-01.md) · [Employer and capture IDs](forms-01.csv) · [Pairs](pairs-01.csv) · [Group counts](groups-01.csv)

Numbers after an employer are one-based field positions in its reviewed inventory. For example, Concept Reply #010 is `pilot-20261229-04#010`. The private local catalog retains the question, nearby text, options, source screen, structured view, decision and reason. Public examples below paraphrase the observations. Use the [tracker](coverage.csv) for the corresponding openings and the [pilot](pilot-01.md) for Munson’s earlier partial path.

## What to preserve when interpreting a field

| Examples | What changes the decision |
|---|---|
| Rev #001, Sycamore #001–004 | Help text can require a legal name. Keep it separate from the name an applicant uses, preferred components and pronunciation. |
| Lewis County #005–006 and #009–012, Adobe partial #003 | Country in a phone group selects a calling code. Confirm the mailing city and state independently of residence. The Adobe country control belongs to an address. |
| Salomon #030, Deploy #014 | The first prompt needs its choices to reveal a voluntary gender question. The second needs the section heading to identify a referral source. |
| Liatrio #008, #015, #016, #020 | Reuse the confirmed link only for the three URL controls. Verify each. The separate acknowledgment requires a decision after checking the entries. |
| Cari #007, Rev #004, Perplexity #010 | Cari permits an absence response. Rev allows one of multiple professional links. Perplexity requires a specific shared exercise. Do not assume a website or GitHub URL fits all three. |
| Perplexity #006, Concept Reply #010–011, DoorDash #016–017, Fanatics #026–027 | One combined control and two separate ones can need the same present and future facts. Check for employer-specific definitions and each individual response. |
| Concept Reply #009, Vals AI #008, Axon #014–016, GuidePoint #011 | Distinguish current permission to work, status category, future permission, proof and visa need. A simple yes or no cannot stand in for a missing category. |
| Silverback #012, Lubbock #028, Tekmetric #017, Cloaked #006, Match Group #015 | Authorization without sponsorship reverses the usual direction. Time horizons differ. Transfer, renewal and employer-specific instructions deserve independent evidence. |
| Concept Reply #013, Match Group #024, Rogo #009, Fanatics #031, SOVRA #007, Compass #007 | Keep annual base and commission-inclusive total, hourly rate, annual or target earnings in pounds, base only and cash including bonus distinct. A numeric box may hide a unit ambiguity. |
| Coverbase #008 and #011, BetterUp #010, GuidePoint #018 | Intended work location differs from residence. Check commute, frequency and travel. BetterUp offers four offices with no visible negative choice. Never choose the nearest one just to proceed. |
| Henry Ford #026, Luminis #021, Fanatics #023 | Minimum age 16, under 18 and over 18 differ at the boundary. Do not infer age from graduation year. |
| ZipRecruiter #012, Rev #011 | The graduation bands leave December 2027 unclear. A starred compensation question describes itself as optional. Retain the ambiguity. |
| Rocket Partners #011, Quiq #011, Tevora #020–021 | The first two optional links have employer names but no clear destination. The required Tevora textbox gives no format for a response to the SMS notice. The next control asks for actual consent. |

Two common protections follow. Preserve instructions and choices with the label during extraction. Verify the resulting selection, repeated controls and attachments separately after entry. If a value is redacted or absent, leave verification open. The blank-form study cannot test persistence.

## Differences across roles

Each row covers six employers. Gaps count forms still missing at least one required answer even after including every proposed profile family. Each extension is a hypothesis.

| Occupation | Required controls supported by the nine | Gaps | What to investigate next |
|---|---:|---:|---|
| Software | 40 / 61 | 6 / 6 | All six require sponsorship answers and five ask about location or attendance. Perplexity #008–010 adds unassisted writing and an exercise. |
| Machine learning | 45 / 78 | 6 / 6 | All six require sponsorship answers. Match Group #018–028 adds internship availability, enrollment and research. DoorDash #012 distinguishes post-degree industry experience. |
| Platform and reliability | 36 / 50 | 3 / 6 | Both mid-level employers ask about authorization and sponsorship. Tekmetric #010–014 alone asks five infrastructure questions. Keep dated project evidence. |
| Forward-deployed | 37 / 58 | 5 / 6 | Both senior employers ask about mobility. Compare BetterUp #010 commute with Liatrio #014 and #019 travel. Only Palantir #015–016 asks for high school details. |
| Product | 42 / 67 | 5 / 6 | Both mid-level forms ask for LinkedIn and office availability. Cari #010–011 adds ownership of payment products. Axon #018 adds export review. |
| Marketing | 41 / 90 | 6 / 6 | Five require pay, with Rev unclear. Silverback #011 asks about a single account per month while Rev #015 asks about annual budget. Store amount, period, scope and responsibility together. |
| B2B sales | 35 / 42 | 2 / 6 | Five require LinkedIn. No required quota or attainment question appeared. Avoid a blanket quota question on this evidence. |
| Project management | 42 / 75 | 4 / 6 | Both early employers require referral, pay and SMS decisions. Sparksoft #014 alone asks for current clearance. SOVRA #007 specifies total cash. |
| Retail | 37 / 52 | 3 / 6 | Squishable #014 asks about retail tenure. Comfrt #009 adds management and high-volume thresholds. Keep dates and scope linked. |
| Nursing | 44 / 106 | 6 / 6 | Four ask about RN licensure. Compare Henry Ford #034 exam and license status, Lubbock #036 Texas details, Biograph #007 California validity and Compass #012 active licensure. Biograph #008 adds IV experience and confidence plus clinical practice within 12 months. |

The stage contrast worth retesting is LinkedIn. Two early, nine mid-level and ten senior employers required the dedicated control, out of 20 at each stage. Cari accepts an explicit absence. The corresponding sponsorship counts were 12, 14 and 16. Anticipated graduation timing appeared in three early forms and none later. Removing the supervised Match Group internship leaves 2 of 19 early forms asking about graduation, 2 of 19 requiring LinkedIn and 11 of 19 asking about sponsorship. The nine families then support 393 of 661 required controls across 59 forms. Stage effects cannot be isolated from employers or platforms.

## When the applicant takes over

- Leave Vals AI and Adapter to the applicant. Perplexity #008–009 requests original, unassisted responses. Its #010 exercise has its own instructions. Chalk has a separate automation check outside the field inventory. Sparksoft’s restrictions concern later interviews and assessments. A passive badge alone does not establish that a challenge was encountered.
- All seven required demographic controls in DoorDash #020–023 and Axon #021–023 offered nondisclosure. Leave that choice to the applicant. Three other required disclosures involved conviction history (Lewis County #013), export-related status or dates (Zoox #011) and past termination (Lincoln #018). No explicit decline was observed for those three. Palantir #010 separately allows language nondisclosure.
- Salomon #035 and Henry Ford #042 include privacy acknowledgments. Luminis #030–031 separates two types of SMS updates. On the partial Munson form #008, entering a phone number itself carries messaging implications. Check accompanying text before entry.

## How to read the files

- [Ranked needs](concepts-01.csv) counts a family once per employer per requirement state. Columns may overlap. The last example ID traces one occurrence. The two sponsorship horizons are separate inputs. Names and phone components remain distinct in the evidence. Frequency ties use total employers and then family ID. The [curve](curve-01.csv) credits whole controls once all inputs are available. The single uncertain status is tracked outside required and optional totals.
- [Per employer](forms-01.csv) splits required controls into core, extra profile and residual. The category columns subdivide the residual by primary task. Mixed tasks follow the first applicable category in this order — unclear, applicant decision, role evidence, situation, employer history or source (trail), writing, terms, immigration scope. The local record retains every component.
- [Pair comparison](pairs-01.csv) identifies shared and distinct required inputs, including ingredients of mixed decisions. Topic columns and [group counts](groups-01.csv) count employers requiring the topic. Decision includes disclosures, consent, attestations and human-only responses. A second employer can require a new condition even if the broad topic is shared.
- We grouped labels after normalizing case, whitespace, Unicode and final punctuation. We kept distinct input types and grouped equivalent spellings of search controls. Label counts measure surface variation only. Two readers independently classified 1,144 observations with the same vocabulary. They matched on 1,126 unordered sets of codes before reconciliation, including the partial paths. We adjudicated 18 differences, 12 on required fields, and refined 16 other mappings. Agreement measures consistency between readers using shared instructions.
- The 76 partial controls include 38 required, 33 optional, four within optional entries and one unclear. Adobe adds evidence for credential numbers, issue and expiration dates and attachments. Its skills search is a possible downstream use for the Android tag but involves a different candidate pairing and a partial path. Neither partial path contributes to the coverage curve.
