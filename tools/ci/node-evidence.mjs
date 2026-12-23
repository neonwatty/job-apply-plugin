// Each exclusion names one test on hosts where it cannot run. Only the
// short codes and aggregate counts leave the reporter.
export function platformExclusions(platform = process.platform, arch = process.arch) {
  const cases = [];
  function allow(code, file, name, suite = 'node-native-unit') {
    cases.push({ code, file: 'tests_js/' + file + '.test.mjs', name, suite });
  }
  if (platform !== 'darwin' || arch !== 'arm64') {
    const file = 'heavy_run_lease_reference';
    allow('flock-close', file, 'P04.R inherited flock remains held after parent descriptor close');
    allow('flock-kill', file, 'P04.R inherited flock remains held after parent SIGKILL');
    allow('flock-drop', file, 'P04.R dropped descriptor does not protect a surviving grandchild');
    allow('flock-unlock', file, 'P04.R shared explicit unlock releases despite retained descriptors');
    allow('flock-cleanup', file, 'P04.R native inheritance reference binds provenance and completes cleanup');
  }
  if (platform !== 'linux') {
    allow('linux-bytes', 'workspace_native_legacy_directory', 'Linux directory listing preserves arbitrary filename bytes');
  }
  if (platform === 'win32') {
    const runner = 'test-runner-execution';
    const fast = 'node-foundation-fast';
    allow('tree-timeout', runner, 'timeout terminates an owned grandchild process tree', fast);
    allow('tree-parent', runner, 'timeout retains group cleanup after the direct parent exits', fast);
    allow('tree-overflow', runner, 'P11 output overflow retains cleanup for an owned surviving descendant', fast);
    allow('errno', 'filesystem_error_ts', 'filesystem category bridge handles real owned-file native failures');
    const lock = 'exclusive_file_lock_ts';
    allow('lock-writers', lock, 'eight independent TypeScript writers serialize through the actual native lock');
    allow('lock-death', lock, 'kernel releases ownership on holder process death and aliases contend');
    allow('lock-cancel', lock, 'cancellation stops a waiter but never releases a still-running callback');
    const jsonl = 'jsonl_lock_integration';
    allow('jsonl-writers', jsonl, 'eight contending writers append complete unique lines with a synthetic retry predicate');
    for (const boundary of ['partial', 'complete']) {
      allow('jsonl-' + boundary, jsonl, `killed ${boundary} append owner releases lock for repeatable pending-tail repair`);
    }
  }
  return cases;
}

export function validNodeCounts(id, counts, platform = process.platform, arch = process.arch) {
  if (!counts || !Array.isArray(counts.exclusions)) return false;
  const allowed = new Set(platformExclusions(platform, arch).filter(row => row.suite === id).map(row => row.code));
  return counts.exclusions.every(code => allowed.delete(code))
    && ['passed', 'failed', 'unexpectedSkips', 'todo'].every(key =>
      Number.isSafeInteger(counts[key]) && counts[key] >= 0);
}

export function passingNodeCounts(id, counts, platform, arch) {
  return validNodeCounts(id, counts, platform, arch) && counts.passed > 0
    && counts.failed === 0 && counts.unexpectedSkips === 0 && counts.todo === 0;
}

export function cleanNodeCounts(id, counts) {
  if (!validNodeCounts(id, counts)) return undefined;
  const { passed, failed, unexpectedSkips, todo, exclusions } = counts;
  return { passed, failed, unexpectedSkips, todo, exclusions };
}
