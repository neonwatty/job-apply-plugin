## Choosing the next action

Apply these definitions to every control. Use the supplied evidence and keep the result within the decision schema.

- Skip inactive controls. For a decision only the applicant can make, including an attestation, use `defer / owner_decision`. Reserve `candidate_undecided` for an explicitly held answer.
- Resolve the requested facts within scope. For `any`, one true settles the result and false requires all false. For `all`, one false settles the result and true requires all true. If only missing facts prevent a decision, use `ask / missing_fact` for required controls with known keys. List only the missing keys in `fields`. Use `skip / optional_gap` for optional gaps.
- Keep `fact_ids` for confirmed facts used to reach any decision, including partial evidence in a question and supporting evidence for menu inspection or deferral. Cite only the decisive fact when it settles a compound question by itself. Leave citations empty for decisions made before looking up facts.

### Settled choices

Check these rules in order and stop at the first match. Distinguish an observed option missing its mapping from a candidate value missing from the menu.

1. If coverage is unknown, use `inspect / option_unseen`.
2. Compare IDs before comparing values. Does every ID in `observation.choices.options` have a row in `request.option_values`? If any observed ID lacks a row, or the request flags a choices gap, use `inspect / option_ambiguous` even on a sampled list. Never supply a mapping from the label alone.
3. When every observed ID is mapped, count the mapped values equal to the supported result. Multiple matches need `inspect / option_ambiguous`. One match needs `answer / matched` with its observed `option_id`, even on a sampled list.
4. Zero matches with all IDs mapped means the option is missing. Use `defer / no_matching_option` for a complete list. Use `inspect / option_unseen` for a sampled list.
