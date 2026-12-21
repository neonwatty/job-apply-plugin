#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { executeSuites } from "../test-runner/execute.mjs";
import { resolveRevision, trackedPaths } from "../test-runner/git.mjs";
import { loadMatrix, validateMatrix } from "../test-runner/matrix.mjs";
import { requiredEnvironment } from "./required-environment.mjs";
import { buildReceipt, writeReceipt } from "../test-runner/receipt.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function requiredSuiteReceipt(suiteId, results, headSha) {
  const receipt = buildReceipt({ suiteIds: [suiteId], headSha }, results);
  if (results.length !== 1 || results[0].id !== suiteId || results[0].status !== "passed") {
    receipt.status = "failed";
  }
  return receipt;
}

export async function main(argv = process.argv.slice(2)) {
  const [suiteId, receiptPath] = argv;
  if (!suiteId || argv.length > 2) throw new Error("usage: run-suite.mjs <suite-id> [receipt-path]");
  const [matrix, tracked] = await Promise.all([loadMatrix(ROOT), trackedPaths(ROOT)]);
  const errors = validateMatrix(matrix, tracked);
  if (errors.length) throw new Error(errors.join("\n"));
  const suite = matrix.suites.find((item) => item.id === suiteId);
  if (!suite) throw new Error(`unknown suite: ${suiteId}`);
  const headSha = await resolveRevision(ROOT, "HEAD");
  const host = await requiredEnvironment();
  let results;
  try {
    results = await executeSuites(ROOT, [suite], tracked, {
      concurrency: 1, environment: host.environment, browserTimings: Boolean(receiptPath),
    });
  }
  finally { await host.cleanup(); }
  const receipt = requiredSuiteReceipt(suiteId, results, headSha);
  if (receiptPath) await writeReceipt(ROOT, receiptPath, receipt);
  if (receipt.status === "failed") {
    const observed = results.map(result => `${result.id}: ${result.status}`).join(", ");
    console.error(`Expected one passing result for ${suiteId} on ${process.platform}, got ${observed || "none"}`);
  }
  return receipt.status === "passed" ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
