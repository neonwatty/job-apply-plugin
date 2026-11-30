import { trackObject } from '../contracts/workspace/job-tracks.js';
import { get, parse, serialize, text } from '../contracts/workspace/values.js';
import { JobTracksService } from './job-tracks.js';
import { TrackDiscoveryService } from './track-discovery.js';
import { CoverLettersService } from './cover-letters.js';
export async function jobTracksHttp(repository, jobs, method, path, body) {
    if (path.startsWith('/api/cover-letters')) {
        const letters = new CoverLettersService(repository);
        if (path === '/api/cover-letters') {
            if (method === 'GET')
                return { status: 200, body: serialize(await letters.list()) };
            if (method === 'POST')
                return { status: 201, body: serialize(await letters.create(parse(body))) };
        }
        const letter = /^\/api\/cover-letters\/([^/]+)$/u.exec(path);
        if (letter && method === 'PATCH') {
            const input = trackObject(parse(body), ['expectedRevision', 'patch'], 'cover letter edit');
            return { status: 200, body: serialize(await letters.update(text(decodeURIComponent(letter[1])), get(input, 'expectedRevision'), get(input, 'patch'))) };
        }
        return null;
    }
    if (!path.startsWith('/api/job-tracks'))
        return null;
    const tracks = new JobTracksService(repository);
    if (path === '/api/job-tracks') {
        if (method === 'GET')
            return { status: 200, body: serialize(await tracks.list()) };
        if (method === 'POST')
            return { status: 201, body: serialize(await tracks.create(parse(body))) };
    }
    if (path === '/api/job-tracks/settings' && method === 'PATCH') {
        const input = trackObject(parse(body), ['expectedRevision', 'patch'], 'job tracks settings request');
        const patch = trackObject(get(input, 'patch'), ['timeZone', 'requireApproval', 'defaultCoverLetterId'], 'job tracks settings patch', false);
        return { status: 200, body: serialize(await tracks.settings(get(input, 'expectedRevision'), patch)) };
    }
    const route = /^\/api\/job-tracks\/([^/]+)(?:\/(jobs|approve))?$/u.exec(path);
    if (route) {
        const id = decodeURIComponent(route[1]);
        if (method === 'PATCH' && !route[2]) {
            const input = trackObject(parse(body), ['expectedRevision', 'patch'], 'job track edit');
            return { status: 200, body: serialize(await tracks.update(id, get(input, 'expectedRevision'), get(input, 'patch'))) };
        }
        if (method === 'GET' && route[2] === 'jobs')
            return { status: 200, body: serialize(await jobs.list({ trackId: id })) };
        if (method === 'POST' && route[2] === 'approve') {
            const input = trackObject(parse(body), ['expectedRevision'], 'job track approval');
            return { status: 200, body: serialize(await new TrackDiscoveryService(repository).approve(id, get(input, 'expectedRevision'))) };
        }
    }
    return null;
}
