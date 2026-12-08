import { constants } from 'node:fs';
import { lstat, realpath } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { dirname, join } from 'node:path';
import { requireIsolatedPath, requirePrivateDirectory } from '../qa-replay/submission-boundary.js';
import { nativeFixtureMarker, nativeFixtureMarkerName } from '../store/native-store-layout.js';
import { openPrivateStoreFile } from '../store/private-store-entry.js';
import { JobsError } from '../contracts/workspace/values.js';

export type NormalHandoffFixture = {
  origin: string;
  browser: 'retained' | 'isolated';
  platformFamily: 'greenhouse' | 'lever';
  request(action: 'activate' | 'verify' | 'review' | 'begin-review' | 'bind-review', input: Record<string, unknown>): Promise<unknown>;
};

export function matchesNormalHandoffPosting(fixture: NormalHandoffFixture, jobId: string, url: string | null, ats: string | null) {
  return ats === fixture.platformFamily && url === fixture.origin + '/jobs/' + jobId;
}

async function readPrivate(path: string, maximum: number) {
  const file = await openPrivateStoreFile(path, constants.O_RDONLY, 'the fictional handoff binding is unavailable');
  try {
    if ((await file.stat()).size > maximum) throw new JobsError('the fictional handoff binding is invalid');
    return await file.readFile('utf8');
  } finally { await file.close(); }
}

/** Require an explicitly provisioned, owner-only sibling fixture and its exact portal identity. */
export async function loadNormalHandoffFixture(root: string): Promise<NormalHandoffFixture | null> {
  const fixture = process.env.JOB_APPLY_NORMAL_HANDOFF_FIXTURE;
  if (!fixture) return null;
  await requirePrivateDirectory(root);
  await requireIsolatedPath(root, true);
  await requirePrivateDirectory(fixture);
  if (root === fixture || dirname(root) !== dirname(fixture) || await realpath(root) !== root
    || await readPrivate(join(root, nativeFixtureMarkerName), 256) !== nativeFixtureMarker)
    throw new JobsError('Track Auto-submit requires an isolated fictional Store');
  const { dev, ino } = await lstat(root, { bigint: true });
  const binding = JSON.parse(await readPrivate(join(fixture, 'normal-handoff.json'), 8192)) as {
    version: number; storeIdentity: string; origin: string; controlKey: string; certificate: string | null;
    browser: NormalHandoffFixture['browser']; platformFamily?: NormalHandoffFixture['platformFamily'];
  };
  const validOrigin = typeof binding?.origin === 'string' && /^https?:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(binding.origin)
    && Number(binding.origin.split(':').at(-1)) <= 65535;
  const tls = validOrigin && binding.origin.startsWith('https:');
  const validCertificate = tls ? typeof binding.certificate === 'string' && binding.certificate.startsWith('-----BEGIN CERTIFICATE-----')
    : binding?.certificate === null;
  const platformFamily = binding?.version === 2 && !Object.hasOwn(binding, 'platformFamily') && Object.keys(binding).length === 6
    ? 'greenhouse' : binding?.version === 3 && binding.platformFamily === 'lever' && Object.keys(binding).length === 7 ? 'lever' : null;
  if (!validOrigin || !platformFamily || binding.storeIdentity !== `${dev}:${ino}`
    || typeof binding.controlKey !== 'string' || !/^[a-f0-9]{64}$/.test(binding.controlKey)
    || binding.browser !== (tls ? 'isolated' : 'retained')
    || !validCertificate)
    throw new JobsError('the fictional handoff binding is invalid');

  return { origin: binding.origin, browser: binding.browser, platformFamily, request: (action, input) => new Promise((resolve, reject) => {
    const body = JSON.stringify(input);
    const request = tls ? httpsRequest : httpRequest;
    const connection = request(binding.origin + '/__normal/' + action, {
      method: 'POST', ...(tls ? { ca: binding.certificate! } : {}), signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
        'X-Job-Apply-Fixture-Key': binding.controlKey },
    }, response => {
      let output = '';
      response.setEncoding('utf8');
      response.on('error', reject);
      response.on('data', chunk => {
        output += chunk;
        if (output.length > 4096) connection.destroy(new JobsError('invalid fictional portal response'));
      });
      response.on('end', () => {
        try {
          if (response.statusCode !== 200) throw new JobsError('the fictional portal did not confirm the operation');
          resolve(JSON.parse(output));
        } catch (error) { reject(error); }
      });
    });
    connection.on('error', reject);
    connection.end(body);
  }) };
}
