import { get, has, int, string, object, keys, JobsError } from '../contracts/workspace/values.js';
import { recoverySteps } from '../contracts/workspace/sign-in-actions.js';
import { browserFields, browserReadiness, visibleAccount, visibleAddresses } from './browser-readiness.js';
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
function googleIdentityVerified(event, approved, account) {
    const stage = string(get(event, 'stage'));
    const verified = get(event, 'signedInVerified') === true;
    if (has(event, 'signedInVerified') && !verified)
        return false;
    if (!has(event, 'accounts'))
        return stage === 'return' || (stage !== 'choose' && verified);
    const rows = get(event, 'accounts');
    if (!Array.isArray(rows))
        return false;
    const addresses = rows.map(value => string(value) ?? '');
    if (!visibleAddresses(addresses))
        return false;
    const matches = addresses.map(value => value.toLowerCase()).filter(value => approved.includes(value));
    return matches.length === 1 && matches[0] === account;
}
const fields = new Set([...browserFields, 'signedInVerified',
    'stage', 'site', 'returnVerified', 'risk', 'accounts', 'account', 'intendedAccount', 'profileRevision',
    'signup', 'provider', 'scope', 'agentTabs', 'opensTab', 'attempts', 'mailbox', 'issuer', 'recipient', 'issuedAt',
    'senderDomain', 'receivedAt', 'expiresAt', 'matches', 'purpose', 'unused', 'gateGone', 'postingVerified', 'postingUrl']);
// The host attests visible facts. It never passes a credential, message or code.
export function signInDecision(input, job, grants, revision, manual, now, profile) {
    const event = object(input, 'sign-in observation');
    if (keys(event).some(key => !fields.has(key)))
        throw new JobsError('unsupported sign-in observation field');
    const read = (key) => string(get(event, key));
    const number = (key) => int(get(event, key));
    const stage = read('stage');
    const risk = read('risk');
    const original = origin(string(get(job, 'url')));
    const site = read('site') ?? '';
    const google = ['google', 'choose', 'consent'].includes(stage ?? '');
    const returning = stage === 'return';
    const emailReturn = returning && !has(event, 'provider') && !has(event, 'scope') && has(event, 'mailbox');
    const verifyBrowser = google || returning || stage === 'readiness';
    let blocker = null;
    if (risk !== 'none')
        blocker = risk && Object.hasOwn(recoverySteps, risk) ? risk : 'interrupted';
    else if (number('profileRevision') !== revision)
        blocker = 'permission';
    else if (!original || origin(site) !== site || get(event, 'returnVerified') !== true
        || !(site === original || boards.some(group => group.includes(original) && group.includes(site)))
        || ((returning || stage === 'readiness') && site !== original)
        || (verifyBrowser && (get(event, 'postingVerified') !== true || read('postingUrl') !== string(get(job, 'url'))))) {
        blocker = 'destination';
    }
    if (verifyBrowser) {
        const result = browserReadiness(event, profile, stage !== 'readiness', blocker);
        if (stage === 'readiness' || result.action === 'park')
            return result;
    }
    else if (blocker)
        return stop(blocker);
    const approved = grants.approvedGoogleAccounts.map(value => value.toLowerCase());
    const account = visibleAccount(event);
    if (!account || !approved.includes(account) || has(event, 'session'))
        return stop('identity');
    const signup = get(event, 'signup');
    if (manual || typeof signup !== 'boolean' || (signup && !grants.createJobAccounts))
        return stop('permission');
    if (returning && get(event, 'gateGone') !== true)
        return stop('destination');
    if (google || (returning && !emailReturn)) {
        if (!grants.allowGoogleSignIn || !grants.shareGoogleProfile)
            return stop('permission');
        if (read('provider') !== 'https://accounts.google.com' || read('scope') !== 'basic')
            return stop('consent');
        if (!googleIdentityVerified(event, approved, account))
            return stop('identity');
        if (returning)
            return { action: 'resume' };
    }
    if (!returning) {
        const tabs = number('agentTabs');
        const opens = get(event, 'opensTab');
        if (tabs === null || tabs < 0n || typeof opens !== 'boolean' || tabs + BigInt(opens) > 5n)
            return stop('tabs');
        if (number('attempts') !== 0n)
            return stop('interrupted');
        if (google)
            return { action: stage };
        if (!['request-code', 'lookup', 'read', 'enter'].includes(stage ?? ''))
            return stop('interrupted');
    }
    if (!grants.allowGmailCodes)
        return stop('permission');
    const issuer = read('issuer');
    const knownIssuer = issuer === site || (emailReturn && issuer !== null
        && boards.some(group => group.includes(site) && group.includes(issuer)));
    if (read('mailbox')?.toLowerCase() !== account || read('recipient')?.toLowerCase() !== account
        || read('purpose') !== 'job-site' || !knownIssuer
        || /(^|\.)(google\.com|gmail\.com|googlemail\.com)$/.test(new URL(site).hostname))
        return stop('email');
    if (emailReturn)
        return { action: 'resume' };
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
