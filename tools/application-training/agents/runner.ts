import childProcess from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Menu } from './demo.js';
import { roles, settings, type Role, type Setting } from './models.js';

export const disabled = [
  'apps', 'plugins', 'hooks', 'multi_agent', 'shell_tool', 'unified_exec',
  'browser_use', 'computer_use', 'image_generation', 'memories',
];

export function matchesConfig(stderr: string, { model, effort }: Setting) {
  // Only trust the CLI header, never the echoed prompt or reply.
  const [, header, body] = stderr.split(/^--------\r?$/m);
  if (!header || body === undefined) return false;
  const lines = header.split(/\r?\n/);
  return ['model: ' + model, 'reasoning effort: ' + effort,
    'provider: openai', 'sandbox: read-only', 'approval: never'].every(expected => {
    const prefix = expected.slice(0, expected.indexOf(':') + 1);
    const values = lines.filter(line => line.startsWith(prefix));
    return values.length === 1 && values[0] === expected;
  });
}

export async function checkPublic(role: Role, setting: Setting, menu?: Menu) {
  const { demo } = await import('./demo.js');
  const example = demo(role, menu);
  const cwd = mkdtempSync(join(tmpdir(), 'job-apply-public-'));
  try {
    const result = childProcess.spawnSync('codex', [
      'exec', '--model', setting.model, '--ephemeral', '--skip-git-repo-check',
      '--ignore-user-config', '--sandbox', 'read-only', '--color', 'never',
      '-c', 'model_provider="openai"', '-c', 'model_reasoning_effort="' + setting.effort + '"',
      '-c', 'web_search="disabled"', '-c', 'approval_policy="never"', '-c', 'history.persistence="none"',
      ...disabled.flatMap(flag => ['--disable', flag]), '-',
    ], {
      cwd, input: example.prompt, encoding: 'utf8', timeout: 120_000, maxBuffer: 2 * 1024 * 1024,
      env: { HOME: process.env.HOME, PATH: process.env.PATH, CODEX_HOME: process.env.CODEX_HOME },
    });
    if (result.error || result.status !== 0) return { status: 'execution_failed' };
    if (!matchesConfig(result.stderr, setting)) return { status: 'configuration_unverified' };
    return example.check(result.stdout);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

export async function run(args: string[]) {
  const { run: execute, menus, agents } = settings(args);
  if (!execute) return { mode: 'preview', agents };
  const checks = [];
  const variants: Menu[] = ['sampled', 'complete', 'visible', 'unmapped'];
  const trials: { role: Role; menu?: Menu }[] = menus
    ? variants.map(menu => ({ role: 'matcher', menu }))
    : roles.map(role => ({ role }));
  for (const trial of trials) {
    const setting = agents[trial.role];
    checks.push({ ...trial, ...setting, ...await checkPublic(trial.role, setting, trial.menu) });
  }
  const passed = checks.every(check => check.status === 'passed' || check.status === 'structure_passed');
  return { mode: menus ? 'public_menus' : 'public_examples', checks, passed };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const report = await run(process.argv.slice(2));
    console.log(JSON.stringify(report, null, 2));
    if (report.passed === false) process.exitCode = 1;
  } catch {
    console.error('Could not run the public examples. Check arguments, fixtures and Codex installation.');
    process.exitCode = 1;
  }
}
