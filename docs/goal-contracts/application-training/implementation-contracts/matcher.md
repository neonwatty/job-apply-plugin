# Deterministic matching

[Implementation plan](matcher-plan.md) · [Contracts](README.md) · [Workflow](../job-apply-state-machine.md#3-match-one-control) · [Decision schema](decisions.schema.json) · [Worked output](decisions.example.json)

**Proposed TypeScript function** `match(form, profile, context) → Decisions`. The same inputs give the same ordered results. No model calls, text interpretation, system clock, Store access, browser work or mutations. An action describes the next step for the controller. Even `answer` grants no execution authority and proves nothing about entry.

## Pinned inputs

Use the validated [application](application.md) and reviewed [candidate snapshot](candidate.md). Pin both IDs and revisions, all cited source revisions and the v0.1 [fields](../application-collection/schema-01/fields.csv), [contexts](../application-collection/schema-01/contexts.csv) and [topics](../application-collection/schema-01/phase-04-5/topics.csv). Reject invalid inputs, broken references or drift before matching. A genuine evidence gap is a valid input.

The controller supplies this private context for the same application, recipient, profile and revisions. The [example context](context.example.json) grants full offline use of the three fictional facts wherever relevant.

```ts
type MatchContext = {
  readonly as_of: string
  readonly current_fact_ids: readonly string[]
  readonly permitted_fact_ids: readonly string[]
  readonly records: Readonly<Record<string, string>>
  readonly held_fields: Readonly<Record<string, readonly string[]>>
}
```

| Required key | Type | Meaning |
|---|---|---|
| `as_of` | Calendar date string | Fixed evaluation date in YYYY-MM-DD format |
| `current_fact_ids` | Fact ID array | Facts rechecked for currency, sourcing, validity and exact file revision when applicable. No implicit expiry interval. |
| `permitted_fact_ids` | Fact ID array | Facts available for this recipient and task after scope matching. Omission of an ID grants no use. |
| `records` | Control ID → record ID | Explicit corroborated bindings where the record needs disambiguation |
| `held_fields` | Control ID → field key array | Requested keys the applicant declined or is unsure about. No entry means no hold. |

Reject extra keys, invalid dates and unknown IDs. Resolve each reference within these pins and require unique array entries. An explicit binding must identify an existing candidate record. Every held key must occur in that control’s request. Keep context immutable with the operation. Apply a refusal or uncertainty to every occurrence of the same pending key, scope and record, including replacements. A [use-once reply](candidate.md#feedback-and-privacy) requires a fresh temporary profile and context. Invalidate dependent results on changed inputs or permissions. The controller independently checks live authority per control. Keep context out of the profile and private decisions out of the live inventory.

## First applicable rule per occurrence

Visit every control in input order. Evaluate the observation and request together. Never collapse repeats, change applicability from a proposed parent answer or infer intent from a label.

| Order | Test | Result |
|---|---|---|
| 1 | Proven inactive, including a child in an absent optional row | `skip / inactive` |
| 2 | `human`, `attest`, `consent` or `disclosure` in restrictions or contexts | `defer / owner_decision` even with offline permission |
| 3 | Unknown applicability, trigger, row state, requirement, restriction, kind or polarity, absent required row, unresolved qualifier, `unresolved` operation or any gap except `choices` | `inspect / form_gap` for the cited form detail |
| 4 | Context, mixed request, role judgment, `none` or `unsupported` transform, or unsupported operation or type combination | `defer / unsupported_request` for interpretation or owner review |
| 5 | Supported request | Resolve operands, then format only a settled result using the rules below |

A present row uses each child's own required flag. Optional status never overrides an active owner restriction. A conditional control depends on an observed trigger. An unclear transform marked as a gap needs inspection before rule 4. A known but unsupported transform defers. A `choices` gap alone waits for a settled fact. A [topic](../application-collection/schema-01/phase-04-5/topics.csv) can guide retrieval for a separate interpretation. A role description cannot by itself establish a rating, threshold, willingness or personal attribution.

## Resolve operands

Validate the [shared scope rules](README.md#shared-scope) first. Missing mandatory form qualifiers require inspection. Unreconciled candidate scope requires evidence review. For each key in `request.fields`, require exact field and scope equality. Construct the expected scope from `request.scope` plus `horizon` from `request.horizons[key]` when present. Compare purpose, jurisdiction, employer, role, conditions and horizon, including presence, as exact strings. Only resolved explicit or cited inherited qualifiers qualify. Never widen a condition or substitute a similar key. A fact for another employer supplies no evidence here.

Resolve identity across related controls **before** proposing any component. Group by row ID within its group. Treat ungrouped parts of one phone (`phone`, `dial`) or address (street and locality components) with the same scope as a unit. If multiple sets are present, require explicit grouping or inspect the form.

- Require one corroborated record binding across a row or repeated set. Reject contradictory context bindings. If identity remains ambiguous, defer every affected lookup with `review_evidence`.
- For an ungrouped set without an explicit binding, consider the union of record IDs across all scoped components. Use the sole record if unique, as for `r-home`. A phone on record A and prefix on record B must both defer. No scoped evidence leaves the fact missing. Never choose a record by row order, permission or recency.

Visit keys in the exact order of `request.fields`. Within each scope and record, classify the operand in this order.

1. A held key blocks reuse and further questions until new evidence arrives (`candidate_undecided`).
2. Ignore `unknown` entries. No remaining match means missing. Multiple matches, a proposal, stale, ambiguous or conflicting evidence, a future `as_of` or a fact outside the current set require `review_evidence`. Never use recency or array order to settle a conflict.
3. Explicit `absent` needs a separately allowed absence response. This version has no such mapping (`unsupported_value`). Only a confirmed, current fact with applicable use permission can supply a value. Missing permission produces `permission_required`.
4. Keep the typed value, including boolean `false`. Never convert absence, refusal or an unresolved operand to a negative.

| Operation | Settled result | Otherwise |
|---|---|---|
| `direct` | The single available value | Unresolved |
| `any` over booleans | First available true suffices. False requires all false. | Unresolved |
| `all` over booleans | First available false suffices. True requires all true. | Unresolved |

Apply negative polarity once to a settled boolean aggregate, including a direct boolean. Mixed per-operand polarity is unsupported. Do not pursue irrelevant gaps after a decisive result.

If unresolved, first defer for the earliest blocking operand in field order, using its reason above. If only missing facts remain, return `skip / optional_gap` on an optional control or `ask / missing_fact` on a required one. Include only the missing keys in `fields` on `ask`, in request order. Their scope and horizons come from that control. The controller owns grouping, follow-up limits and handoff before waiting.

## Format a settled result

Use `answer / matched` with exactly one payload. Check compatibility at rule 4 **before** lookup. Only the combinations below are supported. A valid request outside this table defers as `unsupported_request`. A known value that fails a supported format defers as `unsupported_value`.

| Transform | Source and widget | Output |
|---|---|---|
| `identity` | Direct text or link on text, textarea, email, tel or URL input | Exact `value` string, including leading zeros |
| `year`, `month` | Direct date component on text or number input | `value` with four-digit year or two-digit month from a validated calendar string `YYYY`, `YYYY-MM` or `YYYY-MM-DD` containing that component |
| `boolean_choice` | Direct boolean or boolean aggregate on a single-select, radio group or single-choice combobox | Exact `option_id` after polarity |
| `choice` | Direct scalar text or link on the same single-choice widgets | Exact `option_id` with a typed mapping equal to the result |
| `artifact` | Direct managed artifact on a file input | `artifact` with selected `artifact_id` and `revision`. The controller checks file type, size and acceptance. |

Use positive polarity except on booleans. No transform composition. Extracting a month from a full date and selecting its dropdown option requires two operations and defers. Standalone checkboxes, multiselect, money, lists and native date inputs also defer in this version. Rule 2 still takes priority for personal decisions.

For a choice, apply these tests in order. Unknown coverage needs `inspect / option_unseen`. An unresolved `choices` gap on observed options, an unmapped observed option or multiple possible matches needs `inspect / option_ambiguous`. Accept a unique exact observed match even on a sampled menu. Otherwise a sampled list needs `inspect / option_unseen`, and a complete list needs `defer / no_matching_option`. Never select a nearby option. Do not flatten lists, convert compensation or generate personal text.

## Validate the result

Check the [schema](decisions.schema.json) and then the join. Require matching IDs and revisions, identical occurrence count and control IDs in exactly the same order. Every `fact_ids` list references unique profile facts, in field order then ID order by UTF-16 code unit. Cite only the decisive operand for a short-circuit result. Otherwise cite every matching non-`unknown` fact after scope and record filtering, including partial support and conflicts. For ambiguous record identity, include all scoped candidates for that key. Held keys, missing operands and decisions made before lookup contribute no IDs. Resolve evidence through the pinned facts and control. Only answers carry values, choices or files.

Before routing, check action, reason, citations, exact output and missing keys against the same context. Reject a foreign option, wrong artifact revision, changed scope, duplicate control or unsupported answer even if structurally valid. An invalid decision set cannot be partially dispatched.

**Worked check.** Join the [form](application.example.json) and [candidate](candidate.example.json) with the fixed example context. The [six results](decisions.example.json) reuse one email fact twice. The current sponsorship negative leaves only future sponsorship open. The known country needs menu inspection. Attestation stays with the applicant. Missing optional portfolio stays blank.

**Boundary tests.** With reviewed, permitted future sponsorship in the same scope, true selects `yes` and false selects `no`. A different employer leaves the original gap. Holding the future key defers. Removing email permission blocks both proposals. Adding a unique US option resolves country. An unknown file size still permits selection of a pinned résumé. These are proposed offline tests. Browser verification and delivery remain separate.
