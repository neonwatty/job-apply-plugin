import { PythonObject } from '../contracts/python-object.js';
import { validAccounts } from '../contracts/workspace/sign-in-permissions.js';
import { recoverySteps } from '../contracts/workspace/sign-in-actions.js';
import { get, has, string } from '../contracts/workspace/values.js';
export const browserFields = [
    'host', 'browser', 'requestedBrowser', 'preferredUnavailable', 'browserProfile', 'draftVerified', 'session',
];
function surface(value) {
    const name = string(value);
    return name === 'chrome' || name === 'codex_browser' ? name : null;
}
function selected(event, profile) {
    const browser = surface(get(event, 'browser'));
    const host = string(get(event, 'host'));
    const requested = surface(get(event, 'requestedBrowser'));
    const unavailable = get(event, 'preferredUnavailable');
    if (!browser || (has(event, 'requestedBrowser') && !requested)
        || (has(event, 'preferredUnavailable') && typeof unavailable !== 'boolean'))
        return false;
    if (host === 'claude')
        return browser === 'chrome' && requested !== 'codex_browser' && !unavailable;
    if (host !== 'codex')
        return false;
    if (requested && requested !== browser)
        return false;
    const prefs = profile instanceof PythonObject ? get(profile, 'applicationPreferences') : null;
    const preferred = prefs instanceof PythonObject ? surface(get(prefs, 'preferredBrowser')) : null;
    if (!preferred || preferred === browser)
        return !unavailable;
    if (requested)
        return true;
    return unavailable === true && prefs instanceof PythonObject && string(get(prefs, 'browserFallback')) === 'other_supported';
}
export function visibleAddresses(addresses) {
    return validAccounts(addresses) && addresses.every(address => !address.includes('*') && !address.includes('..'));
}
export function visibleAccount(event) {
    const account = string(get(event, 'account'));
    if (!account || !visibleAddresses([account])
        || string(get(event, 'intendedAccount'))?.toLowerCase() !== account.toLowerCase())
        return null;
    return account.toLowerCase();
}
// Browser/profile labels are closed enums. Do not echo a host-supplied profile name,
// account, URL, or other observation in a decision or durable reminder.
export function browserReadiness(event, profile, chromeOnly, blocker) {
    const browser = surface(get(event, 'browser')) ?? 'unavailable';
    const observed = string(get(event, 'browserProfile'));
    const browserProfile = browser !== 'unavailable' && (observed === 'matched' || observed === 'wrong')
        ? observed : 'unknown';
    const session = string(get(event, 'session'));
    const inspecting = string(get(event, 'stage')) === 'readiness';
    const report = { browser, browserProfile };
    const park = (reason) => ({ ...report, action: 'park', reason, next: recoverySteps[reason] });
    if (!selected(event, profile) || (chromeOnly && browser !== 'chrome'))
        return park('browser');
    if (observed !== 'matched' && !(inspecting && session === 'accountless' && observed === 'unknown')) {
        return park('profile');
    }
    if (get(event, 'draftVerified') !== true)
        return park('draft');
    if (blocker)
        return park(blocker);
    if (inspecting) {
        // An existing employer session may be independent of the Google sign-in grant.
        if (has(event, 'signedInVerified') || has(event, 'gateGone'))
            return park('identity');
        if (session === 'accountless' || session === 'login_required') {
            if (['account', 'intendedAccount', 'accounts'].some(key => has(event, key)))
                return park('identity');
            if (session === 'login_required')
                return park('login');
        }
        else if (session !== 'signed_in' || !visibleAccount(event) || has(event, 'accounts')) {
            return park('identity');
        }
    }
    return { ...report, action: 'ready' };
}
