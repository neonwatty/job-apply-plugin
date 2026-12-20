import { createHash } from 'node:crypto';
export function fingerprint(value) {
    return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}
export function operationFingerprint(target, realm, control) {
    const url = new URL(target);
    const canonical = `${url.protocol}//${url.host}${url.pathname}`;
    return fingerprint(`protected-account:v1:${canonical}:${realm}:${control}`);
}
