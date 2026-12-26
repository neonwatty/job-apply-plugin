import { answerRevision, fallback, sameAnswerScope } from './answers.js';
import { fromJSON, get, int, keys, object, string, text } from './values.js';
// Match complete questions. In particular, "without sponsorship", time-limited
// eligibility, compound questions and requests for attestations must not match.
function wording(question) {
    return question.trim().toLowerCase().replace(/\s+/gu, ' ').replace(/\?$/u, '');
}
function purpose(question, company) {
    const phrase = wording(question);
    if (/^are you (legally )?authorized to work in (the )?(united states( of america)?|u\.?s\.?a?\.?)$/u.test(phrase)) {
        return 'authorization';
    }
    const prefix = 'will you now or in the future require ';
    if (phrase.startsWith(prefix)) {
        const rest = phrase.slice(prefix.length);
        if (/^(employer )?(immigration |visa )?sponsorship( for employment visa status)?$/u.test(rest)) {
            return 'sponsorship';
        }
        if (company?.trim() && rest === wording(company) + ' to sponsor an immigration case in order to employ you') {
            return 'sponsorship';
        }
    }
    return null;
}
export function eligibleForGuidedUse(answer) {
    const question = string(get(answer, 'question'));
    const value = get(answer, 'value');
    const kind = question && purpose(question);
    return Boolean(kind) && kind === string(get(answer, 'fieldClass'))
        && get(answer, 'deletedAt') === null && string(get(answer, 'state')) === 'confirmed'
        && string(fallback(answer, 'reviewStatus', text('accepted'))) === 'accepted'
        && string(get(answer, 'sensitivity')) === 'high' && !!string(get(answer, 'confirmedAt'))
        && !!string(get(answer, 'rememberedWithConsentAt'))
        && (typeof value === 'boolean' || /^(yes|no|true|false)$/iu.test(string(value) ?? ''))
        && get(answer, 'consentIntent') === null && get(answer, 'answerIntent') === null
        && sameAnswerScope(get(answer, 'scope'), fromJSON({ country: 'US' }));
}
export function hasGuidedDecision(answer) {
    if (!eligibleForGuidedUse(answer))
        return false;
    const raw = get(answer, 'guidedUseGrant');
    if (raw === null)
        return false;
    const grant = object(raw, 'guided use grant');
    return grant.size === 4 && string(get(grant, 'source')) === 'user'
        && typeof get(grant, 'enabled') === 'boolean' && !!string(get(grant, 'updatedAt'))
        && int(get(grant, 'answerRevision')) === answerRevision(answer);
}
export function guidedUseAllowed(answer) {
    return hasGuidedDecision(answer)
        && get(object(get(answer, 'guidedUseGrant'), 'guided use grant'), 'enabled') === true;
}
export function matchesGuidedUse(answer, request, job) {
    const fields = ['guidedUseId', 'answerRevision', 'attemptRevision', 'scope', 'fieldClass', 'sensitivity', 'question', 'formApproved'];
    const question = string(get(request, 'question'));
    const company = string(get(job, 'company'));
    return request.size === fields.length && keys(request).every(key => fields.includes(key))
        && get(request, 'formApproved') === true && guidedUseAllowed(answer)
        && !!string(get(answer, 'guidedUseId')) && string(get(request, 'guidedUseId')) === string(get(answer, 'guidedUseId'))
        && int(get(request, 'answerRevision')) === answerRevision(answer)
        && int(get(request, 'attemptRevision')) === int(get(job, 'revision'))
        && sameAnswerScope(get(answer, 'scope'), get(request, 'scope'))
        && string(get(request, 'sensitivity')) === 'high'
        && string(get(request, 'fieldClass')) === string(get(answer, 'fieldClass'))
        && !!question && !!company && purpose(question, company) === string(get(answer, 'fieldClass'));
}
