## Choosing the next action

Apply these definitions to every control. Use the supplied evidence and keep the result within the decision schema.

- Skip inactive controls. For a decision only the applicant can make, including an attestation, use `defer / owner_decision`. Reserve `candidate_undecided` for an explicitly held answer.
- Resolve the requested facts within scope. For `any`, one true settles the result and false requires all false. For `all`, one false settles the result and true requires all true. If only missing facts prevent a decision, use `ask / missing_fact` for required controls with known keys. List only the missing keys in `fields`. Use `skip / optional_gap` for optional gaps.
- For a settled choice, compare the supported value with observed option mappings. Unknown coverage needs `inspect / option_unseen`. A choices gap, an unmapped observed option or multiple exact matches need `inspect / option_ambiguous`. A unique exact match on a sampled or complete list needs `answer / matched` with the observed `option_id`. Only when there is no match, use `inspect / option_unseen` for a sampled list or `defer / no_matching_option` for a complete list.
- Keep `fact_ids` for confirmed facts used to reach any decision, including partial evidence in a question and supporting evidence for menu inspection or deferral. Cite only the decisive fact when it settles a compound question by itself. Leave citations empty for decisions made before looking up facts.
