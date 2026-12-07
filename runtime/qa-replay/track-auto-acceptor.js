import { randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromJSON } from '../contracts/workspace/values.js';
import { atomicWritePointJson } from '../store/point-persistence.js';
import { ReplayError } from './contracts.js';
import { browserResumeFilename, requireSubmissionRun, submissionScenario, submissionScenariosRoot } from './submission-boundary.js';
import { withTrackProcess } from './track-auto-lifetime.js';
import { submissionJob } from './submission-jobs.js';
export const portalNonce = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validNonce = (value) => typeof value === 'string' && portalNonce.test(value);
async function packet(request) {
    const declared = Number(request.headers['content-length']);
    if (!Number.isInteger(declared) || declared < 1 || declared > 8192)
        throw new Error();
    const chunks = [];
    let length = 0;
    for await (const chunk of request) {
        length += chunk.length;
        if (length > declared)
            throw new Error();
        chunks.push(Buffer.from(chunk));
    }
    if (length !== declared)
        throw new Error();
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error();
    return value;
}
async function serve(runRoot, jobId, runId, key, fault, owner) {
    await requireSubmissionRun(runRoot);
    submissionJob(jobId);
    if (join(runRoot, '..', runId) !== runRoot || !/^[a-f0-9]{64}$/.test(key))
        throw new ReplayError('Invalid synthetic portal identity.');
    const expected = await readFile(join(submissionScenariosRoot, submissionScenario, browserResumeFilename));
    const path = join(runRoot, 'track-portal-journal.json');
    let state = await readFile(path, 'utf8').then(bytes => JSON.parse(bytes)).catch(error => {
        if (error.code !== 'ENOENT')
            throw error;
        return { attachment: null, requests: 0, accepted: null };
    });
    async function save(next) {
        await atomicWritePointJson(path, fromJSON(next), { pathProfile: '3.12', intMaxStrDigits: 4300 });
        state = next;
    }
    function authorize(supplied) {
        return typeof supplied === 'string' && /^[a-f0-9]{64}$/.test(supplied)
            && timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(key, 'hex'));
    }
    let pending = Promise.resolve();
    const server = createServer((request, response) => {
        const port = server.address().port;
        const json = (status, result) => {
            response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify(result));
        };
        // The browser can only reach its Job Apply fixture origin. This destination is private to the adapter.
        if (request.method !== 'POST' || request.headers.host !== `127.0.0.1:${port}`
            || request.headers.origin !== undefined || !authorize(request.headers['x-qa-portal-key']))
            return json(404, {});
        const body = packet(request);
        void body.catch(() => { });
        pending = pending.then(async () => {
            const row = await body;
            if (row.jobId !== jobId || row.runId !== runId)
                return json(409, {});
            if (request.url === '/upload' && Object.keys(row).length === 4) {
                if (row.name !== browserResumeFilename || typeof row.bytes !== 'string' || row.bytes !== expected.toString('base64'))
                    return json(422, {});
                if (fault === 'unverified_upload')
                    return json(200, { status: 'pending' });
                if (!state.attachment)
                    await save({ ...state, attachment: randomUUID() });
                return json(200, { jobId, runId, attachment: state.attachment });
            }
            if (request.url === '/submit') {
                // Count every final request the portal sees, even a rejected one.
                const requests = state.requests + 1;
                if (Object.keys(row).length !== 4 || !validNonce(row.attempt) || !state.attachment
                    || row.attachment !== state.attachment || state.accepted) {
                    await save({ ...state, requests });
                    return json(409, {});
                }
                const accepted = { jobId, runId, attempt: row.attempt, attachment: state.attachment, confirmation: randomUUID() };
                await save({ ...state, requests, accepted });
                if (fault === 'drop_reply') {
                    response.destroy();
                    return;
                }
                return json(200, fault === 'unrelated_reply' ? { ...accepted, attempt: randomUUID() } : accepted);
            }
            if (request.url === '/verify' && Object.keys(row).length === 3 && state.accepted?.attempt === row.attempt)
                return json(200, state.accepted);
            return json(404, {});
        }).catch(() => { if (!response.headersSent)
            json(400, {}); });
    });
    await new Promise((resolve, reject) => {
        const stop = () => { server.close(); server.closeAllConnections(); };
        server.once('error', reject);
        server.once('close', resolve);
        server.listen(0, '127.0.0.1', () => {
            const port = server.address().port;
            owner.addEventListener('abort', stop, { once: true });
            process.once('disconnect', stop);
            if (owner.aborted || !process.connected)
                stop();
            else
                process.send?.(port);
        });
    });
    await pending;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [root, jobId, runId] = process.argv.slice(2);
    const fault = process.env.JOB_APPLY_QA_TRACK_PORTAL_FAULT;
    if (!root || !jobId || !runId || (fault && !['drop_reply', 'unrelated_reply', 'unverified_upload'].includes(fault)))
        process.exit(2);
    void withTrackProcess(root, 'portal', owner => serve(root, jobId, runId, process.env.JOB_APPLY_QA_PORTAL_KEY ?? '', (fault || undefined), owner))
        .then(() => { if (process.connected)
        process.disconnect(); })
        .catch(() => process.exit(2));
}
