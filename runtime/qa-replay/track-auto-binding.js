import { lstat, readFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { fromJSON } from '../contracts/workspace/values.js';
import { nativeFixtureMarker, nativeFixtureMarkerName } from '../store/native-store-layout.js';
import { atomicWritePointJson } from '../store/point-persistence.js';
import { readJson, ReplayError } from './contracts.js';
import { requireIsolatedPath, requirePrivateDirectory, withQaLock } from './submission-boundary.js';
const invalid = () => new ReplayError('Track Auto-submit requires its original sibling disposable Companion Store.');
async function readBinding(path) {
    const info = await lstat(path).catch(error => {
        if (error.code === 'ENOENT')
            return null;
        throw error;
    });
    if (!info)
        return null;
    if (!info.isFile() || info.uid !== process.getuid?.() || (info.mode & 0o777) !== 0o600)
        throw invalid();
    const data = await readJson(path, 'The Track Auto-submit Store binding is unavailable.');
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 2)
        throw invalid();
    const { store, identity } = data;
    if (typeof store !== 'string' || store !== basename(store) || ['.', '..', ''].includes(store)
        || typeof identity !== 'string' || !/^\d+:\d+$/.test(identity))
        throw invalid();
    return { store, identity };
}
async function fixtureIdentity(lab, root) {
    if (!isAbsolute(root) || root === lab || dirname(root) !== dirname(lab))
        throw invalid();
    await requirePrivateDirectory(root);
    await requireIsolatedPath(root, true);
    const marker = join(root, nativeFixtureMarkerName);
    const info = await lstat(marker).catch(() => null);
    if (!info?.isFile() || info.uid !== process.getuid?.() || (info.mode & 0o777) !== 0o600
        || await readFile(marker, 'utf8') !== nativeFixtureMarker)
        throw invalid();
    const { dev, ino } = await lstat(root, { bigint: true });
    return `${dev}:${ino}`;
}
/** Persist only an explicitly selected sibling native fixture, never an ambient Store path. */
export async function boundTrackStore(lab) {
    await requirePrivateDirectory(lab);
    await requireIsolatedPath(lab);
    const explicit = process.env.JOB_APPLY_QA_TRACK_STORE;
    if (explicit && explicit !== process.env.JOB_APPLY_STORE_DIR)
        throw invalid();
    const path = join(lab, '.track-auto-binding.json');
    const resolve = async (binding) => {
        const root = join(dirname(lab), binding.store);
        if ((explicit && explicit !== root) || await fixtureIdentity(lab, root) !== binding.identity)
            throw invalid();
        return root;
    };
    const prior = await readBinding(path);
    if (prior)
        return resolve(prior);
    if (!explicit)
        return null;
    return withQaLock(join(lab, '.track-auto-binding.lock'), async () => {
        const current = await readBinding(path);
        if (current)
            return resolve(current);
        const identity = await fixtureIdentity(lab, explicit);
        await atomicWritePointJson(path, fromJSON({ store: basename(explicit), identity }), { pathProfile: '3.12', intMaxStrDigits: 4300 });
        return explicit;
    });
}
