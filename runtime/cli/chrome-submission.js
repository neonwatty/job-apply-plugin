import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { openSubmissionBrowser } from './native-live-submission.js';
import { captureChromeForm } from './chrome-form.js';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const marker = 'x-job-apply-attempt';
function requireState(condition) {
    if (!condition)
        throw Error('The approved Chrome application cannot be verified');
}
// Host-supplied Playwright transport. No browser endpoint, profile, claim or
// delivery assertion is read from a file, tool argument or the application page.
export function launchSubmissionChrome(chromium, options = {}) {
    return chromium.launch({ ...options, channel: 'chrome', headless: options.headless ?? false });
}
function matchesPayload(request, entries, upload) {
    try {
        const body = JSON.parse(request.postData() ?? '');
        return Object.keys(body).length === 2 && body.upload === upload && body.fields
            && !Array.isArray(body.fields) && Object.keys(body.fields).length === entries.length
            && entries.every(([name, value]) => Object.hasOwn(body.fields, name) && body.fields[name] === value);
    }
    catch {
        return false;
    }
}
async function responseText(request) {
    const response = await request.response();
    if (!response?.ok() || response.url() !== request.url() || response.fromServiceWorker()
        || request.redirectedFrom() || request.redirectedTo())
        return null;
    const value = await response.text();
    return value.length <= 4096 && value.trim() ? value : null;
}
/**
 * Own one isolated, single-document, same-origin Chrome application. Bind before
 * navigation. The host must obtain config from the selected posting and managed
 * résumé, and supply authorized answers privately. No authority to approve here.
 */
export async function openChromeSubmission(browser, storeRoot, binding) {
    const config = Object.freeze({ ...binding });
    const { posting, jobId, action, upload } = config;
    const origin = new URL(posting).origin;
    requireState(browser.browserType().name() === 'chromium' && config.employer.trim()
        && config.acceptanceText.trim() && config.receiptSelector.trim() && /^[0-9a-f]{64}$/.test(config.resumeSha256)
        && new Set([posting, action, upload]).size === 3 && [posting, action, upload].every(url => {
        const u = new URL(url);
        return u.protocol === 'https:' && u.href === url && !u.hash && !u.username && !u.password && u.origin === origin;
    }));
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    // A route sees only the initial request of a browser redirect chain.
    // Admit the upload only through the fetch that rejects redirects up front.
    const uploadToken = randomBytes(32).toString('hex');
    await page.addInitScript(({ upload, marker, uploadToken }) => {
        const send = window.fetch.bind(window);
        window.fetch = (resource, init) => {
            const request = new Request(resource, init);
            if (request.url !== upload || request.method !== 'POST')
                return send(request);
            const headers = new Headers(request.headers);
            headers.set(marker, uploadToken);
            return send(request, { headers, redirect: 'error' });
        };
    }, { upload, marker, uploadToken });
    let documentLoaded = false, sealed = false, compromised = false;
    let attachment;
    let dispatch;
    let delivered;
    let draft, selection;
    let repairable = [];
    let ownerOnly = false, busy = false;
    let ownerMarker;
    async function exclusive(operation) {
        requireState(!busy && !ownerOnly);
        busy = true;
        try {
            return await operation();
        }
        finally {
            busy = false;
        }
    }
    const close = () => context.close();
    const current = () => !compromised && !page.isClosed() && context.pages().length === 1;
    const unchanged = () => current() && page.url() === posting;
    context.on('page', extra => { compromised = true; void extra.close().catch(() => { }); });
    page.on('crash', () => { compromised = true; });
    page.on('frameattached', () => { compromised = true; });
    await context.routeWebSocket('**/*', socket => socket.close());
    // Default deny, including during repairs and between reviews. A pending timer
    // from a previous click cannot borrow a later click's single-use authorization.
    async function routeRequest(route) {
        const request = route.request();
        if (current() && request.frame() === page.mainFrame() && !request.redirectedFrom()) {
            if (!documentLoaded && request.isNavigationRequest() && request.method() === 'GET' && request.url() === posting) {
                documentLoaded = true;
                return route.continue();
            }
            if (!sealed && !request.isNavigationRequest() && request.method() === 'GET'
                && new URL(request.url()).origin === origin && ['stylesheet', 'font', 'script', 'image'].includes(request.resourceType()))
                return route.continue();
            if (unchanged() && request.method() === 'POST' && request.resourceType() === 'fetch') {
                if (!sealed && !attachment && request.url() === upload && request.headers()[marker] === uploadToken) {
                    const bytes = request.postDataBuffer();
                    if (bytes && hash(bytes) === config.resumeSha256) {
                        const headers = { ...request.headers() };
                        delete headers[marker];
                        attachment = responseText(request).catch(() => null);
                        return route.continue({ headers });
                    }
                }
                if (ownerOnly && ownerMarker && request.url() === action && request.headers()[marker] === ownerMarker) {
                    ownerMarker = undefined;
                    const headers = { ...request.headers() };
                    delete headers[marker];
                    return route.continue({ headers });
                }
                const permit = dispatch;
                if (permit && !delivered && request.url() === action && request.headers()[marker] === permit.marker) {
                    const uploadId = await attachment;
                    if (uploadId && matchesPayload(request, permit.entries, uploadId) && !permit.signal.aborted
                        && dispatch === permit && !delivered && unchanged() && Date.now() < permit.deadline) {
                        const headers = { ...request.headers() };
                        delete headers[marker];
                        dispatch = undefined;
                        delivered = { claimId: permit.claimId, receipt: responseText(request).catch(() => null) };
                        const sent = route.continue({ headers });
                        permit.released();
                        return sent;
                    }
                }
            }
        }
        if (request.method() !== 'GET' || request.isNavigationRequest())
            compromised = true;
        await route.abort();
    }
    await context.route('**/*', route => routeRequest(route).catch(async () => {
        compromised = true;
        await route.abort().catch(() => { });
    }));
    const host = {
        async activate(attempt, signal) {
            const handle = draft;
            const deadline = Date.parse(attempt.useBefore);
            if (!handle || !unchanged() || delivered || dispatch || signal.aborted || attempt.jobId !== jobId
                || attempt.reviewFingerprint !== selection?.reviewFingerprint)
                return null;
            const token = randomBytes(32).toString('hex');
            const entries = await handle.evaluate(value => value.snapshot.entries);
            const button = await handle.evaluateHandle(value => value.button);
            let finished = false;
            let release;
            const released = new Promise(resolve => { release = resolve; });
            const stop = () => { dispatch = undefined; };
            try {
                if (signal.aborted || Date.now() + 2500 >= deadline)
                    return null;
                signal.addEventListener('abort', stop, { once: true });
                const until = Math.min(deadline, Date.now() + 2500);
                await handle.evaluate((value, args) => value.arm(args.token, args.until), { token, until });
                if (signal.aborted || !unchanged())
                    return null;
                dispatch = { marker: token, claimId: attempt.claimId, deadline: until, signal, entries, released: release };
                await button.click({ timeout: 2200, noWaitAfter: true });
                const result = await handle.evaluate(value => value.finish());
                finished = true;
                if (result.submitted)
                    await Promise.race([released, delay(1000, undefined, { signal })]);
                stop();
                if (signal.aborted || !current())
                    return null;
                if (delivered)
                    return { status: 'dispatched' };
                if (!result.invalid.length || !unchanged())
                    return null;
                repairable = result.invalid;
                return { status: 'blocked_before_dispatch', invalidControlIds: result.invalid };
            }
            finally {
                stop();
                signal.removeEventListener('abort', stop);
                if (!finished)
                    await handle.evaluate(value => value.finish()).catch(() => { });
                await button.dispose().catch(() => { });
                await handle.dispose().catch(() => { });
                draft = undefined;
            }
        },
        async receipt(attempt, signal) {
            if (!current() || !delivered || delivered.claimId !== attempt.claimId || attempt.jobId !== jobId)
                return null;
            const receipt = await delivered.receipt;
            if (!receipt || !/^[a-z0-9][a-z0-9._:-]{11,255}$/i.test(receipt) || signal.aborted || !current())
                return null;
            const url = origin + new URL(posting).pathname.replace(/\/$/, '') + '/confirmation';
            const heading = 'Thank you for applying to ' + config.employer + '!';
            const matched = await page.evaluate(({ url, heading, selector, receipt }) => {
                const visible = (node) => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
                const titles = document.querySelectorAll('h1');
                const ids = document.querySelectorAll(selector);
                return location.href === url && !document.forms.length && titles.length === 1 && visible(titles[0])
                    && titles[0].innerText.trim() === heading && ids.length === 1 && visible(ids[0]) && ids[0].innerText === receipt;
            }, { url, heading, selector: config.receiptSelector, receipt });
            return matched && current() && page.url() === url && !signal.aborted
                ? { ...attempt, confirmation: 'sha256:' + hash(JSON.stringify([url, heading, receipt])) } : null;
        },
    };
    try {
        const operations = await openSubmissionBrowser(storeRoot, host);
        const agent = {
            async fingerprint(jobRevision) {
                requireState(unchanged() && !dispatch && !delivered && await attachment);
                sealed = true;
                selection = undefined;
                await draft?.dispose();
                draft = await captureChromeForm(page, config, jobRevision);
                const packet = await draft.evaluate(x => ({ observation: x.snapshot.observation, browserProof: x.browserProof }));
                selection = { jobId, jobRevision, ...await operations.fingerprint({ jobId, jobRevision, ...packet }) };
                return { ...selection };
            },
            async submit(approvalId) {
                requireState(selection && draft && unchanged() && !dispatch && !delivered && await draft.evaluate(x => x.unchanged()));
                repairable = [];
                try {
                    return await operations.submit(approvalId, selection);
                }
                finally {
                    selection = undefined;
                }
            },
            async correct(answers) {
                const state = await operations.inspect(jobId);
                requireState(unchanged() && state.status === 'validation_recovery_required' && 'remainingCorrections' in state && state.remainingCorrections
                    && repairable.length && answers.size === repairable.length && repairable.every(id => answers.get(id)?.trim()));
                const fields = await page.locator('form input,form textarea').evaluateAll(nodes => nodes.map(node => {
                    const field = node;
                    return { id: field.id, editable: ['text', 'email', 'url', 'tel', 'textarea'].includes(field.type)
                            && !field.readOnly && !field.disabled && !field.validity.valid && field.getClientRects().length > 0 };
                }));
                const corrections = repairable.map(id => {
                    const index = fields.findIndex(field => field.id === id && field.editable);
                    requireState(index >= 0);
                    return { index, id, answer: answers.get(id) };
                });
                repairable = [];
                for (const { index, id, answer } of corrections) {
                    const field = await page.locator('form input,form textarea').nth(index).elementHandle();
                    try {
                        requireState(unchanged() && await field.evaluate((node, id) => (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) && node.id === id
                            && !node.validity.valid && !node.readOnly && !node.disabled
                            && ['text', 'email', 'url', 'tel', 'textarea'].includes(node.type), id));
                        await field.fill(answer);
                        requireState(await field.inputValue() === answer);
                    }
                    finally {
                        await field.dispose();
                    }
                }
            },
        };
        return {
            page, close,
            fingerprint: (revision) => exclusive(() => agent.fingerprint(revision)),
            correct: (answers) => exclusive(() => agent.correct(answers)),
            submit: (approval) => exclusive(() => agent.submit(approval)),
            verify: () => exclusive(() => operations.verify(jobId)),
            // Owner UI only. The host must retire automation access to the page before
            // transferring it. Do not remove the route or release queued requests.
            handoffToOwner: () => exclusive(async () => {
                const state = await operations.inspect(jobId);
                requireState((state.status === 'no_agent_attempt' || state.status === 'validation_recovery_required')
                    && await attachment && unchanged() && !dispatch && !delivered);
                ownerOnly = sealed = true;
                selection = undefined;
                repairable = [];
                await draft?.dispose();
                draft = undefined;
                ownerMarker = randomBytes(32).toString('hex');
                await page.evaluate(({ posting, action, marker, token }) => {
                    const form = document.forms[0];
                    const button = form?.querySelector('button[type=submit]');
                    if (!form || !button || location.href !== posting || form.action !== action)
                        throw Error('Owner handoff requires the original application');
                    const send = window.fetch.bind(window);
                    let click;
                    let used = false;
                    window.addEventListener('click', event => {
                        click = event.isTrusted && event.composedPath().includes(button) ? event : undefined;
                        setTimeout(() => { click = undefined; }, 0);
                    }, true);
                    window.addEventListener('submit', event => {
                        if (!click || !event.isTrusted || event.target !== form || event.submitter !== button
                            || used || location.href !== posting || form.action !== action)
                            return;
                        click = undefined;
                        window.fetch = (resource, init) => {
                            const request = new Request(resource, init);
                            if (event.eventPhase === Event.NONE || used || request.url !== action || request.method !== 'POST')
                                return Promise.reject(Error('Owner submission requires a direct form action'));
                            used = true;
                            const headers = new Headers(request.headers);
                            headers.set(marker, token);
                            return send(request, { headers, redirect: 'error' });
                        };
                        setTimeout(() => { window.fetch = send; }, 0);
                    }, true);
                }, { posting, action, marker, token: ownerMarker });
            }),
        };
    }
    catch (error) {
        await close();
        throw error;
    }
}
