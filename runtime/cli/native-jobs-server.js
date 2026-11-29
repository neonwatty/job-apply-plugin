import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { JobsService } from "../workspace-core/jobs.js";
import { jobsHttp, apiError } from "../workspace-core/jobs-http.js";
import { NativeJobsRepository } from "../store/native-jobs.js";
import { once } from "node:events";
import { withNativeStore } from "../store/native-store-provider.js";
import { coverLetterRequestMaxBytes, coverLetterRequestPath } from '../contracts/workspace/cover-letters.js';
const maxBody = 64 * 1024;
// Candidate facts permit 256 KiB, plus the revision envelope.
const maxFacts = 320 * 1024;
const maxUpload = 4 * Math.ceil(10 * 1024 * 1024 / 3) + maxBody;
const args = process.argv.slice(2);
if (args.length !== 4 || args[0] !== "--root" || args[2] !== "--native-lock") {
    throw new Error("usage: native-jobs-server --root /prepared/store --native-lock /artifact.node");
}
const windows = process.platform === 'win32';
const ownerDisconnected = new AbortController();
if (windows) {
    // Listen before the first Store operation so shutdown also works during startup.
    if (process.connected === false)
        ownerDisconnected.abort();
    process.once('disconnect', () => ownerDisconnected.abort());
}
// Windows Store writes require the explicitly selected addon scope for the life of the server.
await withNativeStore(args[1], args[3], async (provider) => {
    const repository = new NativeJobsRepository(args[1], provider);
    const service = new JobsService(repository);
    await service.list();
    if (ownerDisconnected.signal.aborted)
        return;
    const storeMode = existsSync(join(args[1], '.native-store-clone')) ? 'native-store-clone' : 'native-jobs-fixture';
    const token = randomBytes(32).toString("base64url");
    let origin = "";
    async function serve(request, response) {
        const send = (result) => {
            response.writeHead(result.status, { "Content-Type": result.contentType ?? "application/json", "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff", "Connection": "close",
                ...(result.disposition ? { "Content-Disposition": result.disposition } : {}) });
            response.end(result.body);
        };
        const fail = (status, code, message) => send(apiError(status, code, message));
        try {
            if (request.headers.host !== new URL(origin).host)
                return fail(403, "host_rejected", "request host is not the workspace");
            const actual = Buffer.from(request.headers.authorization ?? ""), expected = Buffer.from(`Bearer ${token}`);
            if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
                return fail(401, "token_rejected", "workspace token is missing or invalid");
            if (!["GET", "POST", "PATCH"].includes(request.method))
                return fail(405, "method_rejected", "method not allowed");
            const path = request.url ?? "";
            if (!path.startsWith("/api/") || path.includes("?") || path.includes("#"))
                return fail(404, "not_found", "route not found");
            try {
                decodeURIComponent(path);
            }
            catch {
                return fail(400, "request_error", "request path is invalid");
            }
            let body = "";
            if (request.method !== "GET") {
                if (request.headers.origin !== origin)
                    return fail(403, "origin_rejected", "request origin is not the workspace");
                if (request.headers["content-type"] !== "application/json")
                    return fail(415, "request_error", "Content-Type must be application/json");
                const length = request.headers["content-length"];
                if (!length || !/^\d+$/.test(length))
                    return fail(411, "request_error", "a valid Content-Length is required");
                const limit = path === "/api/resumes/import" || /^\/api\/resumes\/[^/]+\/(replace|adopt)$/.test(path) ? maxUpload
                    : /^\/api\/resume-facts\/[^/]+$/.test(path) ? maxFacts
                        : coverLetterRequestPath.test(path) ? coverLetterRequestMaxBytes : maxBody;
                if (Number(length) > limit)
                    return fail(413, "request_error", "request body is too large");
                request.setTimeout(30_000, () => request.destroy());
                const chunks = [];
                let size = 0;
                for await (const chunk of request) {
                    size += chunk.length;
                    if (size > limit)
                        return fail(413, "request_error", "request body is too large");
                    chunks.push(Buffer.from(chunk));
                }
                if (size !== Number(length))
                    return fail(400, "request_error", "request body length differs");
                try {
                    body = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
                }
                catch {
                    return fail(400, "request_error", "body must be UTF-8 JSON");
                }
            }
            send(await jobsHttp(service, repository, request.method, path, body, { storeMode }));
        }
        catch {
            fail(503, "store_unavailable", "native Store service is unavailable");
        }
    }
    const inFlight = new Set();
    const server = createServer((request, response) => {
        const operation = serve(request, response);
        inFlight.add(operation);
        const settled = () => { inFlight.delete(operation); };
        void operation.then(settled, settled);
    });
    server.requestTimeout = 30_000;
    server.headersTimeout = 30_000;
    server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (!address || typeof address === "string")
            throw new Error("native service did not bind");
        origin = `http://127.0.0.1:${address.port}`;
        process.stdout.write(JSON.stringify({ origin, url: `${origin}/#token=${token}` }) + "\n");
    });
    function stop() {
        if (!windows)
            server.closeAllConnections();
        server.close();
    }
    for (const signal of ["SIGINT", "SIGTERM"])
        process.on(signal, stop);
    ownerDisconnected.signal.addEventListener('abort', stop, { once: true });
    await once(server, "close");
    // A client can disconnect while its request is still writing.
    if (windows)
        await Promise.allSettled(inFlight);
    if (process.connected)
        process.disconnect();
});
