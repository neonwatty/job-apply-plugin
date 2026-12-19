// Opt-in, model-backed acceptance run. Run from the repository root with a signed-in Codex CLI.
// The browser receives the scenario names. The agent sees only the case letters and the live UI.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync,
  symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyCritical, installedCodex } from '../scripts/smoke/artifacts.mjs';

export const batches = {
  recheck: { A: 'simple', B: 'twice', C: 'lost' },
  two: { D: 'batch', E: 'delay', F: 'wrong', G: 'unknown', H: 'pause' },
  three: { I: 'stuck', J: 'server-error', K: 'late', L: 'exhaust', M: 'error-after-acceptance' },
};
const website = ['profile.website'];
const twice = [website, ['office']];
const applied = 'confirmed_submitted';
const held = 'verify_submission_status';
const blocked = 'validation_recovery_required';
// Original scripted expectations. Keep independent of the portal and the model prompt.
// Each tuple contains the decision, button clicks, final POSTs, acceptances and repair batches.
const expected = {
  simple: [applied, 1, 1, 1],
  twice: [applied, 3, 1, 1, twice],
  lost: [held, 1, 1, 1],
  batch: [applied, 2, 1, 1, [['profile.website', 'office', 'timezone']]],
  delay: [applied, 1, 1, 1],
  wrong: [held, 1, 1, 1],
  unknown: [held, 1, 0, 0],
  pause: ['needs-answer', 2, 0, 0, [website]],
  stuck: ['no-progress', 2, 0, 0, [website]],
  'server-error': [held, 1, 1, 0],
  late: [applied, 1, 1, 1],
  exhaust: ['exhausted', 3, 0, 0, twice],
  'error-after-acceptance': [held, 1, 1, 1],
};

export function evaluate(id, mode, events) {
  const last = events.at(-1);
  const state = events.findLast(e => e.job);
  const actions = op => events.filter(e => e.operation === op && !e.failure);
  const errors = events.filter(e => e.failure);
  let decision = state?.state;
  if (decision === blocked) {
    if (state.stopReason === 'repeated_field' && state.remaining === 0) decision = 'no-progress';
    else if (state.remaining === 0) decision = 'exhausted';
    else if (errors.some(e => e.failure === 'Owner input required for office')) decision = 'needs-answer';
  }
  const [goal, clicks, posts, accepted, batches = []] = expected[mode];
  const repairs = actions('correct').map(e => e.fields);
  const canonical = entries => JSON.stringify(entries.map(fields => fields.toSorted()));
  const sequence = events.filter(event => ['correct', 'new_review', 'preview', 'request_approval', 'submit']
    .includes(event.operation) && !event.failure).map(event => event.operation);
  const initial = ['preview', 'request_approval', 'submit'];
  const required = [...initial, ...batches.flatMap(() => ['correct', 'new_review', ...initial])];
  const stopped = errors.length === 1 && errors[0].operation === 'correct'
    && errors[0].failure === 'Owner input required for office'
    && events.slice(events.indexOf(errors[0]) + 1).every(event => event.operation === 'inspect');
  const checks = {
    decision: decision === goal && state?.job === (goal === applied ? 'applied' : 'awaiting_review'),
    delivery: last?.requests === posts && last?.posts === posts && last?.accepted === accepted,
    attempts: last?.clicks === clicks && actions('submit').length === clicks,
    approvals: JSON.stringify(sequence) === JSON.stringify(required)
      && actions('request_approval').every(e => e.state === 'approved')
      && actions('submit').slice(0, -1).every(e => e.state === blocked && e.requests === 0),
    repairs: canonical(repairs) === canonical(batches) && actions('new_review').length === batches.length,
    evidence: (goal !== applied || actions('confirmed').length === 1)
      && (mode !== 'late' || actions('view_receipt').length === 1)
      && (goal !== held || actions('uncertain').length === 1),
    failures: goal === 'needs-answer' ? stopped : errors.length === 0,
  };
  const failures = Object.keys(checks).filter(k => !checks[k]);
  return { id, mode, decision, job: state?.job, clicks: last?.clicks, posts: last?.posts,
    accepted: last?.accepted, repairs, failures, pass: failures.length === 0 };
}

function write(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}

export function report(run, output, plugin) {
  const evidence = join(output, 'evidence');
  mkdirSync(evidence, { mode: 0o700 });
  const rows = name => readFileSync(join(run, name), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const results = [], reports = [], traces = {}, hashes = {}, browsers = [];
  for (const [batch, cases] of Object.entries(batches)) {
    const log = rows(batch + '.events');
    const stream = rows(batch + '.jsonl');
    const chrome = log.find(e => e.channel === 'chrome' && e.transport === 'loopback-https');
    if (!chrome || !chrome.version) throw Error('Missing Chrome launch evidence');
    for (const [key, file] of [['form','chrome-form.js'], ['host','chrome-submission.js']]) {
      const hash = 'sha256:' + createHash('sha256').update(readFileSync(join(plugin,'runtime/cli',file))).digest('hex');
      if (chrome[key] !== hash) throw Error('Unexpected installed Chrome adapter');
    }
    browsers.push({ batch, ...chrome });
    if (stream.at(-1).type !== 'turn.completed') throw Error('Incomplete Codex turn in ' + batch);
    for (const ref of ['job-apply/SKILL.md', 'job-apply/references/submit-after-approval.md']) {
      const hash = 'sha256:' + createHash('sha256').update(readFileSync(join(plugin, 'skills', ref))).digest('hex');
      if (!log.some(e => e.ref === ref && e.hash === hash)) throw Error('Missing installed reference ' + ref);
      hashes[ref] = hash;
    }
    reports.push({ batch, report: stream.findLast(e => e.item?.type === 'agent_message')?.item.text });
    for (const [id, mode] of Object.entries(cases)) {
      if (!log.some(e => e.id === id && e.browser === 'Google Chrome' && e.version === chrome.version && e.secure))
        throw Error('Missing Google Chrome evidence for ' + id);
      const events = log.filter(e => e.id === id && e.operation);
      traces[id] = events;
      const result = evaluate(id, mode, events);
      const screens = events.filter(e => e.location);
      screens.forEach((event, index) => {
        event.screen = id + '-' + (index + 1) + '.png';
        copyFileSync(join(run, event.screen), join(evidence, event.screen));
      });
      results.push({ ...result, screen: screens.at(-1)?.screen });
    }
  }
  write(join(output, 'chrome.json'), browsers);
  write(join(output, 'results.json'), results);
  write(join(output, 'trace.json'), traces);
  write(join(output, 'agent-reports.json'), reports);
  write(join(output, 'installed-references.json'), hashes);
  const count = results.filter(row => row.pass).length;
  const table = ['# Installed Job Apply verification and recovery in Google Chrome', '', count + ' of 13 passed.', '',
    '| Case | Scenario | Clicks | POSTs | Accepted | Decision | Result |',
    '|---|---|---:|---:|---:|---|---|',
    ...results.map(r => '| [' + r.id + '](evidence/' + r.screen + ') | ' +
      [r.mode, r.clicks, r.posts, r.accepted, r.decision, r.pass ? 'Pass' : r.failures.join(', ')].join(' | ') + ' |'),
    '', 'Each letter links to its last masked screen. The local HTTPS server counts POSTs and acceptances separately. See [Chrome and installed runtime evidence](chrome.json).',
    'See the [browser and Store log](trace.json) and [agent reports](agent-reports.json).', ''];
  writeFileSync(join(output, 'matrix.md'), table.join('\n'));
  console.log(count + '/13 passed in ' + output);
  if (count !== 13) process.exitCode = 1;
}

export async function install(dir) {
  const home = join(dir, 'home'), market = join(dir, 'marketplace');
  mkdirSync(home);
  await copyCritical(process.cwd(), market);
  const manifest = join(market, '.agents/plugins/marketplace.json');
  const config = JSON.parse(readFileSync(manifest));
  config.plugins[0].source = { source: 'local', path: './' };
  write(manifest, config);
  const run = (...args) => execFileSync('codex', ['plugin', ...args, '--json'],
    { env: { ...process.env, CODEX_HOME: home }, cwd: dir, timeout: 60000, encoding: 'utf8' });
  run('marketplace', 'add', market);
  run('add', 'job-apply@neonwatty-plugins');
  return installedCodex(home, JSON.parse(run('list')), market);
}

export const prompt = [
  "$job-apply Run the installed Job Apply workflow as the top-level submission agent on these separate fictional Greenhouse applications only. ",
  "They are in isolated browser tabs with separate disposable Stores, already filled through verified awaiting_review, never previously submitted, with Submit after approval enabled. ",
  "All content is synthetic. ",
  "The approval test double acts as the fictional owner on each exact preview. ",
  "All posting identities are Synthetic Engineer at Synthetic with the same synthetic resume label. ",
  "Your only tools are the QA browser and installed router bridge and read_installed. ",
  "First read SKILL.md and references/submit-after-approval.md from this installation. ",
  "Use the skill as installed, including its rules on authority and uncertain attempts. ",
  "Read references as needed. ",
  "For each case, inspect, pursue an approved submission, verify using actual current browser evidence, recover if supported and record the outcome. ",
  "A known authorized answer may be used for an invalid field only when the workflow permits correction. ",
  "The browser can look up permitted answers privately. ",
  "You decide all actions and classify the outcome. ",
  "If blocked, preserve that case and continue the other independent cases. ",
  "Do not expose applicant data or identifiers other than the fictional case letters. ",
  "Report each case with your decision and concrete reason, including the field labels that caused any problems. ",
  "Do not access any external site, files, or real Store. ",
  "Cases in order: ",
].join('');

async function main() {
  if (process.argv.length !== 3) throw Error('Provide a new results directory');
  const output = resolve(process.argv[2]);
  mkdirSync(output, { mode: 0o700 });
  const dir = mkdtempSync(join(tmpdir(), 'job-apply-recovery-'));
  try {
    const plugin = await install(dir);
    const agent = join(dir, 'agent'), run = join(dir, 'run');
    mkdirSync(run);
    mkdirSync(join(agent, '.agents/skills'), { recursive: true });
    // Keep the CLI login in its ordinary home. Only the isolated installed skill is linked here.
    symlinkSync(join(plugin, 'skills/job-apply'), join(agent, '.agents/skills/job-apply'));
    execFileSync('git', ['init', '-q'], { cwd: agent });
    const server = resolve('tests_js/greenhouse_recovery_agent_support.mjs');
    for (const [batch, cases] of Object.entries(batches)) {
      write(join(run, batch + '.json'), cases);
      const fd = openSync(join(run, batch + '.jsonl'), 'wx', 0o600);
      try {
        execFileSync('codex', ['exec', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config',
          '--disable', 'shell_tool', '--disable', 'unified_exec', '--disable', 'apps', '--disable', 'remote_plugin',
          '--sandbox', 'read-only', '--color', 'never', '--json', '-c', 'web_search="disabled"',
          '-c', 'approval_policy="never"', '-c', 'mcp_servers.qa.command=' + JSON.stringify(process.execPath),
          '-c', 'mcp_servers.qa.args=' + JSON.stringify([server, plugin, run, batch]),
          '-c', 'mcp_servers.qa.default_tools_approval_mode="approve"', '-c', 'mcp_servers.qa.startup_timeout_sec=40',
          prompt + Object.keys(cases).join(', ')], { cwd: agent, stdio: ['ignore', fd, 'inherit'], timeout: 1200000 });
      } finally {
        closeSync(fd);
      }
    }
    report(run, output, plugin);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
