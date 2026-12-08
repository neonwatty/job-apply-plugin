#!/usr/bin/env node
import { lstat, mkdtemp, open, realpath, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installNormalPackage, normalHarness } from '../tests_js/normal_handoff_store_support.mjs';
import { seedGreenhouseAnswers } from '../tests_js/normal_handoff_greenhouse_variant.mjs';
import { seedLeverAnswers } from '../tests_js/normal_handoff_lever_variant.mjs';

const [outputPath, variant, ...extra] = process.argv.slice(2);
if (process.env.CI || !outputPath || (variant && !['--multistep', '--lever'].includes(variant)) || extra.length)
  throw Error('Supply a private path for the local fictional session binding, optionally followed by --multistep or --lever');
const output = resolve(outputPath);
const jobs = ['waiting', 'later'];
let directory, fixture, finish, file, identity;
const lifetime = new Promise(resolveLifetime => { finish = resolveLifetime; });
const timer = setTimeout(finish, 600000);
process.once('SIGTERM', finish);
process.once('SIGINT', finish);
try {
  file = await open(output, 'wx', 0o600);
  identity = await file.stat({ bigint: true });
  directory = await mkdtemp(join(await realpath(tmpdir()), 'normal-handoff-chrome-'));
  const { plugin } = await installNormalPackage(directory);
  const greenhouseVariant = variant === '--multistep' ? { waiting: 'remote', later: 'onsite' } : {};
  const platformFamily = variant === '--lever' ? 'lever' : 'greenhouse';
  fixture = await normalHarness(directory, plugin, jobs, {
    loopbackHttp: true, existingTab: true, browserless: true, greenhouseVariant, platformFamily,
  });
  const { track, run, resume } = await fixture.seed(jobs);
  if (variant === '--multistep') await seedGreenhouseAnswers(fixture);
  if (variant === '--lever') await seedLeverAnswers(fixture);
  const companion = await fixture.launchOwner();
  await file.writeFile(JSON.stringify({ plugin, root: fixture.root, executable: fixture.executable, binding: fixture.binding,
    companion, origin: fixture.portal.origin, runId: run.runId, resumeId: resume.id, trackId: track.id,
    ...(variant === '--multistep' ? { greenhouseVariant } : {}),
    ...(variant === '--lever' ? { platformFamily } : {}) }));
  await file.sync();
  console.log(JSON.stringify({ browserStarted: false, origin: fixture.portal.origin }));
  await lifetime;
} finally {
  clearTimeout(timer);
  try {
    if (fixture) {
      for (const jobId of jobs) {
        const portal = fixture.portal.records.get(jobId);
        const job = await fixture.cli('store', 'job-get', '--id', jobId).catch(() => null);
        console.log(JSON.stringify({ jobId, requests: portal.requests, acceptedCount: portal.acceptedCount, accepted: portal.accepted?.jobId === jobId,
          status: job?.status ?? null }));
      }
      await fixture.dispose();
    } else if (directory) await rm(directory, { recursive: true, force: true });
  } finally {
    try {
      if (identity) {
        const current = await lstat(output, { bigint: true }).catch(error => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (current?.dev === identity.dev && current.ino === identity.ino) await unlink(output);
      }
    } finally {
      await file?.close();
    }
  }
}
