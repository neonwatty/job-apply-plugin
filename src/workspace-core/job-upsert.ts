import { createHash, timingSafeEqual } from 'node:crypto';
import { PythonObject } from '../contracts/python-object.js';
import { canonicalJson } from '../contracts/workspace/canonical-json.js';
import { trackId } from '../contracts/workspace/job-tracks.js';
import { strip } from '../contracts/workspace/job-url.js';
import { copy, get, has, keys, set, object, string, text, fromJSON, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { JobsRepository, JobsTransaction } from './jobs.js';
import { origin } from './job-provenance.js';
import { planJobUpsert } from './job-upsert-plan.js';
import { trackAssignment } from './job-track-assignment.js';
import { getTrackState, storedTrack } from './job-tracks.js';

export interface JobUpsertRepository {
  upsertTransaction<T>(operation: (transaction: Pick<JobsTransaction, 'document' | 'save'>) => Promise<T>): Promise<T>;
}

function upsertInput(payload: Value): { jobs: Value[]; trackId: string | null } {
  if (!(payload instanceof PythonObject) || !has(payload, 'jobs') || keys(payload).some(key => !['jobs', 'trackId'].includes(key))) {
    throw new JobsError('job upsert input must contain only a jobs array');
  }
  const jobs = get(payload, 'jobs');
  if (!Array.isArray(jobs)) throw new JobsError('job upsert input.jobs must be an array');
  return { jobs, trackId: has(payload, 'trackId') ? trackId(get(payload, 'trackId')) : null };
}

function tokenFor(document: Document, input: ReturnType<typeof upsertInput>, author: string, claimedJobId: string | null): string {
  const items = input.jobs.map(value => {
    if (!(value instanceof PythonObject)) return value;
    const normalized = copy(value);
    for (const [key, value] of normalized.entries()) {
      const field = string(value);
      if (field !== null) normalized.set(key, text(strip(field)));
    }
    return normalized;
  });
  const bound = object(fromJSON({version:1, origin:author, input:{}, jobsDocument:{}}), 'upsert token');
  set(bound, 'input', set(new PythonObject<Value>(), 'jobs', items));
  set(bound, 'jobsDocument', document);
  if (input.trackId !== null) {
    set(bound, 'trackId', text(input.trackId));
    set(bound, 'claimedJobId', claimedJobId === null ? null : text(claimedJobId));
  }
  return 'job-upsert-v1.' + createHash('sha256').update(canonicalJson(bound)).digest('hex');
}

function result(token: string, decisions: Document[], committed: boolean, track: Document | null): Value {
  const counts: Record<string, number> = {create:0, update:0, noop:0, conflict:0, invalid:0};
  for (const decision of decisions) counts[string(get(decision, 'action'))!]!++;
  const value = object(fromJSON({token, summary:counts, committed}), 'upsert result');
  if (track !== null) {
    const destination = new PythonObject<Value>();
    for (const key of ['id', 'name', 'revision']) set(destination, key, get(track, key));
    set(value, 'track', destination);
  }
  set(value, 'decisions', decisions);
  return value;
}

type UpsertTransaction = Pick<JobsTransaction, 'document' | 'save'> & Partial<Pick<JobsTransaction, 'claimedJobId'>>;

/** Preview tokens bind the input and relevant Store state under the Store lock. */
export class JobUpsertService {
  constructor(readonly repository: JobUpsertRepository & JobsRepository,
    private readonly now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')) {}

  async preview(payload: Value, author: string): Promise<Value> {
    return this.run(payload, author);
  }

  async commit(payload: Value, author: string, token: string): Promise<Value> {
    if (typeof token !== 'string' || !token) throw new JobsError('job upsert commit requires a preview token');
    return this.run(payload, author, token);
  }

  private run(payload: Value, author: string, suppliedToken?: string): Promise<Value> {
    const input = upsertInput(payload), by = origin(author), id = input.trackId;
    const operation = async (transaction: UpsertTransaction) => {
      const claimed = transaction.claimedJobId ?? null;
      const token = tokenFor(transaction.document, input, by, claimed);
      if (suppliedToken !== undefined) {
        const expected = Buffer.from(token), supplied = Buffer.from(suppliedToken);
        if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
          throw new JobsError('job upsert preview token rejected because the store or input drifted');
        }
      }
      const track = id === null ? null : storedTrack(getTrackState(transaction.document), id);
      const assignment = id === null ? undefined : trackAssignment(transaction.document, id, claimed);
      const {document, decisions, changed} = planJobUpsert(transaction.document, input.jobs, by, this.now(),
        undefined, false, assignment);
      const committed = suppliedToken !== undefined && changed;
      if (committed) await transaction.save(document);
      return result(token, decisions, committed, track);
    };
    return id === null ? this.repository.upsertTransaction(operation) : this.repository.transaction(operation);
  }
}
