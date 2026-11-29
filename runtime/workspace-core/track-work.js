import { randomUUID } from 'node:crypto';
import { activeApplicationRun } from '../contracts/workspace/application-runs.js';
import { isScheduledAshbyJobUrl } from '../contracts/workspace/ashby-job-url.js';
import { trackStages } from '../contracts/workspace/job-tracks.js';
import { fromJSON, get, int, keys, object, set, string } from '../contracts/workspace/values.js';
import { compareJobOrder } from './jobs.js';
import { effectiveSearchDigest, effectiveTrackSearch, getTrackState, saveTrackState, trackProjection } from './job-tracks.js';
import { trackSlot } from './job-track-schedule.js';
import { trackDecision } from './track-discovery.js';
import { finishTrackRun, reconcileTrackPreparation, setTrackRun, trackRun } from './track-run-state.js';
const document = (value) => object(fromJSON(value), 'job track work');
const runLease = 25 * 60_000;
export function trackJobEligible(job, trackId, requireApproval, searchDigest) {
    const raw = get(job, 'track');
    if (raw === null || string(get(object(raw, 'job track assignment'), 'id')) !== trackId
        || get(job, 'deletedAt') !== null || !['saved', 'ready'].includes(string(get(job, 'status'))))
        return false;
    const decision = trackDecision(job, searchDigest);
    return decision === 'approved' || (!requireApproval && decision === 'clear');
}
function compareText(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}
function nextJob(tx, trackId, requireApproval, searchDigest) {
    const jobs = object(get(tx.document, 'jobs'), 'jobs').entries().map(([, value]) => object(value, 'job'))
        .filter(job => trackJobEligible(job, trackId, requireApproval, searchDigest));
    const supported = jobs.filter(job => isScheduledAshbyJobUrl(string(get(job, 'url'))));
    supported.sort(compareJobOrder);
    return { job: supported[0] ?? null, unsupported: jobs.length - supported.length };
}
function reservedJobIsCurrent(tx, run, track, settings) {
    const id = string(get(run, 'jobId'));
    const raw = id === null ? null : get(object(get(tx.document, 'jobs'), 'jobs'), id);
    if (raw === null)
        return false;
    const job = object(raw, 'job');
    return int(get(job, 'revision')) === int(get(run, 'jobRevision'))
        && isScheduledAshbyJobUrl(string(get(job, 'url')))
        && trackJobEligible(job, string(get(track, 'id')), get(settings, 'requireApproval') === true, effectiveSearchDigest(effectiveTrackSearch(track, tx.profile)));
}
export class TrackWorkService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString()) {
        this.repository = repository;
        this.now = now;
    }
    wake() {
        return this.repository.transaction(async (tx) => {
            const state = getTrackState(tx.document);
            const settings = object(get(state, 'settings'), 'job track settings');
            const tracks = object(get(state, 'tracks'), 'job tracks index');
            const now = this.now(), clock = Date.parse(now), zone = string(get(settings, 'timeZone'));
            const candidates = [];
            let changed = false;
            for (const id of keys(tracks)) {
                const track = object(get(tracks, id), 'job track');
                for (const stage of trackStages) {
                    const prior = trackRun(state, id, stage);
                    if (prior && string(get(prior, 'status')) === 'running' && stage === 'preparation'
                        && reconcileTrackPreparation(tx.document, prior, tx.claimedJobId, now))
                        changed = true;
                    if (prior && stage === 'preparation' && string(get(prior, 'status')) === 'running' && get(prior, 'binding') === null
                        && (int(get(prior, 'trackRevision')) !== int(get(track, 'revision'))
                            || int(get(prior, 'settingsRevision')) !== int(get(settings, 'revision'))
                            || !reservedJobIsCurrent(tx, prior, track, settings))) {
                        set(prior, 'jobId', null);
                        set(prior, 'jobRevision', null);
                        finishTrackRun(prior, 'blocked', document({ reason: 'criteria_changed' }));
                        changed = true;
                    }
                    if (prior && string(get(prior, 'status')) === 'running' && get(prior, 'binding') === null
                        && Date.parse(string(get(prior, 'expiresAt'))) <= clock) {
                        finishTrackRun(prior, 'expired', document({ reason: 'run_expired' }));
                        changed = true;
                    }
                    if (get(track, 'enabled') !== true)
                        continue;
                    const slot = trackSlot(get(track, `${stage}Schedule`), zone, clock, prior);
                    if (slot?.due)
                        candidates.push({ track, id, stage, ...slot });
                }
            }
            candidates.sort((a, b) => a.at - b.at || compareText(a.id, b.id) || compareText(a.stage, b.stage));
            const preparationPending = keys(tracks).some(id => {
                const prior = trackRun(state, id, 'preparation');
                return prior !== null && string(get(prior, 'status')) === 'running';
            });
            for (const candidate of candidates) {
                const { track, id, stage, day } = candidate;
                if (stage === 'preparation' && (preparationPending || tx.claimedJobId !== null || activeApplicationRun(tx.document) !== null))
                    continue;
                const searchDigest = effectiveSearchDigest(effectiveTrackSearch(track, tx.profile));
                const next = stage === 'preparation' ? nextJob(tx, id, get(settings, 'requireApproval') === true, searchDigest) : null;
                const jobId = next?.job ? string(get(next.job, 'id')) : null;
                const run = document({
                    id: `track-run-${randomUUID()}`, trackId: id, stage, day, startedAt: now,
                    expiresAt: new Date(clock + runLease).toISOString(), status: 'running',
                    searchDigest: stage === 'search' ? searchDigest : null,
                    jobId, jobRevision: null, binding: null, summary: null,
                });
                set(run, 'trackRevision', get(track, 'revision'));
                set(run, 'settingsRevision', get(settings, 'revision'));
                if (next?.job)
                    set(run, 'jobRevision', get(next.job, 'revision'));
                if (next && !next.job) {
                    const reason = next.unsupported ? 'unsupported_provider' : 'no_eligible_jobs';
                    const prior = trackRun(state, id, stage);
                    const summary = prior === null ? null : get(prior, 'summary');
                    if (prior !== null && string(get(prior, 'day')) === day && summary !== null
                        && string(get(object(summary, 'track run summary'), 'reason')) === reason
                        && int(get(object(summary, 'track run summary'), 'unsupported')) === BigInt(next.unsupported))
                        continue;
                    setTrackRun(state, id, stage, run);
                    finishTrackRun(run, 'blocked', document({ reason, unsupported: next.unsupported }));
                    changed = true;
                    continue;
                }
                setTrackRun(state, id, stage, run);
                await saveTrackState(tx, state, now);
                const result = document({ action: stage });
                set(result, 'run', run);
                set(result, 'track', trackProjection(track, tx, settings));
                return result;
            }
            if (changed)
                await saveTrackState(tx, state, now);
            return document({ action: 'none' });
        });
    }
}
