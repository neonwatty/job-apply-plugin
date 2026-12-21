import os from "node:os";
import { runStreaming } from "./process.mjs";
import { suiteFiles } from "./matrix.mjs";
import { runWithBrowserTimings } from "./browser-timing.mjs";

export function pythonExecutable(platform = process.platform) {
  return platform === "win32" ? "python" : "python3";
}

export function suiteCommand(suite, tracked, platform = process.platform) {
  if (suite.kind === "command") return suite.command;
  const files = suiteFiles(suite, tracked);
  if (suite.kind === "node-test") return [process.execPath, "--test", "--test-concurrency=1", ...files];
  const modules = files.map((file) => file.replaceAll("/", ".").replace(/\.py$/, ""));
  return [pythonExecutable(platform), "-m", "unittest", "-v", ...modules];
}

export async function executeSuites(root, suites, tracked, options = {}) {
  const concurrency = Math.max(1, Math.min(options.concurrency ?? Math.min(4, os.cpus().length), suites.length || 1));
  const runner = options.run ?? runStreaming;
  const run = options.browserTimings ? runWithBrowserTimings.bind(null, runner) : runner;
  const results = new Array(suites.length);
  let cursor = 0;
  async function worker() {
    while (cursor < suites.length) {
      const index = cursor++;
      const suite = suites[index];
      if (suite.platforms && !suite.platforms.includes(process.platform)) {
        results[index] = { id: suite.id, status: "skipped", durationMs: 0 };
        continue;
      }
      const [executable, ...args] = suiteCommand(suite, tracked);
      results[index] = {
        id: suite.id,
        ...await run(executable, args, {
          cwd: root,
          env: { ...(options.environment ?? process.env), ...(suite.env ?? {}) },
          label: suite.id,
          stdout: options.stdout,
          stderr: options.stderr,
          timeoutMs: suite.timeoutMs ?? 15 * 60 * 1000,
          maxOutputBytes: suite.maxOutputBytes ?? 2 * 1024 * 1024,
        }),
      };
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}
