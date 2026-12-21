import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const codex = '0.160.0';
const claude = '2.1.220';

export function installValidationClis(run = execFileSync) {
  run('npm', ['install', '--global', `@openai/codex@${codex}`, `@anthropic-ai/claude-code@${claude}`],
    { stdio: 'inherit' });
  for (const [command, expected] of [['codex', `codex-cli ${codex}`], ['claude', `${claude} (Claude Code)`]]) {
    const actual = run(command, ['--version'], { encoding: 'utf8' }).trim();
    if (actual !== expected) throw new Error(`Expected ${expected} on PATH, found ${actual}`);
    console.log(actual);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  installValidationClis();
}
