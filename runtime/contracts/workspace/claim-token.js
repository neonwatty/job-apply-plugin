import { createHash } from 'node:crypto';
import { PythonText } from '../python-text.js';
import { JobsError } from './values.js';
export function claimTokenHash(token) {
    if (!(token instanceof PythonText) || !token.length)
        throw new JobsError('claim token is required');
    return createHash('sha256').update(token.encodeUtf8()).digest('hex');
}
