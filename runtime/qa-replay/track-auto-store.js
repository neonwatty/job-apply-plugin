import { randomUUID } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { canonicalJson } from '../contracts/workspace/canonical-json.js';
import { emptyObject, validateJob } from '../contracts/workspace/jobs.js';
import { fromJSON, get, int, integer, keys, object, set, string, text } from '../contracts/workspace/values.js';
import { initializeJobsFixture, NativeJobsRepository } from '../store/native-jobs.js';
import { NativeLiveSubmissionLedger } from '../store/native-live-submission-ledger.js';
import { getTrackState, JobTracksService } from '../workspace-core/job-tracks.js';
import { JobsService } from '../workspace-core/jobs.js';
import { fixtureTrackPolicyKey as key, hasUnresolvedFixtureAutoSend } from '../workspace-core/fixture-auto-send-hold.js';
import { readJson, ReplayError } from './contracts.js';
import { requireLoopbackOrigin, requirePrivateDirectory, revision, submissionLockProvider } from './submission-boundary.js';
import { hasManualSubmission, manualSubmissionState, requireNoManualSubmission } from './submission-batch-store.js';
import { boundTrackStore } from './track-auto-binding.js';
import { submissionJob } from './submission-jobs.js';
const nowText = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const fixtureTracks = ['Fictional Engineering', 'Fictional Field Engineering'];
export class TrackManualConflict extends ReplayError {
    reason;
    constructor(reason = 'track_application_exists') {
        super(reason === 'track_application_exists' ? 'A selected job already has a Track Auto-submit application.'
            : 'A selected job already has a manual submission or an unresolved manual send.');
        this.reason = reason;
    }
}
export function requiresFreshConsent(jobId) {
    return jobId === 'sample-forward-deployed-engineer';
}
async function exists(path) {
    return lstat(path).then(() => true, error => {
        if (error.code === 'ENOENT')
            return false;
        throw error;
    });
}
export async function findTrackAutoStore(lab) {
    const bound = await boundTrackStore(lab);
    return bound || await exists(join(lab, 'track-auto-store')) ? openFixtureStore(lab, bound, false) : null;
}
export async function openTrackAutoStore(lab, initialize = false) {
    return openFixtureStore(lab, await boundTrackStore(lab), initialize);
}
async function openFixtureStore(lab, bound, initialize) {
    const root = bound ?? join(lab, 'track-auto-store');
    const repository = new NativeJobsRepository(root, await submissionLockProvider());
    const ledger = new NativeLiveSubmissionLedger(root);
    if (!bound && initialize && !await exists(root)) {
        await initializeJobsFixture(root);
        const service = new JobTracksService(repository);
        for (const name of fixtureTracks)
            await service.create(fromJSON({ name }));
    }
    await requirePrivateDirectory(root);
    return new TrackAutoStore(repository, ledger, join(lab, 'lab-session.json'), Boolean(bound));
}
function availableTracks(tx) {
    const tracks = object(get(getTrackState(tx.jobs), 'tracks'), 'job tracks');
    return tracks.entries().flatMap(([id, value]) => {
        const track = object(value, 'job track');
        return get(track, 'enabled') === true ? [{ id: string(id), name: string(get(track, 'name')) }] : [];
    }).sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
}
function trackSettings(tx, state) {
    const tracks = availableTracks(tx);
    return { enabled: state.enabled, trackIds: state.trackIds.filter(id => tracks.some(track => track.id === id)),
        generation: state.generation, tracks };
}
function jobRecord(tx, id) {
    const raw = get(object(get(tx.jobs, 'jobs'), 'jobs'), id);
    return raw === null ? null : object(raw, 'fictional job');
}
function stageStatus(tx, job, status) {
    set(job, 'status', text(status));
    set(job, 'revision', integer(int(get(job, 'revision')) + 1n));
    set(job, 'updatedAt', text(nowText()));
    set(object(get(tx.jobs, 'metadata'), 'jobs metadata'), 'updatedAt', get(job, 'updatedAt'));
    validateJob(string(get(job, 'id')), job);
}
async function updateStatus(tx, job, status) {
    stageStatus(tx, job, status);
    await tx.saveJobs(tx.jobs);
}
// The normal editor serializes absent optional inputs as empty strings or null.
function receiptAuthority(job) {
    const binding = emptyObject();
    const blankInputs = ['location', 'workplaceType', 'employmentType', 'compensation', 'description']
        .filter(field => get(job, field) === null || string(get(job, field)) === '');
    if (get(job, 'resumeId') === null)
        blankInputs.push('resumeId');
    const safeEdits = ['notes', 'priority', ...blankInputs];
    for (const field of keys(job)) {
        if (['revision', 'updatedAt', ...safeEdits].includes(field))
            continue;
        const value = get(job, field);
        if (field === 'provenance' && value !== null) {
            const source = object(value, 'job provenance'), material = emptyObject();
            for (const key of keys(source))
                if (!safeEdits.some(field => key === '/' + field))
                    set(material, key, get(source, key));
            set(binding, field, material);
        }
        else
            set(binding, field, value);
    }
    return revision(canonicalJson(binding));
}
async function applyReceipt(tx, entry) {
    const job = jobRecord(tx, entry.jobId);
    if (job && get(job, 'deletedAt') === null && string(get(job, 'url')) === entry.origin + '/'
        && string(get(job, 'status')) === 'awaiting_review'
        && (entry.receiptAuthority ? receiptAuthority(job) === entry.receiptAuthority
            : String(int(get(job, 'revision'))) === entry.receiptRevision))
        await updateStatus(tx, job, 'applied');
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
function waitingReason(state, entry, trackId, unresolved) {
    if (!state.enabled)
        return 'auto_off';
    if (!state.trackIds.includes(trackId))
        return 'unselected_track';
    if (requiresFreshConsent(entry.jobId))
        return 'fresh_consent_required';
    if (unresolved)
        return 'verify_previous';
    if (state.entries.some(row => row.status === 'claimed'))
        return 'busy';
    return null;
}
const neverSent = (entry, published) => !published.has(entry.runId) && (entry.status === 'review_pending'
    || (entry.status === 'stopped' && ['session_ended', 'claim_expired', 'activation_expired', 'scope_changed', 'review_changed'].includes(entry.reason ?? '')));
function manualWait(status) {
    if (status === 'in_progress')
        return 'manual_in_progress';
    if (status === 'submission_uncertain')
        return 'verify_manual_submission';
    return null;
}
const publicEntry = ({ jobId, runId, status, reason, receiptId }) => ({ jobId, runId, status: status === 'armed' ? 'claimed' : status, ...(reason ? { reason } : {}), ...(receiptId ? { receiptId } : {}) });
class TrackAutoStore {
    repo;
    ledger;
    sessionPath;
    isBound;
    constructor(repo, ledger, sessionPath, isBound) {
        this.repo = repo;
        this.ledger = ledger;
        this.sessionPath = sessionPath;
        this.isBound = isBound;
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
                if (entry.status === 'confirmed_submitted')
                    await applyReceipt(tx, entry);
            }
            return operation(tx, state);
        });
    }
    view() {
        return this.run(async (tx, state) => {
            const unresolved = await hasUnresolvedFixtureAutoSend(this.ledger, state);
            const jobs = await Promise.all(state.entries.map(async (entry) => {
                const current = scope(tx, entry);
                const ready = entry.status === 'review_pending' && current && string(get(current.job, 'status')) === 'awaiting_review';
                const reason = ready ? waitingReason(state, entry, current.trackId, unresolved) ?? manualWait(await this.manualStatus(state, entry.jobId)) : null;
                return { ...publicEntry(entry), trackId: current?.trackId ?? null,
                    ...(ready ? { status: 'at_review' } : {}), ...(reason ? { reason } : {}) };
            }));
            return { ...trackSettings(tx, state), jobs };
        });
    }
    readSettings() {
        return this.run(async (tx, state) => trackSettings(tx, state));
    }
    status(run) {
        return this.run(async (_tx, state) => publicEntry(matchRun(state, run)));
    }
    async manualStatus(state, jobId) {
        const attempt = state.manualAttempts?.find(item => item.jobId === jobId);
        if (attempt?.receiptId)
            return 'confirmed_submitted';
        const batch = await manualSubmissionState(dirname(this.sessionPath), [jobId]);
        return attempt && batch !== 'confirmed_submitted' ? 'submission_uncertain' : batch;
    }
    settings(enabled, trackIds, expectedGeneration) {
        return this.run(async (tx, state) => {
            if (state.generation !== expectedGeneration)
                throw new ReplayError('The Auto-submit scope changed. Refresh the lab.');
            const available = new Set(availableTracks(tx).map(track => track.id));
            const sorted = trackIds.filter(id => available.has(id)).sort();
            if (enabled && (!sorted.length || trackIds.some(id => !available.has(id) && !state.trackIds.includes(id))))
                throw new ReplayError('Select at least one fictional Job Track before enabling Auto-submit.');
            if (state.enabled === enabled && JSON.stringify(state.trackIds) === JSON.stringify(sorted))
                return trackSettings(tx, state);
            state.enabled = enabled;
            state.trackIds = sorted;
            state.generation++;
            await this.ledger.write(key, state);
            return trackSettings(tx, state);
        });
    }
    async requireTrackScopeFor(state, jobIds) {
        if (state.manualAttempts?.some(attempt => jobIds.includes(attempt.jobId)))
            throw new TrackManualConflict('manual_application_exists');
        await requireNoManualSubmission(dirname(this.sessionPath), jobIds);
    }
    requireTrackScope(jobIds) {
        return this.run(async (_tx, state) => this.requireTrackScopeFor(state, jobIds));
    }
    prepare(runs, published, publish) {
        return this.run(async (tx, state) => {
            await this.requireTrackScopeFor(state, runs.map(run => run.jobId));
            // Reuse canonical job validation and provenance while staging the entire selection under one Store lock.
            const jobs = new JobsService({ transaction: operation => operation({
                    document: tx.jobs, profile: tx.profile, resumes: tx.resumes, claimedJobId: null,
                    requireUnclaimed: id => requireJobUnclaimed(tx.coordinator, id),
                    requireResume: async (id) => { if (id !== null)
                        throw new ReplayError('Unexpected résumé on a fictional job.'); },
                    save: async () => { },
                }) });
            const tracks = availableTracks(tx);
            for (const run of runs) {
                requireLoopbackOrigin(run.origin);
                const fictional = submissionJob(run.jobId);
                const earlier = state.entries.filter(entry => entry.jobId === run.jobId);
                if (alreadySubmitted(tx, run.jobId) || earlier.some(entry => !neverSent(entry, published)))
                    throw new ReplayError('A selected job already has a Track Auto-submit run.');
                requireJobUnclaimed(tx.coordinator, run.jobId);
                const stored = jobRecord(tx, run.jobId);
                const url = run.origin + '/';
                if (stored) {
                    if (get(stored, 'deletedAt') !== null || !['saved', 'awaiting_review'].includes(string(get(stored, 'status')) ?? '')
                        || string(get(stored, 'ats')) !== 'greenhouse' || string(get(stored, 'role')) !== fictional.role
                        || string(get(stored, 'company')) !== fictional.employer
                        || !earlier.some(entry => string(get(stored, 'url')) === entry.origin + '/'))
                        throw new ReplayError('A selected job already has a different canonical record.');
                    // Keep the existing job and Track membership while replacing its retired loopback destination.
                    const updated = await jobs.update(run.jobId, fromJSON({ url }), int(get(stored, 'revision')));
                    if (string(get(updated, 'status')) === 'awaiting_review')
                        stageStatus(tx, updated, 'saved');
                }
                else {
                    const name = fixtureTracks[requiresFreshConsent(run.jobId) ? 1 : 0];
                    const track = tracks.find(track => track.name === name);
                    if (!track)
                        throw new ReplayError('Enable the fictional Job Tracks before preparing test applications.');
                    const job = await jobs.create(fromJSON({ id: run.jobId, role: fictional.role, company: fictional.employer, url, ats: 'greenhouse' }));
                    set(job, 'track', fromJSON({ id: track.id, decision: 'clear', revision: 1, reason: null }));
                    validateJob(run.jobId, job);
                }
                for (const entry of earlier)
                    if (entry.status === 'review_pending') {
                        entry.status = 'stopped';
                        entry.reason = 'session_ended';
                    }
            }
            state.entries.push(...runs.map(run => ({ ...run, status: 'review_pending' })));
            // Keep run identities before writing canonical jobs. An interrupted publication stays ineligible
            // and the exact unsent job can be prepared again, even if its canonical URL was already saved.
            await this.ledger.write(key, state);
            await tx.saveJobs(tx.jobs);
            await publish();
        });
    }
    withManualScope(jobIds, operation, runId) {
        return this.manualAction(jobIds, operation, runId);
    }
    activateManual(ref, operation) {
        return this.manualAction([ref.jobId], operation, ref.runId, ref);
    }
    manualAction(jobIds, operation, runId, ref) {
        return this.run(async (_tx, state) => {
            const session = await exists(this.sessionPath) ? await readJson(this.sessionPath, 'The Track lab session is unavailable.') : null;
            const activeRuns = new Set(session?.trackAuto ? session.runs.map(run => run.runId) : []);
            if (state.entries.some(entry => jobIds.includes(entry.jobId)
                && (activeRuns.has(entry.runId) || entry.status === 'armed' || entry.status === 'claimed'
                    || entry.status === 'submission_uncertain' || entry.status === 'confirmed_submitted')))
                throw new TrackManualConflict();
            if (this.isBound) {
                if (state.manualAttempts?.some(attempt => jobIds.includes(attempt.jobId))
                    || await hasManualSubmission(dirname(this.sessionPath), jobIds, runId))
                    throw new TrackManualConflict('manual_application_exists');
                if (ref) {
                    // Reserve before the portal call. A crash leaves a same-job hold until exact evidence arrives.
                    (state.manualAttempts ??= []).push(ref);
                    await this.ledger.write(key, state);
                }
            }
            return operation();
        });
    }
    hasManualAttempt(ref) {
        return this.run(async (_tx, state) => Boolean(state.manualAttempts?.some(item => item.jobId === ref.jobId && item.runId === ref.runId && item.claimId === ref.claimId)));
    }
    releaseDeniedManualAttempt(ref) {
        return this.run(async (_tx, state) => {
            const attempts = state.manualAttempts ?? [];
            const index = attempts.findIndex(item => item.jobId === ref.jobId && item.runId === ref.runId && item.claimId === ref.claimId);
            if (index < 0)
                return;
            if (attempts[index].receiptId)
                throw new ReplayError('The fictional manual receipt is already confirmed.');
            attempts.splice(index, 1);
            await this.ledger.write(key, state);
        });
    }
    recordManualOutcome(ref) {
        return this.run(async (_tx, state) => {
            const attempts = state.manualAttempts ??= [];
            const recorded = attempts.find(item => item.jobId === ref.jobId && item.runId === ref.runId && item.claimId === ref.claimId);
            if (recorded) {
                if (!ref.receiptId || recorded.receiptId === ref.receiptId)
                    return;
                if (recorded.receiptId)
                    throw new ReplayError('The fictional manual receipt changed.');
                recorded.receiptId = ref.receiptId;
            }
            else
                attempts.push(ref);
            await this.ledger.write(key, state);
        });
    }
    retire(runIds) {
        return this.run(async (_tx, state) => {
            const retiring = state.entries.filter(entry => runIds.includes(entry.runId));
            if (retiring.some(entry => entry.status === 'armed' || entry.status === 'submission_uncertain'))
                throw new ReplayError('Verify submission status before ending the lab session.');
            for (const entry of retiring) {
                if (entry.status === 'review_pending' || entry.status === 'claimed') {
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
            const session = await readJson(this.sessionPath, 'The fictional application is unpublished.');
            if (session.trackAuto !== true || !session.runs?.some(item => item.runId === run.runId && item.jobId === run.jobId && item.url === run.origin))
                throw new ReplayError('The fictional application is unpublished.');
            const current = scope(tx, entry);
            if (!current)
                return { status: 'waiting', reason: 'ineligible_track' };
            const manual = await this.manualStatus(state, run.jobId);
            if (!['saved', 'awaiting_review'].includes(string(get(current.job, 'status')) ?? '') ||
                alreadySubmitted(tx, run.jobId) || manual === 'confirmed_submitted') {
                entry.status = 'stopped';
                entry.reason = 'duplicate';
                await this.ledger.write(key, state);
                return publicEntry(entry);
            }
            if (string(get(current.job, 'status')) === 'saved')
                await updateStatus(tx, current.job, 'awaiting_review');
            const reason = waitingReason(state, entry, current.trackId, await hasUnresolvedFixtureAutoSend(this.ledger, state)) ?? manualWait(manual);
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
            const manual = authorized ? await this.manualStatus(state, run.jobId) : null;
            if (!authorized || manual === 'confirmed_submitted') {
                entry.status = 'stopped';
                entry.reason = 'scope_changed';
                delete entry.claim;
                await this.ledger.write(key, state);
                return publicEntry(entry);
            }
            const waiting = await hasUnresolvedFixtureAutoSend(this.ledger, state) ? 'verify_previous' : manualWait(manual);
            if (waiting) {
                entry.status = 'review_pending';
                delete entry.claim;
                await this.ledger.write(key, state);
                return { status: 'waiting', reason: waiting };
            }
            requireJobUnclaimed(tx.coordinator, run.jobId);
            claim.deadline = Math.min(claim.deadline, Date.now() + 4_000);
            entry.status = 'armed';
            entry.portal = portal;
            entry.receiptAuthority = receiptAuthority(current.job);
            await this.ledger.write(key, state);
            // Serialize the final activation with policy, Track and job changes under the canonical Store lock.
            const outcome = Date.now() < claim.deadline ? await dispatch(claim.deadline).catch(() => 'uncertain') : 'expired';
            delete entry.claim;
            if (outcome !== 'changed' && outcome !== 'expired')
                entry.receiptRevision = claim.jobRevision;
            if (typeof outcome === 'object') {
                this.confirm(entry, outcome.confirmation);
            }
            else if (outcome === 'changed' || outcome === 'expired') {
                entry.status = 'stopped';
                entry.reason = outcome === 'expired' ? 'activation_expired' : 'review_changed';
                delete entry.portal;
                delete entry.receiptAuthority;
            }
            else {
                entry.status = 'submission_uncertain';
            }
            await this.ledger.write(key, state);
            if (typeof outcome === 'object')
                await applyReceipt(tx, entry);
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
            await applyReceipt(tx, entry);
            return publicEntry(entry);
        });
    }
}
