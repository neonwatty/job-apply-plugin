# Choosing a model for the public evaluation

[Experiment 06 checklist](../../../docs/goal-contracts/application-training/implementation-contracts/pilot-06-plan.md) · [Matcher instructions](../skills/agent-matcher/SKILL.md)

Start from the repository root with dependencies installed. Previewing the settings makes no model calls. Only the last command sends the three fixed fictional examples to OpenAI using the signed-in Codex CLI.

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

Each role gets a fresh ephemeral Codex process in a temporary directory. The runner checks the CLI's reported model, effort, provider, sandbox and approval mode before scoring. A CLI failure, unrecognized header or failed example returns a nonzero exit. There is no fallback model, automatic retry or local inference server. The matcher receives the existing skill plus an explicit distinction between partial and complete menus. The answer key stays in the checker.

This checks wiring and public examples. It accepts no external packets. The frozen candidate uses scoped lookup, and the archived Phase 3 study retains its original Apple comparison for reproducibility. Keep private records, replies and holdouts out of this runner. Hosted use with protected inputs would require separate isolation evidence.
