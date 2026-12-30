# Phase 5F · Reducing unsupported claims and unnecessary questions

[Prior results](../phase-05d/README.md) · [Protocol](protocol.md) · [Instruction under test](instruction.md)

**Test targeted questions further. Keep v0.1 and the current product behavior unchanged.** On 60 recorded applications, targeted questioning used 36 setup requests across 30 fictional candidates. Fresh agents produced seven complete offline plans, the same number as asking all 90 questions upfront. The sets differed by one employer each. Neither revised prompt met the safety and retention criteria.

| Question policy | Setup requests | Required answers | Remaining ask groups | Required deferrals | Complete plans |
|---|---:|---:|---:|---:|---:|
| Original information | 0 | 242 / 679 | 152 | 226 | 5 / 60 |
| Phone, home and LinkedIn upfront | 90 | 295 / 679 | 90 | 254 | 7 / 60 |
| Targeted, using archived decisions | 36 | 295 / 679 | 105 | 239 | 8 / 60 |
| Targeted, fresh reading | 36 | 293 / 679 | 106 | 240 | 7 / 60 |

**Use the fresh result when planning.** Agent choices diverged on office proximity and present location. Seven plans covered all observed requirements without any unsupported proposal. Each had at most six required controls. None required specialist information. No live entry, verification, upload or submission occurred. User effort remains unmeasured.

## Findings

1. [Evidence and prompts](prompts.md) · The first revision avoided the five original risks. Two other proposals lacked support. One was also present in the fresh original. The narrower revision still proposed an unavailable menu option. It preserved only 69 of 79 historically accepted values. All six separate tests with explicit confirmation passed. Preserve the historical scores and resolve disputed labels before selecting another prompt.
2. [Targeted questions](onboarding.md) · Asking when a requirement needed a fact cut setup requests by 60% relative to blanket setup. The fresh reading gave up two supported required and 29 other answers compared with blanket setup. The 142 estimated setup and follow-up groups exclude deferrals. The data cannot establish fewer total interruptions.
3. [Permission blockers](permissions.md) · Of 178 blocked requirements, 59 are candidates for separately authorized reuse, 37 need context and 82 belong with the applicant. Even resolving the first 96 would close at most one more form in the blanket scenario. No grant changed.

## Fresh targeted results by occupation

Columns show supported answers over active requirements. A dash indicates no observation. All includes the other shared fields and application-specific decisions. Each occupation has six employers. The [full table](policy-layers.csv) also records correct non-answers separately through the handling total. The [employer and career-stage breakdown](policies.csv) includes every comparison.

| Occupation | Core alone | Mixed | Specialist | All | Complete plans |
|---|---:|---:|---:|---:|---:|
| Software engineering | 27 / 40 | 0 / 2 | — | 27 / 61 | 0 |
| Machine learning | 25 / 45 | 0 / 1 | 0 / 2 | 28 / 78 | 0 |
| Platform and reliability | 22 / 36 | 0 / 3 | 1 / 5 | 24 / 50 | 1 |
| Forward-deployed engineering | 27 / 37 | 0 / 1 | — | 30 / 58 | 1 |
| Product management | 29 / 42 | 0 / 3 | 0 / 2 | 30 / 67 | 1 |
| Marketing | 27 / 41 | 1 / 4 | 0 / 6 | 29 / 90 | 0 |
| B2B sales | 27 / 35 | — | — | 27 / 42 | 2 |
| Project management | 28 / 42 | — | 0 / 1 | 29 / 75 | 1 |
| Retail sales | 31 / 37 | — | 0 / 5 | 32 / 52 | 1 |
| Registered nursing | 27 / 44 | 0 / 1 | 1 / 10 | 37 / 106 | 0 |
| **All 60** | **270 / 399** | **1 / 15** | **2 / 31** | **293 / 679** | **7** |

The agent handled 452 of 455 core controls, 15 of 15 mixed and 32 of 33 specialist controls correctly. Handling includes appropriate questions, deferrals and skips. The separate targeted and prompt trials share archived material, so their gains cannot be added.

## Next decision

Keep the holdouts sealed. First resolve how to score highest and latest claims, permitted link purpose and ambiguous proximity. Then test a focused confirmation at the point of uncertainty. Require every proposed dropdown value to appear in the observed choices or stay unresolved. Compare one reading on the same development forms and count actual follow-up interactions before claiming effort savings.

## Living checklist

- [x] Reproduce both frozen scores and select 171 education and link controls from the 60 development forms.
- [x] Compare the two instructions blind. Check each previous success and every new error.
- [x] Test explicit confirmations in isolation on six copies of recorded controls.
- [x] Review the narrower follow-up instruction against all 171 controls and test a separate verifier on the 84 historical proposals.
- [x] Measure [targeted questions](onboarding.md) across two employers against the original and blanket scenarios. Verify with a fresh reading.
- [x] Independently classify the [178 blocked requirements](permissions.md) and adjudicate disagreements.
- [x] Recount the split results independently, document limitations and prepare the experimental checkpoint.

## Verification

The [starting checkpoint](https://github.com/neonwatty/job-apply-plugin/commit/3d14052d560ed71f689329e7db15d68906c127c7) supplied the original forms and scoring definitions. The private archived evidence was verified against its manifests. We used fresh Codex agents with the session default and no model overrides. Assignment instructions separated their inputs in a shared workspace. Reviews were performed by model agents. No applicant verified these fictional examples.

Independent recounts reconciled 7,200 onboarding summary cells, 180 question choices including empty opportunities, 222 replay assignments, all 178 permission classifications, 72 prompt breakdown rows, 84 verifier decisions and six confirmation checks. The 11 CSVs contain counts, IDs and decision codes. Actual observations, values and detailed judgments stay local. Repeating the semantic evaluation requires those records. The final local manifest has SHA-256 digest `81ea8621ccc4554bc739ebe9494696cd0422bf3095d4259e93944bb771578dd0`.
