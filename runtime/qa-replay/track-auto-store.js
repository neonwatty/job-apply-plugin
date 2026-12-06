import { randomUUID } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { validateJob } from '../contracts/workspace/jobs.js';
import { fromJSON, get, int, integer, object, set, string, text } from '../contracts/workspace/values.js';
import { initializeJobsFixture, NativeJobsRepository } from '../store/native-jobs.js';
import { nativeFixtureMarker, nativeFixtureMarkerName } from '../store/native-store-layout.js';
import { NativeLiveSubmissionLedger } from '../store/native-live-submission-ledger.js';
import { getTrackState, JobTracksService } from '../workspace-core/job-tracks.js';
import { JobsService } from '../workspace-core/jobs.js';
import { ReplayError } from './contracts.js';
import { requireIsolatedPath, requireLoopbackOrigin, requirePrivateDirectory, revision, submissionLockProvider } from './submission-boundary.js';
import { submissionJob } from './submission-jobs.js';
const key = 'fixture-track-auto';
const nowText = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const fixtureTracks = ['Fictional Engineering', 'Fictional Field Engineering'];
export function requiresFreshConsent(jobId) {
    return jobId === 'sample-forward-deployed-engineer';
}
// Binding a QA run to Companion's canonical Store is explicit and accepts only a disposable native fixture.
export async function openTrackAutoStore(lab, initialize = false) {
    await requirePrivateDirectory(lab);
    await requireIsolatedPath(lab);
    const bound = process.env.JOB_APPLY_QA_TRACK_STORE;
    const root = bound || join(lab, 'track-auto-store');
    const provider = await submissionLockProvider();
    const repository = new NativeJobsRepository(root, provider);
    const ledger = new NativeLiveSubmissionLedger(root);
    if (bound) {
        if (bound !== process.env.JOB_APPLY_STORE_DIR || dirname(bound) !== dirname(lab))
            throw new ReplayError('Track Auto-submit requires a sibling disposable Companion Store.');
        await requirePrivateDirectory(root);
        await requireIsolatedPath(root, true);
        const marker = await readFile(join(root, nativeFixtureMarkerName), 'utf8').catch(() => '');
        if (marker !== nativeFixtureMarker)
            throw new ReplayError('Track Auto-submit requires a disposable native fixture.');
    }
    else if (initialize && !await lstat(root).catch(error => {
        if (error.code === 'ENOENT')
            return null;
        throw error;
    })) {
        await initializeJobsFixture(root);
        const service = new JobTracksService(repository);
        for (const name of fixtureTracks)
            await service.create(fromJSON({ name }));
    }
    await requirePrivateDirectory(root);
    return new TrackAutoStore(repository, ledger);
}
function availableTracks(tx) {
    const tracks = object(get(getTrackState(tx.jobs), 'tracks'), 'job tracks');
    return tracks.entries().flatMap(([id, value]) => {
        const track = object(value, 'job track');
        return get(track, 'enabled') === true ? [{ id: string(id), name: string(get(track, 'name')) }] : [];
    }).sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
}
function jobRecord(tx, id) {
    const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
    return raw === null ? null : object(raw, 'fictional job');
}
async function updateStatus(tx, job, status) {
    set(job, 'status', text(status));
    set(job, 'revision', integer(int(get(job, 'revision')) + 1n));
    set(job, 'updatedAt', text(nowText()));
    set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', get(job, 'updatedAt'));
    validateJob(string(get(job, 'id')), job);
    await tx.saveJobs(tx.jobs);
}
function matchRun(state, run) {
    const entry = state.entries.find(row => row.jobId === run.jobId && row.runId === run.runId && row.origin === run.origin);
    if (!entry)
        throw new ReplayError('Fictional application is unavailable.');
    return entry;
}
function scope(tx, entry) {
    const job = jobRecord(tx, entry.jobId);
    const assignment = job && get(job, 'track');
    if (!job || get(job, 'deletedAt') !== null || string(get(job, 'url')) !== entry.origin + '/' || !assignment)
        return null;
    const membership = object(assignment, 'track assignment');
    const trackId = string(get(membership, 'id'));
    const tracks = object(get(getTrackState(tx.jobs), 'tracks'), 'job tracks');
    const track = get(tracks, trackId);
    if (!track || !['clear', 'approved'].includes(string(get(membership, 'decision')) ?? '')
        || get(object(track, 'job track'), 'enabled') !== true)
        return null;
    return { job, trackId, trackRevision: String(int(get(object(track, 'job track'), 'revision'))) };
}
function alreadySubmitted(tx, id) {
    return tx.history.some(row => string(get(row, 'applicationId')) === id &&
        ['status', 'event'].some(field => ['completed', 'applied', 'submitted', 'confirmed_submitted'].includes(string(get(row, field)) ?? '')));
}
function waitingReason(state, entry, trackId) {
    if (!state.enabled)
        return 'auto_off';
    if (!state.trackIds.includes(trackId))
        return 'unselected_track';
    if (requiresFreshConsent(entry.jobId))
        return 'fresh_consent_required';
    if (state.entries.some(row => row.status === 'submission_uncertain'))
        return 'verify_previous';
    if (state.entries.some(row => row.status === 'claimed' || row.status === 'armed'))
        return 'busy';
    return null;
}
const publicEntry = ({ jobId, runId, status, reason, receiptId }) => ({ jobId, runId, status: status === 'armed' ? 'claimed' : status, ...(reason ? { reason } : {}), ...(receiptId ? { receiptId } : {}) });
class TrackAutoStore {
    repo;
    ledger;
    constructor(repo, ledger) {
        this.repo = repo;
        this.ledger = ledger;
    }
    run(operation) {
        return this.repo.claimTransaction(async (tx) => {
            const state = await this.ledger.read(key) ?? { enabled: false, trackIds: [], generation: 0, entries: [] };
            // A crashed server may leave an issued claim behind. Never reissue a claim after a possible activation.
            for (const entry of state.entries) {
                if ((entry.status === 'armed' || entry.status === 'claimed') && entry.claim.deadline <= Date.now()) {
                    entry.status = entry.status === 'armed' ? 'submission_uncertain' : 'stopped';
                    if (entry.status === 'stopped')
                        entry.reason = 'claim_expired';
                    else
                        entry.receiptRevision = entry.claim.jobRevision;
                    delete entry.claim;
                    await this.ledger.write(key, state);
                }
                const job = entry.status === 'confirmed_submitted' ? jobRecord(tx, entry.jobId) : null;
                if (job && get(job, 'deletedAt') === null && string(get(job, 'url')) === entry.origin + '/'
                    && string(get(job, 'status')) === 'awaiting_review' && String(int(get(job, 'revision'))) === entry.receiptRevision)
                    await updateStatus(tx, job, 'applied');
            }
            return operation(tx, state);
        });
    }
    view() {
        return this.run(async (tx, state) => ({ enabled: state.enabled, trackIds: state.trackIds, generation: state.generation,
            tracks: availableTracks(tx), jobs: state.entries.map(entry => {
                const current = scope(tx, entry);
                const ready = entry.status === 'review_pending' && current && string(get(current.job, 'status')) === 'awaiting_review';
                const reason = ready ? waitingReason(state, entry, current.trackId) : null;
                return { ...publicEntry(entry), trackId: current?.trackId ?? null,
                    ...(ready ? { status: 'at_review' } : {}), ...(reason ? { reason } : {}) };
            }) }));
    }
    settings(enabled, trackIds, expectedGeneration) {
        return this.run(async (tx, state) => {
            if (state.generation !== expectedGeneration)
                throw new ReplayError('The Auto-submit scope changed. Refresh the lab.');
            if (trackIds.some(id => !availableTracks(tx).some(track => track.id === id)) || (enabled && !trackIds.length))
                throw new ReplayError('Select at least one fictional Job Track before enabling Auto-submit.');
            const sorted = [...trackIds].sort();
            if (state.enabled === enabled && JSON.stringify(state.trackIds) === JSON.stringify(sorted))
                return;
            state.enabled = enabled;
            state.trackIds = sorted;
            state.generation++;
            await this.ledger.write(key, state);
        });
    }
    async add(run) {
        requireLoopbackOrigin(run.origin);
        const job = submissionJob(run.jobId);
        const name = fixtureTracks[requiresFreshConsent(run.jobId) ? 1 : 0];
        const track = (await this.view()).tracks.find(track => track.name === name);
        if (!track)
            throw new ReplayError('Create the two fictional Job Tracks before preparing test applications.');
        await new JobsService(this.repo).create(fromJSON({ id: run.jobId, role: job.role, company: job.employer,
            url: run.origin + '/', ats: 'greenhouse' }));
        return this.run(async (tx, state) => {
            const stored = jobRecord(tx, run.jobId);
            set(stored, 'track', fromJSON({ id: track.id, decision: 'clear', revision: 1, reason: null }));
            validateJob(run.jobId, stored);
            await tx.saveJobs(tx.jobs);
            state.entries.push({ ...run, status: 'review_pending' });
            await this.ledger.write(key, state);
        });
    }
    retire(runIds) {
        return this.run(async (_tx, state) => {
            for (const entry of state.entries) {
                if (runIds.includes(entry.runId) && (entry.status === 'review_pending' || entry.status === 'claimed')) {
                    entry.status = 'stopped';
                    entry.reason = 'session_ended';
                    delete entry.claim;
                }
            }
            await this.ledger.write(key, state);
        });
    }
    claim(run, proof) {
        return this.run(async (tx, state) => {
            const entry = matchRun(state, run);
            if (entry.status === 'claimed')
                return { status: 'waiting', reason: 'busy' };
            if (entry.status !== 'review_pending')
                return publicEntry(entry);
            const current = scope(tx, entry);
            if (!current)
                return { status: 'waiting', reason: 'ineligible_track' };
            if (!['saved', 'awaiting_review'].includes(string(get(current.job, 'status')) ?? '') ||
                alreadySubmitted(tx, run.jobId)) {
                entry.status = 'stopped';
                entry.reason = 'duplicate';
                await this.ledger.write(key, state);
                return publicEntry(entry);
            }
            if (string(get(current.job, 'status')) === 'saved')
                await updateStatus(tx, current.job, 'awaiting_review');
            const reason = waitingReason(state, entry, current.trackId);
            if (reason)
                return { status: reason === 'fresh_consent_required' ? 'stopped' : 'waiting', reason };
            requireJobUnclaimed(tx.coordinator, run.jobId);
            const claim = { id: randomUUID(), proof, generation: state.generation,
                jobRevision: String(int(get(current.job, 'revision'))), trackId: current.trackId,
                trackRevision: current.trackRevision, deadline: Date.now() + 12_000 };
            entry.claim = claim;
            entry.status = 'claimed';
            await this.ledger.write(key, state);
            return { status: 'claimed', claimId: claim.id };
        });
    }
    activate(run, proof, portal, dispatch) {
        return this.run(async (tx, state) => {
            const entry = matchRun(state, run), claim = entry.claim;
            if (entry.status !== 'claimed' || !claim || claim.id !== portal.attempt || claim.proof !== proof)
                return { status: 'stopped', reason: 'claim_unavailable' };
            const current = scope(tx, entry);
            const authorized = state.enabled && state.generation === claim.generation && current
                && state.trackIds.includes(current.trackId) && current.trackId === claim.trackId && current.trackRevision === claim.trackRevision
                && string(get(current.job, 'status')) === 'awaiting_review' && String(int(get(current.job, 'revision'))) === claim.jobRevision
                && !requiresFreshConsent(run.jobId) && !alreadySubmitted(tx, run.jobId);
            if (!authorized) {
                entry.status = 'stopped';
                entry.reason = 'scope_changed';
                delete entry.claim;
                await this.ledger.write(key, state);
                return publicEntry(entry);
            }
            requireJobUnclaimed(tx.coordinator, run.jobId);
            claim.deadline = Math.min(claim.deadline, Date.now() + 4_000);
            entry.status = 'armed';
            entry.portal = portal;
            await this.ledger.write(key, state);
            // Serialize the final activation with policy, Track and job changes under the canonical Store lock.
            const outcome = Date.now() < claim.deadline ? await dispatch(claim.deadline).catch(() => 'uncertain') : 'changed';
            delete entry.claim;
            entry.receiptRevision = claim.jobRevision;
            if (typeof outcome === 'object') {
                this.confirm(entry, outcome.confirmation);
            }
            else if (outcome === 'changed') {
                entry.status = 'stopped';
                entry.reason = 'review_changed';
                delete entry.portal;
            }
            else {
                entry.status = 'submission_uncertain';
            }
            await this.ledger.write(key, state);
            if (typeof outcome === 'object')
                await updateStatus(tx, current.job, 'applied');
            return publicEntry(entry);
        });
    }
    confirm(entry, confirmation) {
        entry.status = 'confirmed_submitted';
        entry.receiptId = revision([entry.runId, entry.jobId, entry.portal.attempt, confirmation]).replace('sha256:', 'receipt:');
        delete entry.portal;
    }
    verify(run, evidence) {
        return this.run(async (tx, state) => {
            const entry = matchRun(state, run);
            if (entry.status !== 'submission_uncertain' || !entry.portal)
                return publicEntry(entry);
            const confirmation = await evidence(entry.portal);
            if (!confirmation)
                return publicEntry(entry);
            this.confirm(entry, confirmation);
            await this.ledger.write(key, state);
            const job = jobRecord(tx, entry.jobId);
            if (job && get(job, 'deletedAt') === null && string(get(job, 'url')) === entry.origin + '/'
                && string(get(job, 'status')) === 'awaiting_review' && String(int(get(job, 'revision'))) === entry.receiptRevision)
                await updateStatus(tx, job, 'applied');
            return publicEntry(entry);
        });
    }
}
