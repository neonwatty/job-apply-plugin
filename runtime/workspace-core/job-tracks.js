import { createHash, randomUUID } from 'node:crypto';
import { PythonObject } from '../contracts/python-object.js';
import { canonicalJson } from '../contracts/workspace/canonical-json.js';
import { emptyObject } from '../contracts/workspace/jobs.js';
import { emptyTrackState, trackInputFields, trackId, trackObject, trackRevision, trackSearchFields, trackSources, trackStages, trackState, validateTrack, validateTrackSettings } from '../contracts/workspace/job-tracks.js';
import { copy, fromJSON, get, has, int, integer, keys, object, same, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { trackSlot } from './job-track-schedule.js';
import { trackRun } from './track-run-state.js';
import { coverLetterReference, effectiveTrackCoverLetter, savedCoverLetter } from './cover-letters.js';
const document = (value) => object(fromJSON(value), 'job tracks value');
export function getTrackState(jobs) {
    return trackState(object(get(jobs, 'metadata'), 'jobs metadata')) ?? emptyTrackState();
}
export function storedTrack(state, id) {
    trackId(text(id));
    const value = get(object(get(state, 'tracks'), 'job tracks index'), id);
    if (value === null)
        throw new JobsError('job track does not exist');
    return object(value, 'job track');
}
export async function saveTrackState(tx, state, now) {
    const metadata = object(get(tx.document, 'metadata'), 'jobs metadata');
    set(metadata, 'jobTracks', state);
    set(metadata, 'updatedAt', text(now));
    await tx.save(tx.document);
}
function preferences(profile) {
    const value = get(profile, 'preferences');
    return value instanceof PythonObject ? value : emptyObject();
}
export function defaultTrackResume(resumes) {
    for (const [, value] of resumes.entries()) {
        const resume = object(value, 'resume');
        if (get(resume, 'deletedAt') === null && get(resume, 'default') === true)
            return get(resume, 'id');
    }
    return null;
}
export function effectiveTrackSearch(track, profile) {
    const search = object(get(track, 'search'), 'job track search overrides');
    const saved = preferences(profile);
    const effective = emptyObject();
    for (const key of trackSearchFields) {
        let value = get(search, key);
        if (!has(search, key))
            value = get(saved, key === 'compensation' ? 'minBaseSalary' : key);
        if (key === 'sources' && value === null)
            value = fromJSON(trackSources);
        if (value !== null)
            set(effective, key, value);
    }
    return effective;
}
export function effectiveSearchDigest(effective) {
    return createHash('sha256').update(canonicalJson(effective)).digest('hex');
}
export function trackProjection(track, tx, settings) {
    const selected = get(track, 'resumeId');
    const effectiveResumeId = selected ?? defaultTrackResume(tx.resumes);
    const resume = effectiveResumeId === null ? null : get(tx.resumes, string(effectiveResumeId));
    const effectiveSearch = effectiveTrackSearch(track, tx.profile);
    const result = copy(track);
    set(result, 'effectiveSearch', effectiveSearch);
    set(result, 'searchDigest', text(effectiveSearchDigest(effectiveSearch)));
    set(result, 'effectiveResumeId', effectiveResumeId);
    set(result, 'resumeAvailable', resume !== null && get(object(resume, 'resume'), 'deletedAt') === null);
    const letter = effectiveTrackCoverLetter(tx.document, track, settings);
    if (letter !== null)
        set(result, 'effectiveCoverLetter', coverLetterReference(letter));
    return result;
}
function runProjection(state, track, now) {
    const id = string(get(track, 'id'));
    const zone = string(get(object(get(state, 'settings'), 'job track settings'), 'timeZone'));
    const result = document({});
    for (const stage of trackStages) {
        const prior = trackRun(state, id, stage);
        const window = get(track, 'enabled') === true ? trackSlot(get(track, `${stage}Schedule`), zone, now, prior) : null;
        set(result, stage, set(document({ nextAt: window === null ? null : new Date(window.at).toISOString() }), 'lastRun', prior));
    }
    return result;
}
export function trackChoices(jobs, profile) {
    const state = getTrackState(jobs), settings = object(get(state, 'settings'), 'job track settings');
    const tracks = object(get(state, 'tracks'), 'job tracks index').entries().map(([, value]) => {
        const track = object(value, 'job track');
        return document({ id: string(get(track, 'id')), name: string(get(track, 'name')),
            searchDigest: effectiveSearchDigest(effectiveTrackSearch(track, profile)) });
    });
    return tracks.length ? set(document({ requireApproval: get(settings, 'requireApproval') === true }), 'tracks', tracks) : null;
}
export class JobTracksService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString()) {
        this.repository = repository;
        this.now = now;
    }
    list() {
        return this.repository.transaction(async (tx) => {
            const state = getTrackState(tx.document);
            const settings = object(get(state, 'settings'), 'job track settings');
            const tracks = object(get(state, 'tracks'), 'job tracks index').entries()
                .map(([, value]) => {
                const track = object(value, 'job track');
                return set(trackProjection(track, tx, settings), 'stages', runProjection(state, track, Date.parse(this.now())));
            });
            const result = document({});
            set(result, 'settings', get(state, 'settings'));
            return set(result, 'tracks', tracks);
        });
    }
    create(input) {
        return this.write(input);
    }
    update(id, expected, input) {
        return this.write(input, id, trackRevision(expected, 1n));
    }
    write(input, id = `track-${randomUUID()}`, expected) {
        const patch = trackObject(input, trackInputFields, 'job track input', false);
        if (!patch.size)
            throw new JobsError('job track input is empty');
        return this.repository.transaction(async (tx) => {
            const state = getTrackState(tx.document);
            const settings = object(get(state, 'settings'), 'job track settings');
            const tracks = object(get(state, 'tracks'), 'job tracks index');
            const prior = expected === undefined ? null : storedTrack(state, id);
            if (prior && int(get(prior, 'revision')) !== expected)
                throw new JobsError('job track revision conflict');
            const next = prior ? copy(prior) : document({
                id, revision: 1, name: null, enabled: true, resumeId: null, search: {}, searchSchedule: null, preparationSchedule: null,
            });
            for (const key of keys(patch))
                set(next, key, get(patch, key));
            const name = string(get(next, 'name'))?.trim();
            if (name)
                set(next, 'name', text(name));
            validateTrack(next);
            if (tracks.entries().some(([key, value]) => string(key) !== id
                && string(get(object(value, 'job track'), 'name')).toLowerCase() === name?.toLowerCase()))
                throw new JobsError('job track name already exists');
            if (prior && same(prior, next))
                return trackProjection(prior, tx, settings);
            if (has(patch, 'resumeId') && (!prior || !same(get(prior, 'resumeId'), get(next, 'resumeId'))))
                await tx.requireResume(get(next, 'resumeId'));
            const letterId = get(next, 'coverLetterId');
            if (has(patch, 'coverLetterId') && letterId !== null && string(letterId) !== 'none' && savedCoverLetter(tx.document, letterId) === null)
                throw new JobsError('selected cover letter does not exist');
            if (expected !== undefined)
                set(next, 'revision', integer(expected + 1n));
            set(tracks, id, next);
            await saveTrackState(tx, state, this.now());
            return trackProjection(next, tx, settings);
        });
    }
    settings(expected, input) {
        const revision = trackRevision(expected);
        const patch = trackObject(input, ['timeZone', 'requireApproval', 'scheduleId', 'defaultCoverLetterId'], 'job track settings patch', false);
        if (!patch.size)
            throw new JobsError('job track settings patch is empty');
        return this.repository.transaction(async (tx) => {
            const state = getTrackState(tx.document);
            const prior = object(get(state, 'settings'), 'job track settings');
            if (int(get(prior, 'revision')) !== revision)
                throw new JobsError('job track settings revision conflict');
            const next = copy(prior);
            for (const key of keys(patch))
                set(next, key, get(patch, key));
            validateTrackSettings(next);
            const defaultId = get(next, 'defaultCoverLetterId');
            if (has(patch, 'defaultCoverLetterId') && defaultId !== null && savedCoverLetter(tx.document, defaultId) === null)
                throw new JobsError('default cover letter does not exist');
            if (same(prior, next))
                return prior;
            set(next, 'revision', integer(revision + 1n));
            set(state, 'settings', next);
            await saveTrackState(tx, state, this.now());
            return next;
        });
    }
}
