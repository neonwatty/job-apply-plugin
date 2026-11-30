import { integer, text } from '../contracts/workspace/values.js';
import type { Value } from '../contracts/workspace/values.js';
import type { JobsRepository } from '../workspace-core/jobs.js';
import { JobTracksService } from '../workspace-core/job-tracks.js';
import { TrackDiscoveryService } from '../workspace-core/track-discovery.js';
import { TrackWorkService } from '../workspace-core/track-work.js';
import { CoverLettersService } from '../workspace-core/cover-letters.js';
import { parseTaskRevision } from './task-protocol.js';

export const jobTrackCommands = {
  'track-list': [],
  'track-create': ['--input'],
  'track-update': ['--id', '--expected-revision', '--input'],
  'track-settings-set': ['--expected-revision', '--input'],
  'track-wake': [],
  'track-discover': ['--id', '--input'],
  'track-approve': ['--id', '--expected-revision'],
  'cover-letter-list': [],
  'cover-letter-create': ['--input'],
  'cover-letter-update': ['--id', '--expected-revision', '--input'],
};

export function runJobTrackCommand(command: string, repository: JobsRepository, options: Map<string, string>,
  payload: () => Promise<Value>): Promise<Value> {
  const tracks = new JobTracksService(repository);
  const id = options.get('--id')!;
  // Preserve exact integer parsing, including the accepted 0 for initial settings.
  const revision = () => integer(parseTaskRevision(options.get('--expected-revision')!));
  switch (command) {
    case 'track-list': return tracks.list();
    case 'track-create': return payload().then(value => tracks.create(value));
    case 'track-update': return payload().then(value => tracks.update(id, revision(), value));
    case 'track-settings-set': return payload().then(value => tracks.settings(revision(), value));
    case 'track-wake': return new TrackWorkService(repository).wake();
    case 'track-discover': return payload().then(value => new TrackDiscoveryService(repository).ingest(id, value));
    case 'track-approve': return new TrackDiscoveryService(repository).approve(id, revision());
    case 'cover-letter-list': return new CoverLettersService(repository).list();
    case 'cover-letter-create': return payload().then(value => new CoverLettersService(repository).create(value));
    case 'cover-letter-update': return payload().then(value => new CoverLettersService(repository).update(text(id), revision(), value));
    default: throw new Error('unknown job track command');
  }
}
