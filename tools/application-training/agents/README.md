# Choosing a model for the public evaluation

[Experiment 06 checklist](../../../docs/goal-contracts/application-training/implementation-contracts/pilot-06-plan.md) · [Matcher instructions](../skills/agent-matcher/SKILL.md)

Start from the repository root with dependencies installed. Previewing the settings makes no model calls. The last command sends three fixed fictional examples to OpenAI using the signed-in Codex CLI.

```sh
out=.qa-private/public-model-check
node_modules/.bin/tsc -p tools/application-training/tsconfig.json --noEmit false --outDir "$out"
runner="$out/tools/application-training/agents/runner.js"
node "$runner"
node "$runner" --model gpt-6-luna --effort medium
node "$runner" --check-public
```

The default is `gpt-6-luna` with medium reasoning. Add `--model MODEL_ID` to set all three roles. A role override takes precedence in either order. The shared `--effort` accepts `low`, `medium`, `high` or `xhigh` if the selected models support it. Pass all desired settings on the same invocation. No global settings change.

| Role override | Public exercise | Pass condition |
|---|---|---|
| `--matcher-model` | One form and a reviewed profile | Valid JSON matching all six reference decisions, including citations |
| `--clarifier-model` | One unresolved control and its relevant confirmed fact | Exact IDs and revisions, one line of text within the length limit |
| `--selector-model` | One question and two fictional statements | Exact selection of the relevant statement |

The clarifier requires a string of at most 240 UTF-16 code units with at least one letter or number. It still requests exactly one final ASCII `?`. A missing, repeated or misplaced mark produces a `warning` at `/question` and leaves both `structure_passed` and the original wording intact. With or without a warning, this result only confirms the structure. It never establishes that the question is appropriate or grants permission to act. Review its meaning separately.

Each role gets a fresh ephemeral Codex process in a temporary directory. The runner checks the CLI's reported model, effort, provider, sandbox and approval mode before scoring. A CLI failure, unrecognized header or failed example returns a nonzero exit. There is no fallback model, automatic retry or local inference server. The matcher receives the existing skill and the [decision guide](decision-guide.md). The answer key stays in the checker.

This checks wiring and public examples. It accepts no external packets. The frozen candidate uses scoped lookup, and the archived Phase 3 study retains its original Apple comparison for reproducibility. Keep private records, replies and holdouts out of this runner. Hosted use with protected inputs would require separate isolation evidence.

## Repeating the menu check

Use `node "$runner" --check-menus` for four independent calls with the matcher model. Repeat six times to reproduce the [menu comparison](../../../docs/goal-contracts/application-training/implementation-contracts/pilot-06-plan.md#menu-contrasts). Every run reports all cases even if an earlier case fails. Count failures without retrying. Preview and unit tests make no hosted calls.

| Case | Evidence in the public example | Expected country decision |
|---|---|---|
| sampled | Only Canada observed in a partial menu | Inspect for unseen options |
| complete | Only Canada offered in a complete menu | Defer because the choice is unavailable |
| visible | Both options observed and mapped in a partial menu | Select the observed US option |
| unmapped | Both options observed, US mapping absent | Inspect the ambiguous mapping |

The country fact must be cited in all four cases. The checker compares every decision to the reviewed reference, including the five unchanged controls. `differences` lists the names of differing properties and the validated action and reason. `invalid_output` records the failing rule and location where available. The runner never echoes the proposed answer values.

### Historical prompts

The [trial log](../../../docs/goal-contracts/application-training/implementation-contracts/pilot-06-menus.csv) uses the same skill, decision schema and fictional packet for each version of a given menu. The runner inserts the guide between the skill and the schema. To reproduce an earlier condition, use a disposable checkout of the current runner and change only `tools/application-training/agents/decision-guide.md` there.

- `baseline` used the two menu sentences in `agents/demo.ts` at `5c9d1d08`. The original sampled menu ran first, followed by the other two contrasts. The separate missing-mapping case was added later.
- `guide` used the file at `ac124ec7`. The three menu cases ran together, then the separate missing-mapping case.
- `ordered` uses the current guide and checks option IDs before mapped values. All four cases run together. Each call starts a fresh session.

Each `disagreements` entry records control ID, actual action, actual reason and changed property names, separated by slashes. A vertical bar separates controls. An exact pass includes citations and every required property. A correct action can still have a wrong reason. Counts reflect repeated decisions, including both email occurrences.
