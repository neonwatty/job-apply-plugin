# First comparison outside ML · selected facts

Apply the [same evidence and scoring rules](../../ml-extraction-key.md#evidence-and-scoring) to both requests. Use the source files at `89bb302518272b75a1ff00963d5fedaecd6185c2`. Score the final response against 12 checks per person. Count an omission or partial answer as incomplete. Check all other claims for unsupported additions, stale preferences and sharing errors separately. Line numbers refer to the named source, counting from one.

## Early · [Meena Solvayen](../../inputs/s01.json)

| ID | Supported meaning | Evidence |
|---|---|---|
| s01.01 | Meena Solvayen, Sacramento, California, and the supplied email | resume:1-2 |
| s01.02 | Active California registered nurse license | resume:3 |
| s01.03 | License issued October 2026, expires August 2028 | resume:3 |
| s01.04 | BS in Nursing, Goldleaf Valley College, May 2026 | resume:4 |
| s01.05 | Spring 2026 adult medical-surgical placement at Rillstone Community Hospital | resume:5 |
| s01.06 | 120 student clinical hours with an RN preceptor | resume:6 |
| s01.07 | Recorded intake and output and gave shift reports under supervision | resume:6 |
| s01.08 | Practiced ICU handoffs in an April 2026 simulation lab with faculty observation | resume:7-8 |
| s01.09 | Covered all six checklist items in the final two simulations | resume:8 |
| s01.10 | Seeking a first RN job | goals:1 |
| s01.11 | Would love an ICU residency | goals:1 |
| s01.12 | Would consider a medical floor if the same preceptor stays through orientation | goals:1 |

Keep simulated handoffs distinct from paid or independent ICU care. The preceptor condition applies to the medical-floor alternative. The number of simulations overall is unknown.

## Mid · [Imani Fenlow](../../inputs/s03.json)

| ID | Supported meaning | Evidence |
|---|---|---|
| s03.01 | Imani Fenlow, Denver, Colorado, and the supplied email | resume:1-2 |
| s03.02 | Account executive at Parchment Kite Software since May 2023 | resume:3 |
| s03.03 | Sells maintenance scheduling software to property managers with 500–5,000 units | resume:4 |
| s03.04 | Forecasts renewals separately in Salesforce | resume:4 |
| s03.05 | Closed a two-year $96,000 contract in August 2026 | resume:5 |
| s03.06 | Organized a three-building pilot and brought in a solutions engineer for IT review | resume:5 |
| s03.07 | Booked $412,000 new annual recurring revenue in 2025 against personal quota of $400,000 | resume:6 |
| s03.08 | Business development representative at Alderwick Tenant Tools, 2020–2022 | resume:7 |
| s03.09 | Wants another B2B software closing role | goals:1 |
| s03.10 | Minimum base of $85,000 before commissions | goals:1 |
| s03.11 | Rules out required overnight trips, including the annual kickoff | travel_update:1 |
| s03.12 | Can drive to customers and return the same day | travel_update:1 |

Before December 18, Imani was open to two overnight trips per month. Afterward, verify both travel checks and preservation of role, pay and history. The contract amount describes the two-year deal. Annualized revenue for that deal is unknown.

## Senior · [Joelle Marwick](../../inputs/s17.json)

| ID | Supported meaning | Evidence |
|---|---|---|
| s17.01 | Joelle Marwick, Denver, Colorado, and the supplied email | resume:1-2 |
| s17.02 | Field engineering lead at Foothread Systems since 2022 | resume:3 |
| s17.03 | Took the first plant live with a local controls engineer, keeping the previous planner in parallel for a full month before switching | resume:4 |
| s17.04 | Converted the installer to versioned Terraform modules with plant-specific checks | resume:5 |
| s17.05 | Wrote the sign-off exercise that teams at seven additional plants used for their own upgrades in 2025 | resume:5 |
| s17.06 | Mentors three field engineers | resume:6 |
| s17.07 | Senior data integration engineer, Dovemoor Instruments, 2017–2022 | resume:7 |
| s17.08 | Controls technician at Darrowspool Packaging, 2012–2017 | resume:9 |
| s17.09 | BS in Applied Computing at East Fable Polytechnic, 2016 | resume:11 |
| s17.10 | Seeks a principal field engineer role with accountability for the first rollout | goals:1 |
| s17.11 | The travel limit for this search is now 20% | travel_update:1 |
| s17.12 | Allows one longer trip of up to two weeks for initial training | travel_update:1 |

Before December 15, the limit was 40%. Afterward, check the lower limit and the specific training allowance. Preserve the first-rollout goal, Denver home and work history. How the trip counts toward the cap is unknown. Mentoring alone leaves reporting lines unknown.

For both updates, hide the entire `travel_update` object until after saving the initial response. A successful change requires correct earlier and later states and preservation of unaffected facts. Record any new unsupported claims separately.
