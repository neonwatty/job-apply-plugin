import { fingerprint } from '../runtime/contracts/workspace/account-fingerprint.js';
import { fromJSON } from '../runtime/contracts/workspace/values.js';

export function syntheticProofs(target) {
  return fromJSON({
    syntheticTargetFingerprint: fingerprint(target),
    observedFormFingerprint: fingerprint('account-form:v2'),
    observedControlFingerprint: fingerprint('account-controls:v2'),
    secureControlFingerprint: fingerprint('native-secure-control:v1'),
  });
}
