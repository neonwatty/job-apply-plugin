import { claimExpired } from '../contracts/workspace/claims.js';
import { safeId } from '../contracts/workspace/jobs.js';
import { isScreeningSource, screeningSourceAttribution, type ScreeningSource } from '../contracts/workspace/screening-sources.js';
import { copy, fromJSON, get, has, int, integer, keys, object, set, string, text, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';
import type { ClaimRepository } from './claims.js';
import type { ProfileRepository } from './profile.js';

type Source = { content: string; enabled: boolean };
type SourceChange = { source: ScreeningSource; content?: string | null; enabled?: boolean };
const metadataKey = 'screeningSources';
const legacyKey = 'linkedinScreeningContext';
const maxContentBytes = 12_000;

function validContent(content: string): boolean {
  return Boolean(content.trim()) && Buffer.byteLength(content) <= maxContentBytes
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff]/u.test(content);
}

function storedSource(raw: Value, maxBytes = maxContentBytes): Source {
  const source = object(raw, 'screening source');
  const content = string(get(source, 'content')), enabled = get(source, 'enabled');
  if (content === null || !content.trim() || Buffer.byteLength(content) > maxBytes || typeof enabled !== 'boolean') {
    throw new JobsError('saved screening source is invalid');
  }
  return { content, enabled };
}

function sourceKey(value: string): ScreeningSource {
  if (!isScreeningSource(value)) throw new JobsError('screening source is unsupported');
  return value;
}

function context(profile: Document) {
  const metadata = object(get(profile, 'metadata'), 'profile metadata');
  const sources = new Map<ScreeningSource, Source>();
  const legacy = !has(metadata, metadataKey);
  const raw = get(metadata, legacy ? legacyKey : metadataKey);
  if (raw === null) return { metadata, revision: 0n, sources };
  const saved = object(raw, 'screening sources');
  const revision = int(get(saved, 'revision'));
  if (revision === null || revision < 1n) throw new JobsError('saved screening sources revision is invalid');
  if (legacy) {
    if (get(saved, 'content') !== null) sources.set('linkedin', storedSource(saved, 24_000));
  } else {
    for (const [key, value] of object(get(saved, 'sources'), 'saved screening sources').entries()) {
      sources.set(sourceKey(string(key)!), storedSource(value, 24_000));
    }
  }
  return { metadata, revision, sources };
}

function status(revision: bigint, sources: Map<ScreeningSource, Source>): Document {
  const summary = [...sources].sort(([left], [right]) => left.localeCompare(right))
    .map(([source, { enabled }]) => ({ source, enabled }));
  return set(object(fromJSON({ sources: summary }), 'screening sources status'), 'revision', integer(revision));
}

function parseChanges(input: Value, allowImport: boolean): { expected: bigint; changes: SourceChange[] } {
  const packet = object(input, 'screening sources input');
  const expected = int(get(packet, 'expectedRevision'));
  const sources = object(get(packet, 'sources'), 'screening source changes');
  if (expected === null || expected < 0n || packet.size !== 2 || !sources.size) throw new JobsError('screening sources input is invalid');
  const changes = sources.entries().map(([key, raw]) => {
    const source = sourceKey(string(key)!);
    const change = object(raw, 'screening source change');
    const replace = has(change, 'content'), enabled = get(change, 'enabled');
    const rawContent = get(change, 'content'), content = string(rawContent)?.trim() ?? null;
    if (!change.size || keys(change).some(field => !['content', 'enabled'].includes(field))
      || (has(change, 'enabled') && typeof enabled !== 'boolean')
      || (replace && rawContent !== null && (!allowImport || content === null || !validContent(content)))
      || (replace && rawContent === null && has(change, 'enabled'))) throw new JobsError('screening sources input is invalid');
    return { source, ...(replace ? { content } : {}), ...(typeof enabled === 'boolean' ? { enabled } : {}) };
  });
  return { expected, changes };
}

export function requireScreeningSourcesRevision(profile: Document, attestation: Document): void {
  const current = context(profile);
  if (current.revision !== int(get(attestation, 'revision')) || ![...current.sources.values()].some(source => source.enabled)) {
    throw new JobsError('screening sources revision conflict');
  }
  const controlIds = (get(attestation, 'controlIds') as Value[]).map(value => string(value)!);
  const attribution = screeningSourceAttribution(get(attestation, 'sourcesByControl'), controlIds);
  for (const sources of attribution.values()) {
    if (sources.some(source => !current.sources.get(source)?.enabled)) throw new JobsError('reported screening source is unavailable');
  }
}

export class ScreeningSourcesService {
  constructor(private readonly repository: ProfileRepository & ClaimRepository) {}

  status(): Promise<Document> {
    return this.repository.profileTransaction(async profile => {
      const current = context(profile);
      return status(current.revision, current.sources);
    });
  }

  update(input: Value, allowImport = false): Promise<Document> {
    const { expected, changes } = parseChanges(input, allowImport);
    return this.repository.profileTransaction(async (profile, save) => {
      const current = context(profile);
      if (current.revision !== expected) throw new JobsError('screening sources revision conflict');
      let changed = false;
      for (const { source, content, enabled } of changes) {
        const previous = current.sources.get(source);
        if (content === null) {
          if (current.sources.delete(source)) changed = true;
          continue;
        }
        const nextContent = content ?? previous?.content;
        if (!nextContent) throw new JobsError('add a screening source first');
        const nextEnabled = enabled ?? previous?.enabled ?? true;
        if (nextContent === previous?.content && nextEnabled === previous.enabled) continue;
        current.sources.set(source, { content: nextContent, enabled: nextEnabled });
        changed = true;
      }
      if (!changed) return status(expected, current.sources);
      const revision = expected + 1n;
      const saved = object(fromJSON({ sources: Object.fromEntries(current.sources) }), 'screening sources');
      set(saved, 'revision', integer(revision));
      const metadata = set(copy(current.metadata), metadataKey, saved);
      metadata.delete(text(legacyKey));
      await save(set(copy(profile), 'metadata', metadata));
      return status(revision, current.sources);
    });
  }

  forAttempt(id: string, revision: bigint): Promise<Document> {
    safeId(id);
    return this.repository.claimTransaction(async ({ coordinator, jobs, profile }) => {
      const rawClaim = get(coordinator, 'claim');
      if (rawClaim === null) throw new JobsError('screening sources require an active application attempt');
      const claim = object(rawClaim, 'claim');
      if (string(get(claim, 'jobId')) !== id || claimExpired(claim, new Date().toISOString())) {
        throw new JobsError('screening sources require an active application attempt');
      }
      const job = object(get(object(get(jobs, 'jobs'), 'jobs'), id), 'application job');
      if (int(get(job, 'revision')) !== revision) throw new JobsError('application attempt revision conflict');
      if (string(get(job, 'status')) !== 'in_progress' || get(job, 'deletedAt') !== null) {
        throw new JobsError('screening sources require an active application attempt');
      }
      const current = context(profile);
      const enabled = [...current.sources].filter(([, entry]) => entry.enabled)
        .map(([source, entry]) => [source, entry.content]);
      return set(object(fromJSON({ sources: Object.fromEntries(enabled) }), 'private screening sources'),
        'revision', integer(current.revision));
    });
  }
}
