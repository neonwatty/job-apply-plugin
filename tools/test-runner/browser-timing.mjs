import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const suites = new Set(['node-native-browser', 'node-native-greenhouse', 'node-native-lever', 'release-package']);
const files = new Set([
  'required_companion', 'required_track_auto_companion', 'workspace_normal_handoff',
  'workspace_native_job_tracks', 'recorder_capture_browser', 'recorder_capture_safety',
  'renderer_linkedin_screening', 'workspace_greenhouse_simulator', 'workspace_lever_simulator',
]);
const failures = new Set(['timeout', 'job-tracks-state-no-response', 'assertion', 'test-error']);

function classify(error) {
  if (error?.failureType === 'testTimeoutFailure') return 'timeout';
  const cause = error?.cause;
  if (cause?.message === 'GET /api/state failed before a response'
    && typeof cause.stack === 'string' && cause.stack.includes('companion_job_tracks_browser_support.mjs')) {
    return 'job-tracks-state-no-response';
  }
  return cause?.code === 'ERR_ASSERTION' ? 'assertion' : 'test-error';
}

// The ordinary TAP reporter still owns console output. Never serialize the
// test name, exception, stack, request details or arbitrary diagnostic events.
export default async function* browserReporter(events) {
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const file = basename(data.file ?? '', '.test.mjs');
    const status = data.skip || data.todo ? 'skipped' : type === 'test:fail' ? 'failed' : 'passed';
    const row = {
      file: files.has(file) ? file : 'other',
      line: data.line ?? 0,
      durationMs: Math.round(data.details.duration_ms),
      status,
    };
    if (status === 'failed') row.failure = classify(data.details.error);
    yield JSON.stringify(row) + '\n';
  }
}

export function browserReporterArgs(directory, name) {
  if (!directory) return [];
  return [
    '--test-reporter=tap', '--test-reporter-destination=stdout',
    '--test-reporter=' + import.meta.url, '--test-reporter-destination=' + join(directory, basename(name) + '.jsonl'),
  ];
}

function safeRow(row) {
  if (!row || !(files.has(row.file) || row.file === 'other')
    || !Number.isSafeInteger(row.line) || row.line < 0
    || !Number.isSafeInteger(row.durationMs) || row.durationMs < 0
    || !['passed', 'failed', 'skipped'].includes(row.status)) return null;
  const { file, line, durationMs, status } = row;
  const result = { file, line, durationMs, status };
  if (status === 'failed') result.failure = failures.has(row.failure) ? row.failure : 'test-error';
  return result;
}

export async function runWithBrowserTimings(run, executable, args, options) {
  if (!suites.has(options.label)) return run(executable, args, options);
  const directory = await mkdtemp(join(tmpdir(), 'job-apply-timings-'));
  try {
    const packaged = options.label === 'release-package';
    const result = packaged
      ? await run(executable, args, { ...options, env: { ...options.env, JOB_BROWSER_TIMING_DIR: directory } })
      : await run(executable, [...browserReporterArgs(directory, 'native'), ...args], options);
    const tests = [];
    let incomplete = false;
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
      const lines = await readFile(join(directory, entry.name), 'utf8');
      for (const line of lines.split('\n')) {
        if (!line) continue;
        // A killed runner can leave an incomplete last line.
        let row;
        try { row = safeRow(JSON.parse(line)); } catch { row = null; }
        if (row) tests.push(row);
        else incomplete = true;
      }
    }
    if (result.status === 'passed' && (!tests.length || incomplete)) {
      console.error('Missing or invalid browser timings for ' + options.label);
      return { ...result, status: 'failed', exitCode: 1, timingError: true, browserTests: tests };
    }
    return { ...result, browserTests: tests };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function suiteTiming({ id, durationMs, status, signal, browserTests, setupFailed, timingError }) {
  const timing = { id, durationMs, status };
  if (status === 'failed' && suites.has(id)) {
    if (setupFailed) timing.failure = 'browser-setup';
    else if (timingError) timing.failure = 'incomplete-timings';
    else timing.failure = ['timeout', 'output-limit'].includes(signal) ? signal : 'process';
  }
  if (suites.has(id) && Array.isArray(browserTests)) {
    timing.browserTests = browserTests.map(safeRow).filter(Boolean);
  }
  return timing;
}
