import { fromJSON, get, has, int, keys, object, string, JobsError } from './values.js';
import { coverLetterId, validateCoverLetterReference } from './cover-letters.js';
export const trackSources = ['linkedin', 'hn', 'x'];
export const trackSearchFields = ['targetTitles', 'sources', 'location', 'remotePreference', 'employmentType',
    'compensation', 'excludePatterns', 'defaultTimeRange'];
export const trackFields = ['name', 'enabled', 'resumeId', 'search', 'searchSchedule', 'preparationSchedule'];
export const trackInputFields = [...trackFields, 'coverLetterId'];
export const trackSettingsFields = ['revision', 'timeZone', 'requireApproval', 'scheduleId'];
export const matchReasons = ['title', 'location', 'workplace', 'employment_type', 'compensation', 'criteria_changed'];
export const trackStages = ['search', 'preparation'];
export function trackId(value) {
    const id = string(value);
    if (!id || !/^track-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(id))
        throw new JobsError('invalid job track id');
    return id;
}
export function trackRevision(value, minimum = 0n) {
    const revision = int(value);
    if (revision === null || revision < minimum)
        throw new JobsError('invalid job track revision');
    return revision;
}
export function trackObject(value, fields, label, exact = true) {
    const result = object(value, label);
    if (keys(result).some(key => !fields.includes(key)) || (exact && result.size !== fields.length))
        throw new JobsError(`invalid ${label} fields`);
    return result;
}
function boundedText(value, label, max = 200) {
    const result = string(value);
    if (!result?.trim() || result.length > max || /[\x00-\x1f\x7f]/u.test(result))
        throw new JobsError(`invalid ${label}`);
    return result;
}
export function trackTimeZone(value) {
    const timezone = boundedText(value, 'job tracks time zone', 100);
    try {
        return new Intl.DateTimeFormat('en-US', { timeZone: timezone }).resolvedOptions().timeZone;
    }
    catch {
        throw new JobsError('invalid job tracks time zone');
    }
}
function trackSchedule(value) {
    if (value === null)
        return;
    const schedule = trackObject(value, ['days', 'time'], 'job track schedule');
    const days = get(schedule, 'days'), time = string(get(schedule, 'time'));
    if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days.map(int)).size !== days.length
        || days.some(day => int(day) === null || int(day) < 1n || int(day) > 7n)
        || !time || !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time))
        throw new JobsError('invalid job track schedule');
}
export function trackCompensation(value) {
    const floor = trackObject(value, ['amount', 'period'], 'job track compensation');
    const amount = int(get(floor, 'amount')), period = string(get(floor, 'period'));
    if (amount === null || amount < 1n || amount > 100000000n || (period !== 'year' && period !== 'hour'))
        throw new JobsError('invalid USD compensation floor');
    return { amount, period };
}
function trackSearch(value) {
    const search = trackObject(value, trackSearchFields, 'job track search overrides', false);
    for (const key of keys(search)) {
        const field = get(search, key);
        if (key === 'compensation')
            trackCompensation(field);
        else if (key === 'targetTitles' || key === 'excludePatterns' || key === 'sources') {
            if (!Array.isArray(field) || field.length > 30 || (key === 'sources' && !field.length))
                throw new JobsError(`invalid job track ${key}`);
            const items = field.map(item => boundedText(item, key));
            if (new Set(items).size !== items.length || (key === 'sources'
                && items.some(item => !trackSources.includes(item))))
                throw new JobsError(`invalid job track ${key}`);
        }
        else
            boundedText(field, key);
    }
}
export function validateTrack(value) {
    const required = ['id', 'revision', ...trackFields];
    const track = trackObject(value, ['id', 'revision', ...trackInputFields], 'job track', false);
    if (required.some(field => !has(track, field)))
        throw new JobsError('invalid job track fields');
    trackId(get(track, 'id'));
    trackRevision(get(track, 'revision'), 1n);
    boundedText(get(track, 'name'), 'job track name', 80);
    if (typeof get(track, 'enabled') !== 'boolean')
        throw new JobsError('invalid job track enabled setting');
    const resume = get(track, 'resumeId');
    if (resume !== null) {
        const id = boundedText(resume, 'job track resume id', 128);
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(id) || id.includes('..'))
            throw new JobsError('invalid job track resume id');
    }
    const letter = get(track, 'coverLetterId');
    if (letter !== null && string(letter) !== 'none')
        coverLetterId(letter);
    trackSearch(get(track, 'search'));
    trackSchedule(get(track, 'searchSchedule'));
    trackSchedule(get(track, 'preparationSchedule'));
    return track;
}
export function validateTrackSettings(value) {
    const settings = trackObject(value, [...trackSettingsFields, 'defaultCoverLetterId'], 'job tracks settings', false);
    if (trackSettingsFields.some(field => !has(settings, field)))
        throw new JobsError('invalid job tracks settings fields');
    trackRevision(get(settings, 'revision'));
    trackTimeZone(get(settings, 'timeZone'));
    if (typeof get(settings, 'requireApproval') !== 'boolean')
        throw new JobsError('invalid job track approval setting');
    if (get(settings, 'scheduleId') !== null)
        boundedText(get(settings, 'scheduleId'), 'job tracks host schedule id', 200);
    if (get(settings, 'defaultCoverLetterId') !== null)
        coverLetterId(get(settings, 'defaultCoverLetterId'));
    return settings;
}
export function trackState(metadata) {
    if (!has(metadata, 'jobTracks'))
        return null;
    const state = trackObject(get(metadata, 'jobTracks'), ['settings', 'tracks', 'runs'], 'job tracks');
    validateTrackSettings(get(state, 'settings'));
    const tracks = object(get(state, 'tracks'), 'job tracks index');
    for (const [id, value] of tracks.entries()) {
        if (trackId(get(validateTrack(value), 'id')) !== string(id))
            throw new JobsError('job track id does not match its index');
    }
    for (const [key, value] of object(get(state, 'runs'), 'job track runs').entries()) {
        const run = validateTrackRun(value);
        const id = trackId(get(run, 'trackId'));
        if (!has(tracks, id) || string(key) !== `${id}:${string(get(run, 'stage'))}`)
            throw new JobsError('job track run index is invalid');
    }
    return state;
}
export const emptyTrackState = () => object(fromJSON({
    settings: { revision: 0, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, requireApproval: true, scheduleId: null }, tracks: {}, runs: {},
}), 'job tracks');
export function validateTrackRun(value) {
    const run = trackObject(value, ['id', 'trackId', 'stage', 'day', 'startedAt', 'expiresAt', 'status',
        'trackRevision', 'settingsRevision', 'searchDigest', 'jobId', 'jobRevision', 'binding', 'summary'], 'job track run');
    trackId(get(run, 'trackId'));
    trackRevision(get(run, 'trackRevision'), 1n);
    trackRevision(get(run, 'settingsRevision'));
    const stage = string(get(run, 'stage'));
    if (!/^track-run-[0-9a-f-]{36}$/u.test(string(get(run, 'id')) ?? '')
        || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(string(get(run, 'day')) ?? '')
        || !trackStages.includes(stage ?? '')
        || !['running', 'complete', 'blocked', 'expired'].includes(string(get(run, 'status')) ?? ''))
        throw new JobsError('invalid job track run');
    if (!Number.isFinite(Date.parse(string(get(run, 'startedAt')) ?? ''))
        || Date.parse(string(get(run, 'expiresAt')) ?? '') <= Date.parse(string(get(run, 'startedAt')) ?? '')
        || !Number.isFinite(Date.parse(string(get(run, 'expiresAt')) ?? '')))
        throw new JobsError('invalid job track run times');
    if (stage === 'search') {
        if (!/^[0-9a-f]{64}$/u.test(string(get(run, 'searchDigest')) ?? '') || get(run, 'jobId') !== null
            || get(run, 'jobRevision') !== null || get(run, 'binding') !== null)
            throw new JobsError('invalid job track search run');
    }
    else if (get(run, 'searchDigest') !== null || (get(run, 'jobId') === null) !== (get(run, 'jobRevision') === null)) {
        throw new JobsError('invalid job track preparation run');
    }
    else if (get(run, 'jobId') !== null) {
        boundedText(get(run, 'jobId'), 'job track run job id', 128);
        trackRevision(get(run, 'jobRevision'), 1n);
    }
    if (get(run, 'binding') !== null) {
        if (get(run, 'jobId') === null)
            throw new JobsError('job track run binding has no job');
        const binding = trackObject(get(run, 'binding'), ['resumeRevision', 'profileRevision', 'coverLetter'], 'job track run binding', false);
        for (const field of ['resumeRevision', 'profileRevision'])
            trackRevision(get(binding, field), 1n);
        if (has(binding, 'coverLetter'))
            validateCoverLetterReference(get(binding, 'coverLetter'));
    }
    if (get(run, 'summary') !== null)
        object(get(run, 'summary'), 'job track run summary');
    return run;
}
export function validateJobTrack(value) {
    const fields = ['id', 'decision', 'revision', 'reason'];
    const track = trackObject(value, [...fields, 'searchDigest'], 'job track assignment', false);
    if (fields.some(field => !has(track, field)) || has(track, 'searchDigest')
        && !/^[0-9a-f]{64}$/u.test(string(get(track, 'searchDigest')) ?? ''))
        throw new JobsError('invalid job track assignment evidence');
    trackId(get(track, 'id'));
    trackRevision(get(track, 'revision'), 1n);
    const decision = string(get(track, 'decision')), reason = string(get(track, 'reason'));
    if (decision === 'uncertain' ? !matchReasons.includes(reason ?? '')
        : (decision !== 'clear' && decision !== 'approved') || get(track, 'reason') !== null)
        throw new JobsError('invalid job track decision');
    return track;
}
