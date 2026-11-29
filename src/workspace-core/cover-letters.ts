import { randomUUID } from 'node:crypto';
import { coverLetterId, coverLetterIndex, validateCoverLetterName, validateCoverLetterReference } from '../contracts/workspace/cover-letters.js';
import { trackObject, trackRevision } from '../contracts/workspace/job-tracks.js';
import { fromJSON, get, int, integer, object, same, set, string, text, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { JobsRepository } from './jobs.js';

const metadata = (jobs: Document) => object(get(jobs, 'metadata'), 'jobs metadata');
const document = (value: unknown): Document => object(fromJSON(value), 'cover letter value');

export function savedCoverLetter(jobs: Document, id: Value): Document | null {
  if (id === null || string(id) === 'none') return null;
  const value = get(coverLetterIndex(metadata(jobs)), coverLetterId(id));
  return value === null ? null : object(value, 'cover letter');
}

export function coverLetterReference(letter: Document): Document {
  const result = document({});
  for (const field of ['id', 'name', 'revision']) set(result, field, get(letter, field));
  return result;
}

export function effectiveTrackCoverLetter(jobs: Document, track: Document, settings: Document): Document | null {
  return savedCoverLetter(jobs, get(track, 'coverLetterId') ?? get(settings, 'defaultCoverLetterId'));
}

export class CoverLettersService {
  constructor(private readonly repository: JobsRepository, private readonly now = () => new Date().toISOString()) {}

  list(): Promise<Document[]> {
    return this.repository.transaction(async tx => coverLetterIndex(metadata(tx.document)).entries()
      .map(([, value]) => object(value, 'cover letter')));
  }

  create(value: Value): Promise<Document> {
    return this.write(value, text(`letter-${randomUUID()}`));
  }

  update(id: Value, expectedRevision: Value, value: Value): Promise<Document> {
    return this.write(value, id, trackRevision(expectedRevision, 1n));
  }

  private write(value: Value, id: Value, expectedRevision?: bigint): Promise<Document> {
    const key = coverLetterId(id);
    const input = trackObject(value, ['name', 'text'], 'cover letter input');
    const name = validateCoverLetterName(get(input, 'name')).trim();
    return this.repository.transaction(async tx => {
      const meta = metadata(tx.document), letters = coverLetterIndex(meta);
      const prior = get(letters, key);
      if (expectedRevision !== undefined && (prior === null || int(get(object(prior, 'cover letter'), 'revision')) !== expectedRevision))
        throw new JobsError('cover letter revision conflict');
      const next = document({name});
      set(next, 'id', id);
      const body = string(get(input, 'text'));
      set(next, 'text', body === null ? null : text(body.replace(/\r\n?/gu, '\n')));
      set(next, 'revision', integer(expectedRevision ?? 1n));
      validateCoverLetterReference(next, true);
      if (same(prior, next)) return next;
      if (expectedRevision !== undefined) set(next, 'revision', integer(expectedRevision + 1n));
      set(letters, key, next);
      set(meta, 'coverLetters', letters);
      set(meta, 'updatedAt', text(this.now()));
      await tx.save(tx.document);
      return next;
    });
  }
}
