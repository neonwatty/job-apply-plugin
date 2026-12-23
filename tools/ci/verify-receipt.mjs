// Runs even if npm ci failed. Keep this verifier independent of installed packages.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { browserFiles, browserSuites, completeBrowserEvidence } from './browser-evidence.mjs';
import { cleanNodeCounts, passingNodeCounts } from './node-evidence.mjs';

const [file, suite] = process.argv.slice(2);
if (!['fast', 'native', 'selection', 'full', 'release'].includes(file)) throw Error('Unknown receipt');
const source = join('ci-receipts', file + '.json');
const headSha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim();
const { EXPECTED_SHA, CHECK_OUTCOME, RUNNER_TEMP } = process.env;
const historical = file === 'release' && process.env.HISTORICAL_CHECKOUT === 'true';
const directory = join(RUNNER_TEMP, 'verified-receipts');

function save(receipt) {
  mkdirSync(directory, { recursive: true });
  const destination = join(directory, file + '.json');
  const temporary = destination + '.' + process.pid;
  writeFileSync(temporary, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(temporary, destination);
}

function requireValid(condition) {
  if (!condition) throw Error('Invalid receipt');
}

function expectedSuites() {
  const { suites } = JSON.parse(readFileSync('config/test-matrix.json', 'utf8'));
  const rows = ['fast', 'release'].includes(suite)
    ? suites.filter(row => row.tiers.includes(suite))
    : suites.filter(row => row.id === suite);
  requireValid(rows.length && rows.every(row => !row.platforms || row.platforms.includes(process.platform)));
  return rows;
}

async function selection(receipt) {
  // Only the full-history classification checkout has these Git and matrix helpers.
  const { collectChanges, parseNameStatus, resolveRevision } = await import('../test-runner/git.mjs');
  const { selectAffected } = await import('../test-runner/matrix.mjs');
  const { baseSha, selectedSuites, status } = receipt;
  requireValid(status === 'shadow-selection' && isDeepStrictEqual(receipt.timings, []));
  const root = process.cwd();
  const base = process.env.BASE_REF && await resolveRevision(root, process.env.BASE_REF);
  requireValid(baseSha === (await collectChanges(root, base || null)).baseSha);
  const diff = execFileSync('git', ['diff', '--name-status', '-z', baseSha, headSha], { encoding: 'utf8' });
  const changedPaths = [...new Set(parseNameStatus(diff))].sort();
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const matrix = JSON.parse(readFileSync('config/test-matrix.json', 'utf8'));
  const { suiteIds, fallbackReason } = selectAffected(matrix, tracked, changedPaths);
  requireValid(isDeepStrictEqual(changedPaths, receipt.changedPaths) && receipt.fallbackReason === fallbackReason);
  requireValid(suiteIds.length && isDeepStrictEqual(suiteIds, selectedSuites));
  return { schemaVersion: 1, headSha, baseSha, changedPaths, selectedSuites, fallbackReason, timings: [], status };
}

function checkedTiming(row, failures) {
  const { durationMs, status, failure } = row;
  requireValid(Number.isSafeInteger(durationMs) && durationMs >= 0);
  const clean = { durationMs, status };
  if (failure !== undefined) {
    requireValid(status === 'failed' && failures.includes(failure));
    clean.failure = failure;
  }
  return clean;
}

function browserTiming(row) {
  const { file, line, status } = row;
  requireValid(browserFiles.has(file) || file === 'other');
  requireValid(Number.isSafeInteger(line) && line >= 0);
  requireValid(['passed', 'failed', 'skipped'].includes(status));
  const reasons = ['timeout', 'job-tracks-state-no-response', 'assertion', 'test-error'];
  return { file, line, ...checkedTiming(row, reasons) };
}

function verifiedTests(receipt) {
  const rows = expectedSuites();
  const ids = rows.map(row => row.id);
  const { status } = receipt;
  requireValid(isDeepStrictEqual(receipt.selectedSuites, ids));
  requireValid(Array.isArray(receipt.timings) && receipt.timings.length === ids.length);
  // Explicit release candidates can predate browser timing collection.
  const beforeTimings = historical && !existsSync('tools/test-runner/browser-timing.mjs')
    && !existsSync('tools/ci/browser-evidence.mjs');
  const timings = receipt.timings.map((row, i) => {
    const id = ids[i];
    requireValid(row.id === id && ['passed', 'failed'].includes(row.status));
    const reasons = ['browser-setup', 'incomplete-timings', 'timeout', 'output-limit', 'process'];
    const clean = { id, ...checkedTiming(row, reasons) };
    if (rows[i].kind === 'node-test' && !browserSuites.has(id)) {
      if (row.nodeTests !== undefined) {
        clean.nodeTests = cleanNodeCounts(id, row.nodeTests);
        requireValid(clean.nodeTests);
      }
      if (row.status === 'passed') requireValid(passingNodeCounts(id, clean.nodeTests));
    }
    if (row.browserTests !== undefined) {
      requireValid(browserSuites.has(id) && Array.isArray(row.browserTests));
      clean.browserTests = row.browserTests.map(browserTiming);
    }
    if (row.status === 'passed' && !(beforeTimings && clean.browserTests === undefined)) {
      requireValid(completeBrowserEvidence(id, clean.browserTests));
    }
    return clean;
  });
  requireValid(status === (timings.some(row => row.status === 'failed') ? 'failed' : 'passed'));
  const clean = { schemaVersion: 1, headSha, selectedSuites: ids, timings, status };
  if (receipt.baseSha !== undefined) clean.baseSha = null;
  if (receipt.changedPaths !== undefined) clean.changedPaths = [];
  if (receipt.fallbackReason !== undefined) clean.fallbackReason = null;
  return clean;
}

async function inspect() {
  if (headSha !== EXPECTED_SHA?.toLowerCase()) return 'checkout-mismatch';
  if (!existsSync(source)) {
    if (!CHECK_OUTCOME || CHECK_OUTCOME === 'skipped') return 'setup-incomplete';
    return CHECK_OUTCOME === 'success' ? 'missing-receipt' : 'execution-incomplete';
  }
  const receipt = JSON.parse(readFileSync(source, 'utf8'));
  // A selected historical release may predate SHA-aware tier receipts.
  if (historical && !existsSync('tools/ci/verify-receipt.mjs') && receipt.headSha === null) receipt.headSha = headSha;
  if (receipt.headSha !== headSha) return 'receipt-sha-mismatch';
  const failed = CHECK_OUTCOME === 'failure' && receipt.status === 'failed';
  if (!failed && CHECK_OUTCOME !== 'success') return 'check-incomplete';
  requireValid(receipt.schemaVersion === 1);
  const clean = file === 'selection' ? await selection(receipt) : verifiedTests(receipt);
  requireValid(failed === (clean.status === 'failed'));
  if (!failed && file === 'fast') {
    const log = join(RUNNER_TEMP, 'migration-inventory.log');
    if (!existsSync(log) || !statSync(log).size) return 'missing-migration-log';
  }
  save(clean);
  if (failed) {
    process.exitCode = 1;
    console.error('Retained failed receipt for ' + headSha);
  } else console.log('Verified ' + file + ' receipt for ' + headSha);
}

let failure;
try {
  failure = await inspect();
} catch {
  failure = 'invalid-receipt';
}
if (failure) {
  // Keep the failure record value-free even for a truncated or malformed file.
  save({ schemaVersion: 1, headSha, selectedSuites: [], timings: [], status: 'failed', failure });
  console.error('CI receipt failed for ' + headSha + ' (' + failure + ')');
  process.exitCode = 1;
}
