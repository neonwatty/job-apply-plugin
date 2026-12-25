import { get, int, string, object, keys, JobsError } from '../contracts/workspace/values.js';
export const recoverySteps = {
    phone: 'Verify your phone on the job site.',
    security: 'Complete the password, identity or multi-factor check yourself.',
    consent: 'Review additional access or required marketing consent.',
    identity: 'Check the signed-in account and approved address.',
    destination: 'Confirm the job site and original posting.',
    permission: 'Check Authentication permissions in Settings.',
    email: 'Complete email verification on the job site.',
    interrupted: 'Check whether sign-in or registration already succeeded before resuming.',
    tabs: 'Finish an open draft or free an agent tab.',
};
function stop(reason) {
    return { action: 'park', reason, next: recoverySteps[reason] };
}
function origin(url) {
    if (!url)
        return null;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port ? parsed.origin : null;
    }
    catch {
        return null;
    }
}
// Only exact, known service aliases can extend the canonical posting origin.
const boards = [
    ['https://indeed.com', 'https://www.indeed.com', 'https://secure.indeed.com'],
    ['https://builtin.com', 'https://accounts.builtin.com'],
    ['https://wellfound.com', 'https://www.wellfound.com'],
];
const fields = new Set(['stage', 'site', 'returnVerified', 'risk', 'accounts', 'account', 'intendedAccount', 'profileRevision',
    'signup', 'provider', 'scope', 'agentTabs', 'opensTab', 'attempts', 'mailbox', 'issuer', 'recipient', 'issuedAt',
    'senderDomain', 'receivedAt', 'expiresAt', 'matches', 'purpose', 'unused', 'gateGone', 'postingVerified', 'postingUrl']);
// The host attests visible facts. It never passes a credential, message or code.
export function signInDecision(input, job, grants, revision, manual, now) {
    const event = object(input, 'sign-in observation');
    if (keys(event).some(key => !fields.has(key)))
        throw new JobsError('unsupported sign-in observation field');
    const read = (key) => string(get(event, key));
    const number = (key) => int(get(event, key));
    const stage = read('stage');
    const risk = read('risk');
    if (risk && Object.hasOwn(recoverySteps, risk))
        return stop(risk);
    if (risk !== 'none')
        return stop('interrupted');
    const original = origin(string(get(job, 'url')));
    const site = read('site');
    if (!original || !site || origin(site) !== site || get(event, 'returnVerified') !== true
        || !(site === original || boards.some(group => group.includes(original) && group.includes(site)))) {
        return stop('destination');
    }
    if (number('profileRevision') !== revision)
        return stop('permission');
    const approved = grants.approvedGoogleAccounts.map(value => value.toLowerCase());
    const account = read('account')?.toLowerCase();
    if (!account || read('intendedAccount')?.toLowerCase() !== account || !approved.includes(account))
        return stop('identity');
    if (stage === 'return') {
        return get(event, 'gateGone') === true && get(event, 'postingVerified') === true
            && read('postingUrl') === string(get(job, 'url')) && site === original
            ? { action: 'resume' } : stop('destination');
    }
    const tabs = number('agentTabs');
    const opens = get(event, 'opensTab');
    if (tabs === null || tabs < 0n || typeof opens !== 'boolean' || tabs + BigInt(opens) > 5n)
        return stop('tabs');
    if (number('attempts') !== 0n)
        return stop('interrupted');
    const signup = get(event, 'signup');
    if (manual || typeof signup !== 'boolean' || (signup && !grants.createJobAccounts))
        return stop('permission');
    if (['google', 'choose', 'consent'].includes(stage ?? '')) {
        if (!grants.allowGoogleSignIn || !grants.shareGoogleProfile)
            return stop('permission');
        if (read('provider') !== 'https://accounts.google.com' || read('scope') !== 'basic')
            return stop('consent');
        if (stage === 'choose') {
            const rows = get(event, 'accounts');
            if (!Array.isArray(rows) || rows.some(value => !string(value)))
                return stop('identity');
            const matches = rows.map(value => string(value).toLowerCase()).filter(value => approved.includes(value));
            if (matches.length !== 1 || matches[0] !== account)
                return stop('identity');
        }
        return { action: stage };
    }
    if (!['request-code', 'lookup', 'read', 'enter'].includes(stage ?? ''))
        return stop('interrupted');
    if (!grants.allowGmailCodes)
        return stop('permission');
    if (read('mailbox')?.toLowerCase() !== account || read('recipient')?.toLowerCase() !== account
        || read('purpose') !== 'job-site' || read('issuer') !== site
        || /(^|\.)(google\.com|gmail\.com|googlemail\.com)$/.test(new URL(site).hostname))
        return stop('email');
    if (stage === 'request-code')
        return { action: stage };
    const issued = number('issuedAt');
    const expires = number('expiresAt');
    if (issued === null || expires === null || issued > now || expires <= now || now - Number(issued) >= 300000)
        return stop('email');
    const domain = read('senderDomain');
    const host = new URL(site).hostname.replace(/^www\./, '');
    if (!domain || !/^[a-z0-9.-]+$/.test(domain) || !(domain === host || domain.endsWith('.' + host))) {
        return stop('email');
    }
    if (stage === 'lookup')
        return { action: stage };
    if (number('matches') !== 1n)
        return stop('email');
    if (stage === 'read')
        return { action: stage };
    const received = number('receivedAt');
    if (received === null || received < issued || received > now
        || get(event, 'unused') !== true)
        return stop('email');
    return { action: 'enter' };
}
