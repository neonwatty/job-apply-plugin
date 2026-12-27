import { answerRevision, fallback, sameAnswerScope, sensitiveAnswer } from './answers.js';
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
// The caller checks the live Campaign grant. Compare the complete visible text here,
// preserving quantities and negations that a semantic search can lose.
export function matchesCampaignUse(answer, observed, job) {
    const fields = ['question', 'scope', 'sensitivity', 'fieldClass', 'answerRevision'];
    const question = wording(string(get(observed, 'question')) ?? '');
    const saved = wording(string(get(answer, 'question')) ?? '');
    const kind = string(fallback(answer, 'fieldClass', text('general')));
    const company = wording(string(get(job, 'company')) ?? '');
    const scope = get(observed, 'scope');
    if (observed.size !== fields.length || keys(observed).some(key => !fields.includes(key))
        || !question || !saved || !company || !kind || kind !== string(get(observed, 'fieldClass'))
        || int(get(observed, 'answerRevision')) !== answerRevision(answer)
        || string(get(observed, 'sensitivity')) !== string(fallback(answer, 'sensitivity', text('none')))
        || !sameAnswerScope(scope, fallback(answer, 'scope', fromJSON({}))) || get(answer, 'consentIntent') !== null)
        return false;
    const employer = get(object(scope, 'scope'), 'employer');
    if (employer !== null && wording(string(employer) ?? '') !== company)
        return false;
    if (kind === 'authorization' || kind === 'sponsorship' || kind === 'travel') {
        const value = get(answer, 'value');
        if (typeof value !== 'boolean' && !/^(yes|no|true|false)$/iu.test(string(value) ?? ''))
            return false;
        if (kind !== 'travel' && string(get(answer, 'sensitivity')) !== 'high')
            return false;
    }
    if (kind === 'sponsorship') {
        const named = /^will you now or in the future require (.+?) to (?:commence or )?sponsor /u.exec(question);
        if (named && named[1] !== company)
            return false;
    }
    if (question === saved)
        return true;
    // Aliases lose punctuation (e.g. C++). Only use them for known equivalent full questions.
    if (kind === 'prior_employment' && !sensitiveAnswer(answer)) {
        const equivalent = ['have you ever worked here before', 'are you a former employee'];
        const aliases = get(answer, 'aliases');
        return equivalent.includes(question) && equivalent.includes(saved) && Array.isArray(aliases)
            && aliases.some(alias => wording(string(alias) ?? '') === question);
    }
    // Only the existing narrow US equivalents can bridge different wording.
    return eligibleForGuidedUse(answer) && purpose(question, company) === kind;
}
