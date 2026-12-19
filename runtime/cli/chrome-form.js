import { randomBytes } from 'node:crypto';
// The handle, file identity and values remain private to the browser owner. A navigation
// invalidates the handle even if the new document has exactly the same URL and fields.
export async function captureChromeForm(page, config, jobRevision) {
    const challenge = randomBytes(16).toString('hex');
    return page.evaluateHandle(async ({ config, jobRevision, challenge }) => {
        const reject = () => { throw Error('Chrome requires a complete supported application'); };
        const form = document.forms[0] ?? reject();
        const button = form.querySelector('button[type=submit]') ?? reject();
        const fields = Array.from(form.elements).filter((x) => x instanceof HTMLInputElement || x instanceof HTMLSelectElement || x instanceof HTMLTextAreaElement);
        const files = fields.filter(x => x instanceof HTMLInputElement && x.type === 'file');
        const input = files[0];
        const file = input?.files?.[0] ?? reject();
        const digest = async (data) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
            .map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (files.length !== 1 || await digest(await file.arrayBuffer()) !== config.resumeSha256)
            reject();
        const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
        function read() {
            const accepted = form.querySelector('output') ?? reject();
            if (location.href !== config.posting || document.forms.length !== 1 || document.forms[0] !== form
                || form.action !== config.action || form.method !== 'post' || form.noValidate || form.target
                || button.form !== form || button.formNoValidate || button.type !== 'submit' || !visible(button)
                || button.disabled || button.name || button.hasAttribute('formaction') || button.hasAttribute('formmethod')
                || button.hasAttribute('formtarget') || form.querySelectorAll('button[type=submit]').length !== 1
                || document.querySelector(config.receiptSelector) || !visible(accepted)
                || accepted.innerText.trim() !== config.acceptanceText || input?.files?.length !== 1 || input.files[0] !== file
                || form.querySelector('iframe,[contenteditable=true]'))
                reject();
            const active = Array.from(form.elements).filter(x => x !== button && x !== accepted);
            if (active.length !== fields.length || fields.some((x, i) => x !== active[i] || !x.id
                || document.getElementById(x.id) !== x || x.disabled || !x.willValidate || !x.validity.valid
                || x.getAttribute('aria-invalid') === 'true' || (x !== input && (!x.name || !visible(x)))
                || (x instanceof HTMLInputElement && !['text', 'email', 'tel', 'url', 'number', 'file'].includes(x.type))
                || (x instanceof HTMLSelectElement && x.multiple)))
                reject();
            const controls = fields.map(x => ({ id: x.id,
                kind: x === input ? 'file' : x instanceof HTMLSelectElement ? 'choice' : 'text',
                value: x === input ? [file.name] : x instanceof HTMLSelectElement ? [x.value] : x.value,
            })).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
            const entries = fields.filter(x => x !== input).map(x => [x.name, x.value]);
            if (new Set(entries.map(([name]) => name)).size !== entries.length)
                reject();
            const observation = { destination: location.href, jobIdentity: document.querySelector('h1')?.innerText,
                finalControl: { id: button.id, label: button.innerText, enabled: true }, controls, complete: true,
                validation: { complete: true, invalidControlCount: 0 } };
            return { observation, entries };
        }
        const snapshot = read();
        const { destination, jobIdentity, finalControl, controls } = snapshot.observation;
        const serialized = JSON.stringify({ version: 1, destination, jobIdentity, finalControl, controls });
        const capturedAt = Date.now();
        const proof = JSON.stringify(['job-apply-browser-review-v1', challenge, capturedAt, config.jobId, jobRevision, serialized]);
        const browserProof = { challenge, capturedAt, digest: await digest(new TextEncoder().encode(proof).buffer) };
        function unchanged() {
            try {
                return JSON.stringify(read()) === JSON.stringify(snapshot);
            }
            catch {
                return false;
            }
        }
        let disarm = () => ({ invalid: [], submitted: false });
        return {
            button, snapshot, browserProof, unchanged,
            arm(token, deadline) {
                if (!unchanged() || Date.now() >= deadline)
                    reject();
                let clicked = false, submitted = false, marked = false;
                const invalid = new Set();
                const controller = new AbortController();
                const listen = { capture: true, signal: controller.signal };
                const original = window.fetch;
                // Only a synchronous fetch from this trusted submit event can carry the
                // one-use dispatch marker. Timers left over from earlier clicks cannot.
                const click = (e) => {
                    if (!e.isTrusted || clicked || !e.composedPath().includes(button) || Date.now() >= deadline || !unchanged()) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        return;
                    }
                    clicked = true;
                };
                window.addEventListener('click', click, listen);
                window.addEventListener('invalid', e => {
                    if (clicked && !submitted && e.isTrusted) {
                        const field = fields.find(x => x === e.target);
                        if (field && !field.validity.valid)
                            invalid.add(field.id);
                    }
                }, listen);
                window.addEventListener('submit', e => {
                    if (!clicked || submitted || !e.isTrusted || e.target !== form || e.submitter !== button
                        || invalid.size || Date.now() >= deadline || !unchanged()) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        return;
                    }
                    submitted = true;
                    window.fetch = (resource, init) => {
                        const request = new Request(resource, init);
                        if (marked || e.eventPhase === Event.NONE || controller.signal.aborted || Date.now() >= deadline
                            || request.url !== config.action || request.method !== 'POST')
                            return Promise.reject(Error('Unapproved request'));
                        marked = true;
                        const headers = new Headers(request.headers);
                        headers.set('x-job-apply-attempt', token);
                        return original.call(window, request, { headers, redirect: 'error' });
                    };
                }, listen);
                disarm = () => {
                    controller.abort();
                    if (submitted)
                        window.fetch = original;
                    const blocked = fields.filter(x => !x.validity.valid).map(x => x.id);
                    const verified = clicked && !submitted && location.href === config.posting && document.forms[0] === form
                        && invalid.size === blocked.length && blocked.every(id => invalid.has(id));
                    return { invalid: verified ? blocked : [], submitted: submitted && marked };
                };
            },
            finish: () => disarm(),
        };
    }, { config, jobRevision, challenge });
}
