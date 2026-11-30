import { answerReferenceCounts } from '../contracts/workspace/answer-sessions.js';
import { answerView, fallback } from '../contracts/workspace/answers.js';
import { casefold } from '../contracts/workspace/casefold.js';
import { requireJobUnclaimed } from '../contracts/workspace/claims.js';
import { emptyObject, safeId, validateJob } from '../contracts/workspace/jobs.js';
import { copy, get, int, integer, object, same, set, string, text, truth, JobsError } from '../contracts/workspace/values.js';
import { activeApplicationRun, currentRunJobIds } from '../contracts/workspace/application-runs.js';
function records(document, field) {
    return object(get(document, field), field).entries().map(([, value]) => object(value, field));
}
function label(record, fields, defaultLabel) {
    for (const field of fields)
        if (truth(get(record, field)))
            return get(record, field);
    return text(defaultLabel);
}
function item(record, type, idField, name) {
    const result = emptyObject();
    set(result, 'type', text(type));
    set(result, 'id', get(record, idField));
    for (const field of ['revision', 'deletedAt'])
        set(result, field, get(record, field));
    return set(result, 'label', name);
}
function counts(values) {
    const result = emptyObject();
    for (const [key, value] of Object.entries(values))
        set(result, key, integer(value));
    return result;
}
function projectTrash(tx) {
    const jobs = records(tx.jobs, 'jobs'), resumes = records(tx.resumes, 'resumes');
    const sessions = new Map(tx.sessions.map(session => [string(get(session, 'applicationId')), session]));
    const claim = get(tx.coordinator, 'claim');
    const references = answerReferenceCounts(tx.answers, tx.sessions, tx.history);
    const items = [];
    for (const record of jobs) {
        if (get(record, 'deletedAt') === null)
            continue;
        const id = string(get(record, 'id')), session = sessions.get(id);
        const result = item(record, 'job', 'id', label(record, ['role', 'company'], 'Untitled job'));
        set(result, 'secondaryLabel', label(record, ['company'], ''));
        set(result, 'status', fallback(record, 'status', text('saved')));
        set(result, 'blockerCounts', counts({
            claims: BigInt(claim !== null && string(get(object(claim, 'claim'), 'jobId')) === id),
            nonterminalSessions: BigInt(session !== undefined && !['completed', 'abandoned'].includes(string(get(session, 'status')))),
        }));
        items.push(result);
    }
    for (const record of resumes) {
        if (get(record, 'deletedAt') === null)
            continue;
        const result = item(record, 'resume', 'id', label(record, ['label'], 'Untitled resume'));
        set(result, 'blockerCounts', counts({
            jobReferences: BigInt(jobs.filter(job => same(get(job, 'resumeId'), get(record, 'id'))).length),
        }));
        items.push(result);
    }
    for (const raw of records(tx.answers, 'answers')) {
        const record = answerView(raw);
        if (get(record, 'deletedAt') === null)
            continue;
        const key = string(get(record, 'key'));
        const result = item(record, 'answer', 'key', label(record, ['question'], key));
        for (const field of ['state', 'reviewStatus'])
            set(result, field, get(record, field));
        const reference = references.get(key);
        set(result, 'blockerCounts', counts({ sessions: reference?.sessions ?? 0n, history: reference?.history ?? 0n }));
        items.push(result);
    }
    items.sort((a, b) => {
        for (const field of ['type', 'label', 'id']) {
            const left = string(get(a, field)), right = string(get(b, field));
            const difference = text(field === 'label' ? casefold(left) : left)
                .compare(text(field === 'label' ? casefold(right) : right));
            if (difference)
                return difference;
        }
        return 0;
    });
    const result = set(emptyObject(), 'items', items);
    set(result, 'counts', counts(Object.fromEntries(['job', 'resume', 'answer'].map(kind => [kind, BigInt(items.filter(record => string(get(record, 'type')) === kind).length)]))));
    return set(result, 'total', integer(BigInt(items.length)));
}
export class TrashService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')) {
        this.repository = repository;
        this.now = now;
    }
    list() {
        return this.repository.claimTransaction(async (transaction) => projectTrash(transaction));
    }
    trashJob(id, expectedRevision) {
        return this.setJobDeleted(id, expectedRevision, false);
    }
    restoreJob(id, expectedRevision) {
        return this.setJobDeleted(id, expectedRevision, true);
    }
    deleteJob(id, expectedRevision) {
        safeId(id);
        return this.repository.claimTransaction(async (transaction) => {
            const jobs = object(get(transaction.jobs, 'jobs'), 'jobs.jobs');
            const value = get(jobs, id);
            const result = set(emptyObject(), 'id', text(id));
            if (value === null)
                return set(result, 'deleted', false);
            const current = object(value, 'job record');
            if (int(get(current, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            requireJobUnclaimed(transaction.coordinator, id);
            const run = activeApplicationRun(transaction.jobs);
            if (run !== null && currentRunJobIds(run).includes(id)) {
                throw new JobsError('remove job from the active application run before deleting it');
            }
            if (get(current, 'deletedAt') === null)
                throw new JobsError('job must be trashed before permanent deletion');
            const session = transaction.sessions.find(item => string(get(item, 'applicationId')) === id);
            if (session && !['completed', 'abandoned'].includes(string(get(session, 'status')))) {
                throw new JobsError('job is referenced by a nonterminal application session');
            }
            // Retain session and history evidence, including answer references.
            jobs.delete(text(id));
            set(object(get(transaction.jobs, 'metadata'), 'jobs.metadata'), 'updatedAt', text(this.now()));
            await transaction.saveJobs(transaction.jobs);
            return set(result, 'deleted', true);
        });
    }
    setJobDeleted(id, expectedRevision, restore) {
        safeId(id);
        return this.repository.transaction(async (transaction) => {
            const jobs = object(get(transaction.document, 'jobs'), 'jobs.jobs'), value = get(jobs, id);
            if (value === null)
                throw new JobsError('job does not exist');
            const current = object(value, 'job record');
            if (int(get(current, 'revision')) !== expectedRevision)
                throw new JobsError('job revision conflict');
            transaction.requireUnclaimed?.(id);
            const run = activeApplicationRun(transaction.document);
            if (!restore && run !== null && currentRunJobIds(run).includes(id)) {
                throw new JobsError('remove job from the active application run before trashing it');
            }
            const trashed = get(current, 'deletedAt') !== null;
            if (restore === !trashed)
                return current;
            if (restore) {
                await transaction.requireResume(get(current, 'resumeId'));
                if (jobs.entries().some(([key, value]) => string(key) !== id
                    && get(object(value, 'job record'), 'deletedAt') === null
                    && same(get(object(value, 'job record'), 'normalizedUrl'), get(current, 'normalizedUrl')))) {
                    throw new JobsError('active job URL already exists');
                }
            }
            const updated = copy(current);
            set(updated, 'deletedAt', restore ? null : text(this.now()));
            set(updated, 'revision', integer(expectedRevision + 1n));
            set(updated, 'updatedAt', text(this.now()));
            validateJob(id, updated);
            set(jobs, id, updated);
            set(object(get(transaction.document, 'metadata'), 'jobs.metadata'), 'updatedAt', get(updated, 'updatedAt'));
            await transaction.save(transaction.document);
            return updated;
        });
    }
}
