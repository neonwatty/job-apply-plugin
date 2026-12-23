import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { passingNodeCounts, platformExclusions } from '../ci/node-evidence.mjs';

export default async function* reportCounts(events) {
  const exclusions = platformExclusions();
  const counts = { passed: 0, failed: 0, unexpectedSkips: 0, todo: 0, exclusions: [] };
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.todo !== undefined) {
      counts.todo++;
    } else if (data.skip !== undefined) {
      const file = relative(process.cwd(), data.file ?? '').split(sep).join('/');
      const entry = exclusions.find(row => row.file === file && row.name === data.name && data.nesting === 0);
      if (!entry || counts.exclusions.includes(entry.code)) counts.unexpectedSkips++;
      else counts.exclusions.push(entry.code);
    } else if (type === 'test:fail') {
      counts.failed++;
    } else if (data.details.type !== 'suite') {
      // Node can emit a passing synthetic file event when no tests were registered.
      if (data.file && data.line === 1 && data.column === 1 && resolve(data.name) === resolve(data.file)) continue;
      counts.passed++;
    }
  }
  yield JSON.stringify(counts);
}

export async function runWithNodeCounts(run, executable, args, options) {
  const directory = await mkdtemp(join(tmpdir(), 'job-apply-node-counts-'));
  try {
    const path = join(directory, 'counts.json');
    const result = await run(executable, [
      '--test-reporter=tap', '--test-reporter-destination=stdout',
      '--test-reporter=' + import.meta.url, '--test-reporter-destination=' + path, ...args,
    ], options);
    let nodeTests;
    try { nodeTests = JSON.parse(await readFile(path, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    }
    if (result.status === 'passed' && !passingNodeCounts(options.label, nodeTests)) {
      const report = options.stderr ?? process.stderr.write.bind(process.stderr);
      report('Missing passes, unexpected skips or TODOs in ' + options.label + '\n');
      return { ...result, status: 'failed', exitCode: 1, nodeTests };
    }
    return { ...result, nodeTests };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
