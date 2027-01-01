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
| `--clarifier-model` | One unresolved control and its relevant confirmed fact | Exact revisions, one short question. Review its meaning separately |
| `--selector-model` | One question and two fictional statements | Exact selection of the relevant statement |

Each role gets a fresh ephemeral Codex process in a temporary directory. The runner checks the CLI's reported model, effort, provider, sandbox and approval mode before scoring. A CLI failure, unrecognized header or failed example returns a nonzero exit. There is no fallback model, automatic retry or local inference server. The matcher receives the existing skill and the [decision guide](decision-guide.md). The answer key stays in the checker.

This checks wiring and public examples. It accepts no external packets. The frozen candidate uses scoped lookup, and the archived Phase 3 study retains its original Apple comparison for reproducibility. Keep private records, replies and holdouts out of this runner. Hosted use with protected inputs would require separate isolation evidence.

## Repeating the menu check

Use `node "$runner" --check-menus` instead of `--check-public` for four independent calls with the matcher model. Repeat six times to reproduce the [menu comparison](../../../docs/goal-contracts/application-training/implementation-contracts/pilot-06-plan.md#menu-contrasts). Every run reports all cases even if an earlier case fails. Count failures without retrying. No test runs automatically on preview or as part of the unit tests.

| Case | Evidence in the public example | Expected country decision |
|---|---|---|
| sampled | Only Canada observed in a partial menu | Inspect for unseen options |
| complete | Only Canada offered in a complete menu | Defer because the choice is unavailable |
| visible | Both options observed and mapped in a partial menu | Select the observed US option |
| unmapped | Both options observed, US mapping absent | Inspect the ambiguous mapping |

The country fact must be cited in all four cases. The checker compares every decision to the reviewed reference, including the five unchanged controls. `differences` lists the names of differing properties and the validated action and reason. `invalid_output` records the failing rule and location where available. The runner never echoes the proposed answer values.
