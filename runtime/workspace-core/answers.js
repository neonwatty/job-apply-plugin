import { randomUUID } from 'node:crypto';
import { answerIntent, answerKey, answerNames, answerPatchFields, answerRevision, answerReviews, answerStates, answerView, consentIntent, fallback, normalizeAliases, normalizeAnswerQuestion, sameAnswerScope, sensitiveAnswer, validateAnswer, validateAnswers, validateConsentIntent } from '../contracts/workspace/answers.js';
import { eligibleForGuidedUse, guidedUseAllowed, hasGuidedDecision } from '../contracts/workspace/guided-answer-use.js';
import { emptyObject } from '../contracts/workspace/jobs.js';
import { copy, get, has, int, integer, keys, object, same, set, string, text, JobsError } from '../contracts/workspace/values.js';
import { semanticLookup } from './answer-match.js';
import { previewAnswerCleanup } from './answer-cleanup.js';
export function answerProjection(record, references, detail = false, reveal = false) {
    const view = answerView(record), result = emptyObject();
    for (const key of keys(view))
        if (key !== 'guidedUseId' && key !== 'guidedUseGrant' && key !== 'guidedUseAllowed' && key !== 'value' && (key !== 'answerIntent' || reveal))
            set(result, key, get(view, key));
    if (eligibleForGuidedUse(record)) {
        set(result, 'guidedUseAllowed', guidedUseAllowed(record));
        set(result, 'guidedUseId', fallback(record, 'guidedUseId', text('legacy')));
    }
    if (answerIntent(view) !== null)
        set(result, 'hasAnswerIntent', true);
    set(result, 'hasValue', get(view, 'value') !== null);
    set(result, 'valueRedacted', sensitiveAnswer(view) && get(view, 'value') !== null);
    const count = references.get(string(get(view, 'key'))) ?? { sessions: 0n, history: 0n };
    const counts = set(set(emptyObject(), 'sessions', integer(count.sessions)), 'history', integer(count.history));
    set(result, 'referenceCounts', set(counts, 'total', integer(count.sessions + count.history)));
    if (count.trackNames?.size)
        set(result, 'trackNames', [...count.trackNames].sort().map(text));
    if (detail && (!sensitiveAnswer(view) || reveal))
        set(result, 'value', get(view, 'value'));
    return result;
}
function canonical(document, key) {
    const redirects = object(fallback(document, 'redirects', emptyObject()), 'redirects');
    return has(redirects, key) ? string(get(object(get(redirects, key), 'redirect'), 'targetKey')) : key;
}
function collision(document, candidate, key) {
    const names = answerNames(candidate), answers = object(get(document, 'answers'), 'answers');
    const scope = object(fallback(candidate, 'scope', emptyObject()), 'scope');
    for (const otherKey of keys(answers)) {
        const other = object(get(answers, otherKey), 'answer');
        if (otherKey !== key && sameAnswerScope(fallback(other, 'scope', emptyObject()), scope) && answerNames(other).some(name => names.includes(name)))
            throw new JobsError('answer question or alias collides within scope');
    }
    for (const name of names) {
        const retired = answerKey(name, scope);
        if (canonical(document, retired) !== retired && canonical(document, retired) !== key)
            throw new JobsError('answer question or alias is a retired redirect identity');
    }
}
export class AnswersService {
    repository;
    now;
    constructor(repository, now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')) {
        this.repository = repository;
        this.now = now;
    }
    cleanupPreview() {
        return this.repository.answerTransaction(async (document) => previewAnswerCleanup(validateAnswers(document)));
    }
    consentCandidates(input) {
        return this.repository.answerTransaction(async (document) => consentCandidates(validateAnswers(document), input));
    }
    consentMigrationPreview() {
        return this.repository.answerTransaction(async (document) => consentMigrationPreview(validateAnswers(document)));
    }
    semanticLookup(incoming) {
        return this.repository.answerTransaction(async (document) => semanticLookup(validateAnswers(document), incoming));
    }
    get(key, reveal = false, includeTrashed = false) {
        return this.repository.answerTransaction(async (raw, _save, references) => {
            const document = validateAnswers(raw), resolved = canonical(document, key);
            const answers = object(get(document, 'answers'), 'answers');
            if (!has(answers, resolved))
                return null;
            const record = object(get(answers, resolved), 'answer');
            if (get(record, 'deletedAt') !== null && !includeTrashed)
                return null;
            const result = answerProjection(record, references, true, reveal);
            if (key !== resolved)
                set(result, 'redirectedFrom', text(key));
            return result;
        });
    }
    find(question, scope = emptyObject()) {
        const normalized = normalizeAnswerQuestion(question);
        return this.repository.answerTransaction(async (raw, _save, references) => {
            const document = validateAnswers(raw), answers = object(get(document, 'answers'), 'answers');
            const eligible = (record) => get(record, 'deletedAt') === null
                && string(fallback(record, 'reviewStatus', text('accepted'))) === 'accepted'
                && sameAnswerScope(fallback(record, 'scope', emptyObject()), scope);
            for (const key of keys(answers)) {
                const record = object(get(answers, key), 'answer');
                if (eligible(record) && answerNames(record).includes(normalized))
                    return answerProjection(record, references, true);
            }
            const computed = answerKey(question, scope), resolved = canonical(document, computed);
            if (!has(answers, resolved))
                return null;
            const record = object(get(answers, resolved), 'answer');
            if (!eligible(record))
                return null;
            const result = answerProjection(record, references, true);
            if (computed !== resolved)
                set(result, 'redirectedFrom', text(computed));
            return result;
        });
    }
    query(options = {}) {
        const { query = '', state = null, reviewStatus = 'accepted', includeTrashed = false, trashedOnly = false, consentOnly = false, offset = 0, limit = 50 } = options;
        if (typeof query !== 'string')
            throw new JobsError('answer query must be a string');
        if (state !== null && !answerStates.has(state))
            throw new JobsError('answer state is unsupported');
        if (reviewStatus !== null && !answerReviews.has(reviewStatus))
            throw new JobsError('answer review status is unsupported');
        if (typeof includeTrashed !== 'boolean' || typeof trashedOnly !== 'boolean' || typeof consentOnly !== 'boolean')
            throw new JobsError('answer filters must be booleans');
        if (trashedOnly && !includeTrashed)
            throw new JobsError('trashed-only query requires include trashed');
        if (!Number.isSafeInteger(offset) || offset < 0)
            throw new JobsError('answer offset must be a non-negative integer');
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200)
            throw new JobsError('answer limit must be between 1 and 200');
        const needle = query.trim() ? normalizeAnswerQuestion(query) : '';
        return this.repository.answerTransaction(async (raw, _save, references) => {
            const document = validateAnswers(raw), answers = object(get(document, 'answers'), 'answers');
            const records = keys(answers).map(key => object(get(answers, key), 'answer')).filter(record => {
                const trashed = get(record, 'deletedAt') !== null;
                return (includeTrashed || !trashed) && (!trashedOnly || trashed)
                    && (!consentOnly || consentIntent(record) !== null)
                    && (state === null || string(get(record, 'state')) === state)
                    && (reviewStatus === null || string(fallback(record, 'reviewStatus', text('accepted'))) === reviewStatus)
                    && (!needle || answerNames(record).some(name => name.includes(needle)));
            });
            const compare = (a, b) => {
                const left = Array.from(a, char => char.codePointAt(0)), right = Array.from(b, char => char.codePointAt(0));
                for (let i = 0; i < Math.min(left.length, right.length); i++)
                    if (left[i] !== right[i])
                        return left[i] - right[i];
                return left.length - right.length;
            };
            records.sort((a, b) => compare(string(get(a, 'question')) ?? '', string(get(b, 'question')) ?? '') || compare(string(get(a, 'key')), string(get(b, 'key'))));
            const result = set(emptyObject(), 'items', records.slice(offset, offset + limit).map(record => answerProjection(record, references)));
            set(result, 'total', integer(BigInt(records.length)));
            set(result, 'offset', integer(BigInt(offset)));
            set(result, 'limit', integer(BigInt(limit)));
            return set(result, 'hasMore', offset + Math.min(limit, Math.max(0, records.length - offset)) < records.length);
        });
    }
    setGuidedUse(key, revision, decision, ownerConfirmed, expectedId) {
        if (!ownerConfirmed || !['allow', 'revoke'].includes(decision)) {
            throw new JobsError('guided answer use requires an explicit owner decision');
        }
        return this.repository.answerTransaction(async (raw, save, references) => {
            const document = validateAnswers(raw);
            const current = object(get(object(get(document, 'answers'), 'answers'), key), 'answer');
            if (answerRevision(current) !== revision)
                throw new JobsError('answer revision conflict');
            if (!eligibleForGuidedUse(current))
                throw new JobsError('answer is not eligible for guided reuse');
            if (!expectedId || expectedId !== string(fallback(current, 'guidedUseId', text('legacy')))) {
                throw new JobsError('answer revision conflict');
            }
            const enabled = decision === 'allow';
            if (enabled) {
                for (const [otherKey, rawAnswer] of object(get(document, 'answers'), 'answers').entries()) {
                    const other = object(rawAnswer, 'answer');
                    if (string(otherKey) !== key && guidedUseAllowed(other)
                        && same(get(other, 'fieldClass'), get(current, 'fieldClass'))) {
                        throw new JobsError('revoke the existing permission for this question first');
                    }
                }
            }
            if (guidedUseAllowed(current) === enabled)
                return answerProjection(current, references, true);
            const now = text(this.now());
            const updated = copy(current);
            const next = integer(revision + 1n);
            const grant = set(set(emptyObject(), 'source', text('user')), 'enabled', enabled);
            set(grant, 'answerRevision', next);
            set(grant, 'updatedAt', now);
            set(updated, 'guidedUseGrant', grant);
            set(updated, 'revision', next);
            set(updated, 'updatedAt', now);
            await this.save(document, updated, key, save);
            return answerProjection(updated, references, true);
        });
    }
    update(key, value, revision, rememberSensitive = false, review = null) {
        const patch = object(value, 'answer patch');
        if ((!patch.size && review === null) || keys(patch).some(field => !answerPatchFields.has(field)))
            throw new JobsError('answer patch contains unsupported fields');
        if (!key)
            throw new JobsError('answer key must be a non-empty string');
        return this.repository.answerTransaction(async (raw, save, references) => {
            const document = validateAnswers(raw), answers = object(get(document, 'answers'), 'answers');
            if (!has(answers, key))
                throw new JobsError('answer does not exist');
            const current = object(get(answers, key), 'answer');
            if (get(current, 'deletedAt') !== null)
                throw new JobsError('answer does not exist');
            if (answerRevision(current) !== revision)
                throw new JobsError('answer revision conflict');
            if (review !== null && string(fallback(current, 'reviewStatus', text('accepted'))) !== 'pending')
                throw new JobsError('only pending answers can be reviewed');
            const updated = copy(current), now = text(this.now());
            for (const field of keys(patch))
                set(updated, field, get(patch, field));
            set(updated, 'aliases', normalizeAliases(fallback(updated, 'aliases', [])));
            const state = string(get(updated, 'state'));
            set(updated, 'sensitivity', fallback(updated, 'sensitivity', text(state === 'sensitive' ? 'high' : 'none')));
            const changed = !same(get(updated, 'value'), get(current, 'value')) || !string(get(current, 'rememberedWithConsentAt'));
            if (get(updated, 'value') !== null && sensitiveAnswer(updated)) {
                if (changed && !rememberSensitive)
                    throw new JobsError('sensitive answer value requires explicit remember consent');
                if (changed)
                    set(updated, 'rememberedWithConsentAt', now);
            }
            else
                updated.delete(text('rememberedWithConsentAt'));
            set(updated, 'revision', integer(revision + 1n));
            set(updated, 'createdAt', get(current, 'createdAt') ?? get(current, 'updatedAt') ?? now);
            set(updated, 'updatedAt', now);
            set(updated, 'deletedAt', null);
            set(updated, 'confirmedAt', state === 'confirmed' ? (state !== string(get(current, 'state')) || !same(get(updated, 'value'), get(current, 'value')) ? now : get(current, 'confirmedAt') ?? now) : null);
            if (review !== null) {
                set(updated, 'reviewStatus', text(review));
                set(updated, 'reviewedAt', now);
            }
            await this.save(document, updated, key, save);
            return answerProjection(updated, references, true);
        });
    }
    put(value, rememberSensitive = false, revision = null) {
        const incoming = object(value, 'answer'), scope = object(fallback(incoming, 'scope', emptyObject()), 'answer scope');
        if (has(incoming, 'guidedUseId') || has(incoming, 'guidedUseGrant') || has(incoming, 'guidedUseAllowed')) {
            throw new JobsError('set guided use separately from saving an answer');
        }
        const question = string(get(incoming, 'question'));
        if (get(incoming, 'key') !== null && string(get(incoming, 'key')) === null)
            throw new JobsError('answer key must be a non-empty string');
        const key = string(get(incoming, 'key')) ?? (question === null ? null : answerKey(question, scope));
        if (!key || !key.trim())
            throw new JobsError('answer requires a question or explicit key');
        if (string(get(incoming, 'state')) === 'confirmed' && get(incoming, 'value') === null) {
            throw new JobsError('confirmed answers require a value');
        }
        return this.repository.answerTransaction(async (raw, save, references) => {
            const document = validateAnswers(raw), answers = object(get(document, 'answers'), 'answers');
            if (canonical(document, key) !== key)
                throw new JobsError('answer key was merged and cannot be resurrected');
            const current = has(answers, key) ? object(get(answers, key), 'answer') : null;
            if (current && get(current, 'deletedAt') !== null)
                throw new JobsError('answer is trashed');
            if (current && (revision === null || revision < 1n))
                throw new JobsError('existing answer put requires expected revision');
            if (current && answerRevision(current) !== revision)
                throw new JobsError('answer revision conflict');
            const requestedReview = string(fallback(incoming, 'reviewStatus', text('accepted')));
            if (!answerReviews.has(requestedReview))
                throw new JobsError('answer review status is unsupported');
            if (!current && requestedReview !== 'accepted')
                throw new JobsError('new answers created through put must have accepted review status');
            const now = text(this.now()), updated = current ? copy(current) : emptyObject();
            for (const field of ['question', 'value', 'state'])
                set(updated, field, get(incoming, field));
            set(updated, 'key', text(key));
            set(updated, 'scope', scope);
            set(updated, 'source', fallback(incoming, 'source', text('user')));
            set(updated, 'aliases', normalizeAliases(fallback(incoming, 'aliases', [])));
            set(updated, 'fieldClass', fallback(incoming, 'fieldClass', current ? fallback(current, 'fieldClass', text('general')) : text('general')));
            if (has(incoming, 'consentIntent'))
                set(updated, 'consentIntent', get(incoming, 'consentIntent'));
            if (has(incoming, 'answerIntent'))
                set(updated, 'answerIntent', get(incoming, 'answerIntent'));
            set(updated, 'sensitivity', fallback(incoming, 'sensitivity', text(string(get(updated, 'state')) === 'sensitive' ? 'high' : 'none')));
            set(updated, 'reviewStatus', current ? fallback(current, 'reviewStatus', text('accepted')) : text(requestedReview));
            set(updated, 'createdAt', current ? get(current, 'createdAt') ?? now : now);
            set(updated, 'updatedAt', now);
            set(updated, 'deletedAt', null);
            set(updated, 'revision', integer(current ? answerRevision(current) + 1n : 1n));
            set(updated, 'observationCount', current ? fallback(current, 'observationCount', integer(0n)) : fallback(incoming, 'observationCount', integer(0n)));
            if (!current)
                for (const field of ['observedAt', 'lastObservedAt', 'reviewedAt'])
                    if (has(incoming, field))
                        set(updated, field, get(incoming, field));
            set(updated, 'confirmedAt', string(get(updated, 'state')) === 'confirmed' ? get(incoming, 'confirmedAt') ?? now : get(incoming, 'confirmedAt'));
            if (get(updated, 'value') !== null && sensitiveAnswer(updated)) {
                if (!rememberSensitive)
                    throw new JobsError('sensitive answer value requires explicit remember consent');
                set(updated, 'rememberedWithConsentAt', now);
            }
            else
                updated.delete(text('rememberedWithConsentAt'));
            await this.save(document, updated, key, save);
            return answerProjection(updated, references, true);
        });
    }
    observe(value) {
        const incoming = object(value, 'observed answer'), question = string(get(incoming, 'question'));
        const scope = object(fallback(incoming, 'scope', emptyObject()), 'observed answer scope');
        if (question === null)
            throw new JobsError('observed answer requires question and object scope');
        const state = string(fallback(incoming, 'state', text(get(incoming, 'value') === null ? 'missing' : 'inferred')));
        if (!['missing', 'inferred'].includes(state))
            throw new JobsError('observed answer state must be missing or inferred');
        if (get(incoming, 'value') !== null && string(fallback(incoming, 'sensitivity', text('none'))) !== 'none')
            throw new JobsError('sensitive observed values require review and fresh remember consent');
        const normalized = normalizeAnswerQuestion(question);
        return this.repository.answerTransaction(async (raw, save, references) => {
            const document = validateAnswers(raw), answers = object(get(document, 'answers'), 'answers');
            const key = keys(answers).find(key => {
                const record = object(get(answers, key), 'answer');
                return sameAnswerScope(fallback(record, 'scope', emptyObject()), scope) && answerNames(record).includes(normalized);
            }) ?? canonical(document, answerKey(question, scope));
            const current = has(answers, key) ? object(get(answers, key), 'answer') : null;
            if (current && !sameAnswerScope(fallback(current, 'scope', emptyObject()), scope))
                throw new JobsError('observed answer derived key is occupied by a different scope');
            if (current && get(current, 'deletedAt') !== null)
                throw new JobsError('observed answer is trashed');
            const now = text(this.now()), updated = current ? copy(current) : emptyObject();
            if (!current) {
                for (const [field, item] of [['key', text(key)], ['question', text(question)], ['aliases', []], ['value', get(incoming, 'value')], ['state', text(state)], ['source', fallback(incoming, 'source', text('agent'))], ['scope', scope], ['fieldClass', fallback(incoming, 'fieldClass', text('general'))], ['sensitivity', fallback(incoming, 'sensitivity', text('none'))], ['reviewStatus', text('pending')], ['confirmedAt', null], ['createdAt', now], ['deletedAt', null]])
                    set(updated, field, item);
            }
            set(updated, 'reviewStatus', fallback(updated, 'reviewStatus', text('accepted')));
            set(updated, 'lastObservedAt', now);
            set(updated, 'observedAt', get(updated, 'observedAt') ?? now);
            set(updated, 'observationCount', integer((current ? int(fallback(current, 'observationCount', integer(0n))) : 0n) + 1n));
            set(updated, 'revision', integer(current ? answerRevision(current) + 1n : 1n));
            set(updated, 'updatedAt', now);
            // A repeated observation changes only counters and timestamps. Preserve
            // the current owner decision without making stale field requests valid.
            if (current && hasGuidedDecision(current)) {
                const grant = copy(object(get(current, 'guidedUseGrant'), 'guided use grant'));
                set(updated, 'guidedUseGrant', set(grant, 'answerRevision', get(updated, 'revision')));
            }
            await this.save(document, updated, key, save);
            return answerProjection(updated, references, true);
        });
    }
    async save(document, record, key, save) {
        // Only pre-upgrade records can have a legacy identity. Even a same-key
        // replacement created in the same second has a fresh identity.
        if (eligibleForGuidedUse(record) && !has(record, 'guidedUseId'))
            set(record, 'guidedUseId', text(randomUUID()));
        const grant = get(record, 'guidedUseGrant');
        if (grant !== null && int(get(object(grant, 'guided use grant'), 'answerRevision')) !== answerRevision(record)) {
            record.delete(text('guidedUseGrant'));
        }
        validateAnswer(key, record);
        collision(document, record, key);
        const answers = set(copy(object(get(document, 'answers'), 'answers')), key, record);
        const metadata = set(copy(object(get(document, 'metadata'), 'metadata')), 'updatedAt', get(record, 'updatedAt'));
        await save(set(set(copy(document), 'answers', answers), 'metadata', metadata));
    }
}
function hasConsentDecision(record) {
    const value = get(record, 'value');
    const written = string(value);
    return value !== null && (written === null || written.trim().length > 0);
}
/** Suggestions only: the visible notice and current-form approval still decide use. */
function consentCandidates(document, input) {
    const request = object(input, 'consent candidate request');
    if (request.size !== 2 || !has(request, 'consentIntent') || !has(request, 'scope')) {
        throw new JobsError('consent candidate request is invalid');
    }
    const intent = validateConsentIntent(get(request, 'consentIntent'));
    const scope = object(get(request, 'scope'), 'consent candidate scope');
    const answers = object(get(document, 'answers'), 'answers');
    const candidates = [];
    for (const key of keys(answers)) {
        const record = object(get(answers, key), 'answer');
        const savedIntent = consentIntent(record);
        if (savedIntent === null || !same(savedIntent, intent) || get(record, 'deletedAt') !== null
            || string(fallback(record, 'reviewStatus', text('accepted'))) !== 'accepted'
            || !hasConsentDecision(record) || !['confirmed', 'sensitive'].includes(string(get(record, 'state')) ?? ''))
            continue;
        const savedScope = object(fallback(record, 'scope', emptyObject()), 'consent candidate scope');
        const exact = sameAnswerScope(savedScope, scope);
        if (!exact && savedScope.size !== 0)
            continue;
        const candidate = emptyObject();
        for (const field of ['key', 'revision', 'question', 'scope', 'fieldClass', 'sensitivity', 'source', 'consentIntent']) {
            if (has(record, field))
                set(candidate, field, get(record, field));
        }
        set(candidate, 'scopeMatch', text(exact ? 'exact' : 'general'));
        set(candidate, 'decisionRedacted', true);
        candidates.push(candidate);
    }
    candidates.sort((a, b) => {
        const rank = (item) => string(get(item, 'scopeMatch')) === 'exact' ? 0 : 1;
        return rank(a) - rank(b) || string(get(a, 'key')).localeCompare(string(get(b, 'key')));
    });
    const result = emptyObject();
    set(result, 'candidates', candidates);
    set(result, 'mutated', false);
    return set(result, 'currentFormApprovalRequired', true);
}
/** Reviewable migration suggestions; no answer is tagged or modified here. */
function consentMigrationPreview(document) {
    const suggestions = [], pending = [];
    const known = {
        demographic_consent: { kind: 'opt_in', purpose: 'demographic_data_processing' },
        sms_consent: { kind: 'opt_in', purpose: 'recruiting_sms' },
    };
    const answers = object(get(document, 'answers'), 'answers');
    for (const key of keys(answers)) {
        const record = object(get(answers, key), 'answer');
        const fieldClass = string(get(record, 'fieldClass')) ?? '';
        if (get(record, 'deletedAt') !== null || consentIntent(record) !== null || !Object.hasOwn(known, fieldClass))
            continue;
        const review = string(fallback(record, 'reviewStatus', text('accepted')));
        const item = emptyObject();
        for (const field of ['key', 'revision', 'question', 'scope', 'fieldClass', 'sensitivity']) {
            if (has(record, field))
                set(item, field, get(record, field));
        }
        if (review === 'accepted' && hasConsentDecision(record)) {
            const suggested = emptyObject();
            set(suggested, 'kind', text(known[fieldClass].kind));
            set(suggested, 'purpose', text(known[fieldClass].purpose));
            set(item, 'suggestedIntent', suggested);
            set(item, 'requiresOwnerReview', true);
            set(item, 'requiresRetentionConsent', string(get(record, 'state')) !== 'sensitive'
                || string(get(record, 'sensitivity')) !== 'high'
                || !string(get(record, 'rememberedWithConsentAt')));
            suggestions.push(item);
        }
        else if (review === 'pending')
            pending.push(item);
    }
    const result = emptyObject();
    set(result, 'suggestions', suggestions);
    set(result, 'pendingObservations', pending);
    return set(result, 'mutated', false);
}
