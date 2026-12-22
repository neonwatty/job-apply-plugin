// Shared by the runner and the dependency-free workflow verifier. Count nested
// tests too. Each required case has a distinct declaration line within its file.
const companion = { required_companion: 2, required_track_auto_companion: 1 };
const handoff = { workspace_normal_handoff: 5 };
const greenhouse = { workspace_greenhouse_simulator: 2 };
const lever = { workspace_lever_simulator: 2 };
const remaining = {
  ...handoff, workspace_native_job_tracks: 6, recorder_capture_browser: 4,
  recorder_capture_safety: 2, renderer_linkedin_screening: 1,
};
const required = new Map([
  // Local hooks can validate an outgoing commit with the earlier combined matrix.
  ['node-native-browser', { ...companion, ...remaining }],
  ['node-native-companion', companion],
  ['node-native-handoff', remaining],
  ['node-native-greenhouse', greenhouse],
  ['node-native-lever', lever],
  ['release-package', { ...companion, ...handoff, ...greenhouse, ...lever }],
]);

export const browserSuites = new Set(required.keys());
export const browserFiles = new Set([...required.values()].flatMap(Object.keys));

export function completeBrowserEvidence(id, tests) {
  const expected = required.get(id);
  if (!expected) return true;
  if (!Array.isArray(tests)) return false;
  const seen = new Map(Object.keys(expected).map(file => [file, new Set()]));
  for (const row of tests) {
    const lines = seen.get(row?.file);
    if (!lines || row.status !== 'passed' || !Number.isSafeInteger(row.line) || row.line <= 0
      || !Number.isSafeInteger(row.durationMs) || row.durationMs < 0 || lines.has(row.line)) return false;
    lines.add(row.line);
  }
  return Object.entries(expected).every(([file, count]) => seen.get(file).size === count);
}
