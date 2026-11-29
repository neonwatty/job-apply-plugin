import { fromJSON, get, has, int, keys, object, string, JobsError } from './values.js';
import type { Document, Value } from './values.js';

export const coverLetterControlId = 'cover-letter';
export const coverLetterPasteOperation = 'paste_cover_letter';
export const coverLetterMaxLength = 20_000;
// Each UTF-16 unit can take six JSON bytes. Leave room for the name and revision envelope.
export const coverLetterRequestMaxBytes = 128 * 1024;
export const coverLetterRequestPath = /^\/api\/cover-letters(?:\/[^/]+)?$/u;

export function coverLetterId(value: Value): string {
  const id = string(value);
  if (!id || !/^letter-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(id))
    throw new JobsError('invalid cover letter id');
  return id;
}

export function validateCoverLetterName(value: Value): string {
  const name = string(value);
  if (!name?.trim() || name.length > 80 || /[\x00-\x1f\x7f]/u.test(name))
    throw new JobsError('cover letter name must contain 1 to 80 characters');
  return name;
}

export function validateCoverLetterText(value: Value): void {
  const body = string(value);
  if (!body?.trim() || body.length > coverLetterMaxLength || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(body))
    throw new JobsError('cover letter must contain 1 to 20,000 plain-text characters');
}

export function validateCoverLetterReference(value: Value, withBody = false): Document {
  const letter = object(value, 'cover letter');
  const fields = withBody ? ['id', 'revision', 'name', 'text'] : ['id', 'revision', 'name'];
  if (letter.size !== fields.length || keys(letter).some(field => !fields.includes(field)))
    throw new JobsError('invalid cover letter fields');
  coverLetterId(get(letter, 'id'));
  validateCoverLetterName(get(letter, 'name'));
  if ((int(get(letter, 'revision')) ?? 0n) < 1n) throw new JobsError('invalid cover letter revision');
  if (withBody) validateCoverLetterText(get(letter, 'text'));
  return letter;
}

export function coverLetterIndex(metadata: Document): Document {
  return has(metadata, 'coverLetters')
    ? object(get(metadata, 'coverLetters'), 'cover letters')
    : object(fromJSON({}), 'cover letters');
}

export function validateCoverLetters(metadata: Document): void {
  for (const [key, value] of coverLetterIndex(metadata).entries()) {
    if (string(get(validateCoverLetterReference(value, true), 'id')) !== string(key))
      throw new JobsError('cover letter id does not match its index');
  }
}
