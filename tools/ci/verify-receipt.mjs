// Runs even if npm ci failed. Keep this verifier independent of installed packages.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { completeBrowserEvidence } from './browser-evidence.mjs';
import { isDeepStrictEqual } from 'node:util';

const [file, suite] = process.argv.slice(2);
if (!['fast', 'native', 'selection', 'full', 'release'].includes(file)) throw Error('Unknown receipt');
const destination = join('ci-receipts', file + '.json');
const headSha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim();
const { EXPECTED_SHA, CHECK_OUTCOME, RUNNER_TEMP } = process.env;

function save(receipt) {
  mkdirSync('ci-receipts', { recursive: true });
  const temporary = destination + '.' + process.pid;
  writeFileSync(temporary, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(temporary, destination);
}

function expectedSuites() {
  const { suites } = JSON.parse(readFileSync('config/test-matrix.json', 'utf8'));
  const rows = ['fast', 'release'].includes(suite)
    ? suites.filter(row => row.tiers.includes(suite))
    : suites.filter(row => row.id === suite);
  if (!rows.length || rows.some(row => row.platforms && !row.platforms.includes(process.platform))) {
    throw Error('Invalid suite assignment');
  }
  return rows.map(row => row.id);
}

function validate(receipt) {
  if (receipt.schemaVersion !== 1 || receipt.headSha !== headSha) return false;
  if (file === 'selection') {
    return receipt.status === 'shadow-selection' && Array.isArray(receipt.selectedSuites)
      && receipt.selectedSuites.length > 0 && isDeepStrictEqual(receipt.timings, []);
  }
  const ids = expectedSuites();
  // Explicit release candidates can predate browser timing collection.
  const beforeTimings = file === 'release' && process.env.HISTORICAL_CHECKOUT === 'true'
    && !existsSync('tools/test-runner/browser-timing.mjs') && !existsSync('tools/ci/browser-evidence.mjs');
  return isDeepStrictEqual(receipt.selectedSuites, ids)
    && Array.isArray(receipt.timings) && receipt.timings.length === ids.length
    && receipt.timings.every((row, i) => row.id === ids[i] && row.status === 'passed'
      && Number.isFinite(row.durationMs) && row.durationMs >= 0
      && (beforeTimings || completeBrowserEvidence(row.id, row.browserTests)))
    && receipt.status === 'passed';
}

function inspect() {
  if (headSha !== EXPECTED_SHA?.toLowerCase()) return 'checkout-mismatch';
  if (!existsSync(destination)) {
    if (!CHECK_OUTCOME || CHECK_OUTCOME === 'skipped') return 'setup-incomplete';
    return CHECK_OUTCOME === 'success' ? 'missing-receipt' : 'execution-incomplete';
  }
  const receipt = JSON.parse(readFileSync(destination, 'utf8'));
  // A selected historical release may predate SHA-aware tier receipts.
  const legacy = file === 'release' && process.env.HISTORICAL_CHECKOUT === 'true'
    && !existsSync('tools/ci/verify-receipt.mjs') && receipt.headSha === null;
  if (legacy) receipt.headSha = headSha;
  if (receipt.headSha !== headSha) return 'receipt-sha-mismatch';
  if (receipt.status === 'failed' && CHECK_OUTCOME === 'failure') {
    if (legacy) save(receipt);
    // Keep the runner's suite and browser timings when the test itself failed.
    process.exitCode = 1;
    console.error('Retained failed receipt for ' + headSha);
    return;
  }
  if (CHECK_OUTCOME !== 'success') return 'check-incomplete';
  if (!validate(receipt)) return 'invalid-receipt';
  if (file === 'fast') {
    const log = join(RUNNER_TEMP, 'migration-inventory.log');
    if (!existsSync(log) || !statSync(log).size) return 'missing-migration-log';
  }
  if (legacy) save(receipt);
  console.log('Verified ' + file + ' receipt for ' + headSha);
}

let failure;
try {
  failure = inspect();
} catch {
  failure = 'invalid-receipt';
}
if (failure) {
  // Keep the failure record value-free even for a truncated or malformed file.
  save({ schemaVersion: 1, headSha, selectedSuites: [], timings: [], status: 'failed', failure });
  console.error('CI receipt failed for ' + headSha + ' (' + failure + ')');
  process.exitCode = 1;
}
