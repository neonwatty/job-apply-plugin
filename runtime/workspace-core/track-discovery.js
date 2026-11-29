import { isIP } from 'node:net';
import { isScheduledAshbyJobUrl } from '../contracts/workspace/ashby-job-url.js';
import { safeId, validateJob } from '../contracts/workspace/jobs.js';
import { trackCompensation, trackObject, trackRevision } from '../contracts/workspace/job-tracks.js';
import { copy, fromJSON, get, int, integer, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { planJobUpsert } from './job-upsert-plan.js';
import { effectiveSearchDigest, effectiveTrackSearch, getTrackState, storedTrack } from './job-tracks.js';
import { finishTrackRun, requireRunningTrack, trackRun } from './track-run-state.js';
const document = (value) => object(fromJSON(value), 'job track intake value');
const normalized = (value) => string(value)?.trim().toLowerCase().replace(/\s+/gu, ' ') ?? '';
const strings = (value) => Array.isArray(value) ? value.map(normalized).filter(Boolean) : [];
const words = (value) => normalized(value).replace(/[-_\s]+/gu, ' ');
const workplaceName = (value) => words(value).replace(/^onsite(?= |$)/u, 'on site');
const workplaceArrangements = ['remote', 'hybrid', 'on site'];
function publicJob(value) {
    try {
        const url = new URL(string(value) ?? '');
        const host = url.hostname.toLowerCase().replace(/\.+$/u, '');
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && host.includes('.')
            && !isIP(host) && !host.startsWith('[') && !/\.(?:localhost|local|internal|test|example|invalid|onion)$/u.test(host);
    }
    catch {
        return false;
    }
}
function minSalary(value) {
    const decimal = /^\$?(\d+(?:\.\d{1,3})?)(k)?$/iu.exec(normalized(value).replaceAll(',', ''));
    if (!decimal)
        return null;
    const amount = Number(decimal[1]) * (decimal[2] ? 1000 : 1);
    return Number.isSafeInteger(amount) && amount > 0 ? BigInt(amount) : null;
}
function match(job, compensation, search) {
    const source = normalized(get(job, 'source'));
    if (!publicJob(get(job, 'url')) || !strings(get(search, 'sources')).includes(source))
        return null;
    const role = normalized(get(job, 'role'));
    if (!role || !normalized(get(job, 'company')))
        return null;
    if (strings(get(search, 'excludePatterns')).some(pattern => role.includes(pattern)))
        return null;
    const employmentType = words(get(search, 'employmentType'));
    const observedType = words(get(job, 'employmentType'));
    if (employmentType && observedType && employmentType !== observedType)
        return null;
    const preference = workplaceName(get(search, 'remotePreference'));
    const desiredWorkplace = preference.replace(/ only$/u, '');
    const workplace = workplaceName(get(job, 'workplaceType'));
    const recognizedWorkplace = workplaceArrangements.includes(desiredWorkplace);
    if (recognizedWorkplace && (desiredWorkplace === 'remote' || preference.endsWith(' only'))
        && workplaceArrangements.includes(workplace) && desiredWorkplace !== workplace)
        return null;
    const requirement = get(search, 'compensation');
    let compensationUnknown = false;
    if (requirement !== null) {
        const floor = string(requirement) === null ? trackCompensation(requirement) : { amount: minSalary(requirement), period: 'year' };
        const observed = compensation === null ? null : trackCompensation(compensation);
        if (observed && observed.period !== floor.period)
            return null;
        if (observed && floor.amount !== null && observed.amount < floor.amount)
            return null;
        compensationUnknown = !observed || floor.amount === null;
    }
    if (!strings(get(search, 'targetTitles')).includes(role))
        return 'title';
    if (employmentType && !observedType)
        return 'employment_type';
    if (preference && !['any', 'no preference', 'flexible'].includes(preference)
        && (!recognizedWorkplace || desiredWorkplace !== workplace))
        return 'workplace';
    const location = normalized(get(search, 'location'));
    if (location && location !== normalized(get(job, 'location')))
        return 'location';
    return compensationUnknown ? 'compensation' : 'clear';
}
export function trackDecision(job, searchDigest) {
    const raw = get(job, 'track');
    if (raw === null)
        return null;
    const assignment = object(raw, 'job track assignment');
    const decision = string(get(assignment, 'decision'));
    if (int(get(assignment, 'revision')) !== int(get(job, 'revision'))
        || (decision === 'clear' && searchDigest !== undefined && string(get(assignment, 'searchDigest')) !== searchDigest))
        return 'uncertain';
    return decision;
}
export class TrackDiscoveryService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString()) {
        this.repository = repository;
        this.now = now;
    }
    ingest(trackId, input) {
        const payload = trackObject(input, ['runId', 'expectedRevision', 'searchDigest', 'coverage', 'observations'], 'job track discovery');
        const revision = trackRevision(get(payload, 'expectedRevision'), 1n);
        const observations = get(payload, 'observations');
        const coverage = string(get(payload, 'coverage'));
        if (!['complete', 'partial', 'unavailable'].includes(coverage ?? ''))
            throw new JobsError('invalid track discovery coverage');
        if (!Array.isArray(observations) || observations.length > 75)
            throw new JobsError('invalid track discovery observations');
        if (coverage === 'unavailable' && observations.length)
            throw new JobsError('unavailable search cannot contain observations');
        return this.repository.transaction(async (tx) => {
            const state = getTrackState(tx.document), track = storedTrack(state, trackId);
            const run = trackRun(state, trackId, 'search');
            if (run === null || string(get(run, 'id')) !== string(get(payload, 'runId')))
                throw new JobsError('job track search run does not exist');
            if (string(get(run, 'status')) === 'complete')
                return get(run, 'summary');
            const now = this.now();
            requireRunningTrack(run, track, object(get(state, 'settings'), 'job track settings'), Date.parse(now));
            const search = effectiveTrackSearch(track, tx.profile);
            const digest = string(get(payload, 'searchDigest'));
            if (int(get(track, 'revision')) !== revision || digest !== string(get(run, 'searchDigest')) || digest !== effectiveSearchDigest(search))
                throw new JobsError('job track criteria revision conflict');
            const checked = observations.map(value => {
                const entry = trackObject(value, ['job', 'compensation'], 'job track observation');
                const job = object(get(entry, 'job'), 'job track observed job');
                const decision = match(job, get(entry, 'compensation'), search);
                return { job, decision };
            }).filter(entry => entry.decision !== null);
            const plan = planJobUpsert(tx.document, checked.map(entry => entry.job), 'agent', now, undefined, true);
            const records = object(get(plan.document, 'jobs'), 'jobs');
            let saved = 0, needsApproval = 0;
            plan.decisions.forEach((entry, index) => {
                if (string(get(entry, 'action')) !== 'create')
                    return;
                const id = string(get(entry, 'id'));
                const job = object(get(records, id), 'job');
                const reason = checked[index].decision;
                const clear = reason === 'clear';
                set(job, 'track', document({ id: trackId, decision: clear ? 'clear' : 'uncertain', revision: 1,
                    reason: clear ? null : reason, ...(clear ? { searchDigest: digest } : {}) }));
                saved++;
                if (!clear)
                    needsApproval++;
            });
            const summary = document({ saved, needsApproval, skipped: observations.length - saved, coverage });
            finishTrackRun(trackRun(getTrackState(plan.document), trackId, 'search'), 'complete', summary);
            const metadata = object(get(plan.document, 'metadata'), 'jobs metadata');
            set(metadata, 'updatedAt', text(now));
            await tx.save(plan.document);
            return summary;
        });
    }
    approve(id, expectedRevision) {
        safeId(id);
        const revision = trackRevision(expectedRevision, 1n);
        return this.repository.transaction(async (tx) => {
            const jobs = object(get(tx.document, 'jobs'), 'jobs'), raw = get(jobs, id);
            if (raw === null)
                throw new JobsError('job does not exist');
            const job = object(raw, 'job');
            if (int(get(job, 'revision')) !== revision)
                throw new JobsError('job revision conflict');
            if (get(job, 'deletedAt') !== null || !['saved', 'ready'].includes(string(get(job, 'status'))))
                throw new JobsError('job cannot be approved for scheduled preparation');
            tx.requireUnclaimed?.(id);
            const assignment = get(job, 'track');
            if (assignment === null)
                throw new JobsError('job has no track');
            if (!isScheduledAshbyJobUrl(string(get(job, 'url'))))
                throw new JobsError('job requires guided preparation');
            if (trackDecision(job) === 'approved')
                return job;
            const next = copy(job), track = copy(object(assignment, 'job track assignment')), now = this.now();
            set(track, 'decision', text('approved'));
            set(track, 'reason', null);
            set(track, 'revision', integer(revision + 1n));
            set(next, 'track', track);
            set(next, 'revision', integer(revision + 1n));
            set(next, 'updatedAt', text(now));
            validateJob(id, next);
            set(jobs, id, next);
            set(object(get(tx.document, 'metadata'), 'jobs metadata'), 'updatedAt', text(now));
            await tx.save(tx.document);
            return next;
        });
    }
}
