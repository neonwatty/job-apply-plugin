import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { suiteTiming } from "./browser-timing.mjs";

export function buildReceipt(selection, results) {
  return {
    schemaVersion: 1,
    baseSha: selection.baseSha ?? null,
    headSha: selection.headSha ?? null,
    changedPaths: selection.changedPaths ?? [],
    selectedSuites: selection.suiteIds,
    fallbackReason: selection.fallbackReason ?? null,
    timings: results.map(suiteTiming),
    status: results.some((result) => result.status === "failed") ? "failed" : "passed",
  };
}

export function timingSummary(receipt) {
  if (!receipt.timings?.length) return "";
  const lines = ["### Test timings", "", "| Suite or browser test | Result | ms |",
    "| --- | --- | ---: |"];
  const result = row => row.failure ? `${row.status} (${row.failure})` : row.status;
  for (const suite of receipt.timings) {
    lines.push(`| ${suite.id} | ${result(suite)} | ${suite.durationMs} |`);
    for (const test of suite.browserTests ?? []) {
      lines.push(`| ${test.file}:${test.line} | ${result(test)} | ${test.durationMs} |`);
    }
  }
  return lines.join("\n") + "\n";
}

export async function writeReceipt(root, destination, receipt) {
  const absolute = path.resolve(root, destination);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp-${process.pid}-${randomUUID()}`;
  let handle;
  try {
    handle = await fs.open(temporary, "wx", 0o600);
    await handle.writeFile(`${JSON.stringify(receipt, null, 2)}\n`);
    await handle.chmod(0o600);
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(temporary, absolute);
    if (process.env.GITHUB_STEP_SUMMARY && destination.startsWith("ci-receipts/") && receipt.timings?.length) {
      await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, timingSummary(receipt));
    }
  } finally {
    await handle?.close();
    await fs.rm(temporary, { force: true });
  }
}
