import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { assert, path, root, spawn, stopChild, waitForExit } from "./recorder_test_support.mjs";

// BrokerClient allows 12s for the native build and guardian alone. Use the
// lifecycle suite's 20s bound for that plus CDP attachment and initial inspection.
export async function waitForRecorderControl(session, child, timeoutMs = 20_000) {
  const deadline = performance.now() + timeoutMs;
  const file = path.join(session, "control.json");
  while (performance.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`recorder exited before readiness (code=${child.exitCode}, signal=${child.signalCode})`);
    }
    try {
      // The broker creates the file before writing it. Never log its contents.
      const control = JSON.parse(await readFile(file, "utf8"));
      if (Number.isInteger(control?.port) && control.port > 0 && control.port <= 65535
          && typeof control.token === "string" && /^[A-Za-z0-9_-]{32,}$/.test(control.token)
          && Object.keys(control).length === 2) return;
      throw new Error("invalid recorder control record");
    } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    }
    await delay(25);
  }
  throw new Error(`recorder control was not ready within ${timeoutMs}ms`);
}

export async function startCaptureRecorder(t, cdpUrl, session) {
  const started = performance.now();
  const recorder = spawn(process.execPath, [
    "qa/recorder.mjs", "record", "--cdp-url", cdpUrl, "--output", session,
  ], { cwd: root });
  let stderr = "";
  recorder.stderr.setEncoding("utf8");
  recorder.stderr.on("data", chunk => { stderr += chunk; });
  await once(recorder, "spawn");
  t.after(() => stopChild(recorder));
  try {
    await waitForRecorderControl(session, recorder);
  } catch (error) {
    throw new Error(`${error.message} ${stderr.trim()}`.trim(), { cause: error });
  }
  t.diagnostic(`Recorder ready after ${Math.round(performance.now() - started)}ms`);
  return async () => {
    recorder.kill("SIGTERM");
    assert.deepEqual(await waitForExit(recorder, 5000), { code: 0, signal: null });
    assert.equal(stderr, "");
  };
}
