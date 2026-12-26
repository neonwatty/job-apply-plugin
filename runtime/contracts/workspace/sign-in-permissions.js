import { PythonObject } from '../python-object.js';
import { get, has, string, JobsError } from './values.js';
export const signInFlags = ['allowGoogleSignIn', 'shareGoogleProfile', 'createJobAccounts', 'allowGmailCodes'];
const grantKeys = ['approvedGoogleAccounts', ...signInFlags];
const path = (key) => '/applicationPreferences/' + key;
export const signInPaths = new Set(grantKeys.map(path));
export function validAccounts(values) {
    return values.every(address => address.length <= 254 && address === address.trim()
        && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address))
        && new Set(values.map(address => address.toLowerCase())).size === values.length;
}
function accounts(value) {
    if (!Array.isArray(value))
        return null;
    const list = value.map(entry => string(entry) ?? '');
    return validAccounts(list) ? list : null;
}
function preferences(profile) {
    const prefs = profile instanceof PythonObject ? get(profile, 'applicationPreferences') : null;
    return prefs instanceof PythonObject ? prefs : null;
}
function owned(provenance, key) {
    const record = provenance instanceof PythonObject ? get(provenance, path(key)) : null;
    return record instanceof PythonObject && string(get(record, 'source')) === 'user';
}
// Never promote an imported value or a parent stamp during an unrelated edit.
export function confirmSignInGrants(patch, provenance, changed) {
    const prefs = preferences(patch);
    if (!prefs)
        return;
    for (const key of grantKeys) {
        if (!has(prefs, key))
            continue;
        const value = get(prefs, key);
        if (value === null)
            continue;
        if (key === 'approvedGoogleAccounts' ? !accounts(value) : typeof value !== 'boolean') {
            throw new JobsError('invalid authentication preference');
        }
        if (!owned(provenance, key) && !changed.includes(path(key)))
            changed.push(path(key));
    }
}
export function signInPreferences(profile, provenance) {
    const prefs = preferences(profile);
    const read = (key) => prefs && owned(provenance, key) ? get(prefs, key) : null;
    return {
        approvedGoogleAccounts: accounts(read('approvedGoogleAccounts')) ?? [],
        allowGoogleSignIn: read('allowGoogleSignIn') === true,
        shareGoogleProfile: read('shareGoogleProfile') === true,
        createJobAccounts: read('createJobAccounts') === true,
        allowGmailCodes: read('allowGmailCodes') === true,
    };
}
