import { PythonObject } from '../python-object.js';
import { get, string } from './values.js';
import type { Document, Value } from './values.js';

function field(value: Value, name: string): Value {
  return value instanceof PythonObject ? get(value, name) : null;
}

export const submitAfterApprovalPath = '/applicationPreferences/submitAfterApproval';

export function submitAfterApprovalValue(profile: Value): Value {
  return field(field(profile, 'applicationPreferences'), 'submitAfterApproval');
}

export function submitAfterApprovalEnabled(profile: Value, provenance: Value): boolean {
  const owner = field(provenance, submitAfterApprovalPath);
  return submitAfterApprovalValue(profile) === true && string(field(owner, 'source')) === 'user';
}

export const manualSignInPath = '/applicationPreferences/requireManualSignIn';

export function manualSignInValue(profile: Value): Value {
  return field(field(profile, 'applicationPreferences'), 'requireManualSignIn');
}

// Only an explicit owner opt-out relaxes the default, including for migrated profiles.
export function manualSignInRequired(profile: Value, provenance: Value): boolean {
  return manualSignInValue(profile) !== false || string(field(field(provenance, manualSignInPath), 'source')) !== 'user';
}

export const allowCaptchaPath = '/applicationPreferences/allowCaptcha';

export function allowCaptchaValue(profile: Value): Value {
  return field(field(profile, 'applicationPreferences'), 'allowCaptcha');
}

export function captchaEnabled(profile: Value, provenance: Value): boolean {
  return allowCaptchaValue(profile) === true && string(field(field(provenance, allowCaptchaPath), 'source')) === 'user';
}

export function liveCaptchaEnabled(document: Document): boolean {
  return captchaEnabled(get(document, 'profile'), field(get(document, 'metadata'), 'factProvenance'));
}

export function liveSubmissionEnabled(document: Document): boolean {
  return submitAfterApprovalEnabled(get(document, 'profile'), field(get(document, 'metadata'), 'factProvenance'));
}
