import { execFile } from 'node:child_process';
import { createHash, randomBytes, X509Certificate } from 'node:crypto';
import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fixtureReviewAdapter, tabActivationScript } from './normal_handoff_tab_adapter.mjs';
import { greenhouseAnswers, greenhouseQuestionFields, greenhouseStepScript } from './normal_handoff_greenhouse_variant.mjs';
import { leverExpected, leverFormFields, leverPostingDetails, leverResume } from './normal_handoff_lever_variant.mjs';

export const fictionalFacts = Object.freeze({ name: 'Avery Example', email: 'avery@example.invalid', phone: '2025550142' });
export const fictionalResume = Buffer.from('Avery Example\nSynthetic systems engineer\n');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const opaque = () => randomBytes(32).toString('hex');
const exec = promisify(execFile);

export async function fixtureCertificate(root) {
  const keyPath = join(root, 'fixture.key'), certPath = join(root, 'fixture.pem');
  const config = join(root, 'fixture-openssl.cnf');
  await writeFile(config, '[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=127.0.0.1\n[ext]\nsubjectAltName=IP:127.0.0.1\n', { mode: 0o600 });
  await exec('openssl', ['req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-config', config, '-keyout', keyPath, '-out', certPath], { timeout: 15000 });
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  const spki = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
  return { key, cert, spki };
}

function html(job, mode, session, multistep, lever) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional application</title>
<h1 id="stage">${lever ? 'Job posting' : 'Application'}</h1><h2 id="posting">Fictional Systems Engineer · ${job}</h2>
${lever ? leverPostingDetails : ''}
<form method="post" action="/jobs/${job}/submit" autocomplete="off">
  <section id="contact" aria-label="Contact and résumé">
  ${lever ? leverFormFields : `
  <label for="name">Full name</label><input id="name" name="name" required>
  <label for="email">Email</label><input id="email" name="email" type="email" required>
  <label for="phone">Phone</label><input id="phone" name="phone" type="tel" required>
  ${mode === 'missing' ? '<label for="missing">Missing certification</label><input id="missing" required>' : ''}
  ${mode === 'consent' ? '<label for="agreement">Fresh legal consent</label><input id="agreement" type="checkbox" required>' : ''}
  <label for="resume">Résumé</label><input id="resume" type="file">
  <output id="attachment" role="status"></output><input type="hidden" id="upload" name="upload">
  `}
  </section>
  ${multistep ? greenhouseQuestionFields : ''}
  ${session ? `<input type="hidden" name="session" value="${session}"><input type="hidden" name="permit" id="permit">` : ''}
  <button id="continue" type="button">${multistep ? 'Continue to role questions' : 'Review application'}</button>
  <button id="submit" type="submit" hidden>${lever ? 'Submit my application' : 'Submit application'}</button>
</form>
<style>#phone { color: transparent; text-shadow: 0 0 8px #222; }</style>
<script>
  const form=document.querySelector('form'), file=document.querySelector('#resume');
  document.querySelector('#phone')?.style.setProperty('color', 'transparent');
  document.querySelector('#phone')?.style.setProperty('text-shadow', '0 0 8px #222');
  const attachment=document.querySelector('#attachment'), upload=document.querySelector('#upload');
  ${greenhouseStepScript}
  file.addEventListener('change', async () => {
    upload.value=''; attachment.textContent='';
    const current=file.files[0]; if (!current) return;
    const response=await fetch('/jobs/${job}/upload', {method:'POST',body:current
      ${session ? `,headers:{'X-Fixture-Page-Session':'${session}'}` : ''}});
    const result=await response.json();
    if (response.ok && file.files[0] === current) {
      upload.value=result.upload; attachment.textContent='Accepted: '+current.name;
    }
  });
  document.querySelector('#continue').addEventListener('click', () => {
    if (!form.reportValidity() || !upload.value) return;
    if (advanceToQuestions()) return;
    document.querySelector('#contact').hidden=false;
    document.querySelector('#phone')?.style.setProperty('color', '');
    document.querySelector('#phone')?.style.setProperty('text-shadow', '');
    document.querySelector('#stage').textContent='Review application';
    document.querySelector('#continue').hidden=true; document.querySelector('#submit').hidden=false;
  });
  ${session ? tabActivationScript('/jobs/' + job + '/adapter/' + session) : ''}
</script></html>`;
}

async function requestBody(request, maximum = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maximum) throw Error('Fixture payload too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function startNormalPortal(root, tls, jobs,
  { controlKey = opaque(), existingTab = false, greenhouseVariant = {}, platformFamily = 'greenhouse' } = {}) {
  const lever = platformFamily === 'lever';
  if ((!lever && platformFamily !== 'greenhouse') || (lever && Object.keys(greenhouseVariant).length))
    throw Error('Invalid fictional portal family');
  const expectedAnswers = new Map(Object.entries(greenhouseVariant).map(([job, mode]) => {
    if (!jobs.includes(job) || !Object.hasOwn(greenhouseAnswers, mode)) throw Error('Invalid fictional Greenhouse variant');
    return [job, greenhouseAnswers[mode]];
  }));
  const records = new Map(jobs.map(job => [job, { requests: 0, acceptedCount: 0, accepted: null }]));
  const uploads = new Map(), permits = new Map(), armed = new Map();
  const reviews = fixtureReviewAdapter(existingTab);
  const tabAdapter = existingTab && reviews;
  const behaviors = new Map();
  const journal = join(root, 'normal-portal-journal.json');
  let activate, origin;
  const save = () => writeFile(journal, JSON.stringify(Object.fromEntries(records)), { mode: 0o600, flush: true });
  async function dispatch(incoming) {
    const { jobId, attempt } = incoming;
    if (!records.has(jobId) || !/^[a-f0-9]{64}$/.test(attempt) || armed.has(attempt) || (!activate && !tabAdapter))
      throw Error('Invalid fixture activation');
    armed.set(attempt, jobId);
    const permit = opaque();
    const acceptance = incoming.attachment.acceptance;
    const session = tabAdapter ? uploads.get(acceptance)?.session : undefined;
    const authorize = () => permits.set(permit, { jobId, attempt, deadline: incoming.deadline, session, acceptance });
    try { return await (tabAdapter ? tabAdapter.activate(incoming, session, permit, authorize) : activate(incoming, permit, authorize)); }
    finally { permits.delete(permit); }
  }
  await save();
  const handle = async (request, response) => {
    const json = (code, value) => {
      response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(value));
    };
    try {
      if (request.headers.host !== new URL(origin).host) return json(403, {});
      const path = request.url;
      const adapterPath = tabAdapter && /^\/jobs\/([a-z0-9-]+)\/adapter\/([a-f0-9]{64})$/.exec(path ?? '');
      if (adapterPath) {
        const [, job, session] = adapterPath;
        if (!tabAdapter.attached(job, session) || request.headers['sec-fetch-site'] !== 'same-origin') return json(403, {});
        if (request.method === 'GET' && tabAdapter.stream(job, session, response)) return;
        if (request.method !== 'POST' || request.headers.origin !== origin) return json(403, {});
        const result = JSON.parse((await requestBody(request, 32768)).toString('utf8'));
        if (result?.status === 'review') {
          if (uploads.get(result.acceptance)?.session !== session || result.observation?.destination !== origin + '/jobs/' + job)
            return json(409, {});
          const acknowledgment = tabAdapter.recordReview(session, { observation: result.observation, acceptance: result.acceptance });
          return acknowledgment ? json(200, { acknowledgment }) : json(409, {});
        }
        return json(tabAdapter.report(session, result, records.get(job).accepted) ? 200 : 409, {});
      }
      if (request.method === 'POST' && ['/__normal/activate', '/__normal/verify', '/__normal/review',
        '/__normal/begin-review', '/__normal/bind-review'].includes(path)) {
        if (request.headers['x-job-apply-fixture-key'] !== controlKey) return json(403, {});
        const incoming = JSON.parse((await requestBody(request, 262144)).toString('utf8'));
        const { jobId, attempt } = incoming;
        if (records.has(jobId)) {
          if (path.endsWith('/begin-review')) return json(200, reviews.begin(jobId, incoming.attemptRevision));
          if (path.endsWith('/bind-review')) return json(200, reviews.bind(incoming));
          if (path.endsWith('/review')) return json(200, reviews.currentReview(incoming));
        }
        if (!records.has(jobId) || !/^[a-f0-9]{64}$/.test(attempt)) return json(409, {});
        if (path.endsWith('/verify')) {
          const accepted = records.get(jobId).accepted;
          if (accepted?.attempt !== attempt) return json(200, null);
          return json(200, behaviors.get(jobId) === 'wrong-proof' ? { ...accepted, attempt: opaque() } : accepted);
        }
        if (!existingTab && !reviews.matchesActivation(incoming)) return json(200, { status: 'not_sent' });
        return json(200, await dispatch(incoming));
      }
      const match = /^\/jobs\/([a-z0-9-]+)(?:\/(upload|submit))?$/.exec(path ?? '');
      const [, job, action] = match ?? [];
      const record = records.get(job);
      if (!record) return json(404, {});
      if (request.method === 'GET' && !action) {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" });
        return response.end(html(job, behaviors.get(job), tabAdapter ? tabAdapter.open(job) : null, expectedAnswers.has(job), lever));
      }
      if (request.method !== 'POST' || request.headers.origin !== origin) return json(403, {});
      if (action === 'upload') {
        const session = request.headers['x-fixture-page-session'];
        if (tabAdapter && !tabAdapter.attached(job, session)) return json(403, {});
        const bytes = await requestBody(request);
        if (!bytes.equals(lever ? leverResume : fictionalResume)) return json(409, {});
        const upload = opaque();
        uploads.set(upload, { job, session, digest: 'sha256:' + digest(bytes) });
        return json(200, { upload });
      }
      if (action !== 'submit') return json(404, {});
      record.requests++;
      const body = new URLSearchParams((await requestBody(request)).toString('utf8'));
      const answers = expectedAnswers.get(job) ?? {};
      const expected = lever ? leverExpected : { ...fictionalFacts, ...answers };
      const names = [...Object.keys(expected), 'upload', ...(tabAdapter ? ['permit', 'session'] : [])].sort();
      const permit = tabAdapter ? body.get('permit') : request.headers['x-job-apply-browser-permit'];
      const binding = permits.get(permit);
      permits.delete(permit);
      const upload = uploads.get(body.get('upload'));
      const valid = binding?.jobId === job && Date.now() < binding.deadline && !record.accepted
        && JSON.stringify([...body.keys()].sort()) === JSON.stringify(names)
        && body.get('upload') === binding.acceptance && upload?.job === job
        && (!tabAdapter || upload.session === binding.session && body.get('session') === binding.session)
        && Object.entries(expected).every(([name, value]) => body.get(name) === value);
      if (valid) {
        record.acceptedCount++;
        record.accepted = { jobId: job, attempt: binding.attempt, confirmation: 'sha256:' + opaque(), attachmentDigest: upload.digest };
        if (lever || expectedAnswers.has(job)) {
          const submitted = Object.keys(expected).sort().map(name => [name, body.get(name)]);
          record.answersDigest = 'sha256:' + digest(JSON.stringify(submitted));
        }
      }
      await save();
      if (!valid) return json(409, {});
      if (behaviors.get(job) === 'lost') {
        // Start the HTTP response so the browser cannot replay a POST after a connection reset.
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': 1024 });
        response.write('<!doctype html>');
        return setTimeout(() => response.destroy(), 30);
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      const confirmation = record.accepted.confirmation;
      const observed = tabAdapter ? `<script>void fetch('/jobs/${job}/adapter/${binding.session}', {method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({permit:'${permit}',status:'confirmed',
        confirmation:document.querySelector('#confirmation').textContent})});</script>` : '';
      response.end(`<!doctype html><h1>Application confirmed</h1><p id="job">${job}</p><output id="confirmation">${confirmation}</output>${observed}`);
    } catch {
      if (!response.headersSent) json(500, {});
      else response.destroy();
    }
  };
  const server = tls ? httpsServer(tls, handle) : httpServer(handle);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = `${tls ? 'https' : 'http'}://127.0.0.1:${server.address().port}`;
  let closing;
  return { origin, platformFamily, controlKey, journal, records, behaviors, dispatch, existingTab, setActivator: operation => { activate = operation; },
    ...(existingTab ? {} : { openPinnedReview: reviews.open, recordPinnedReview: reviews.recordReview,
      disconnectPinnedReview: reviews.disconnect }),
    close: () => closing ??= new Promise((resolve, reject) => {
      reviews.close();
      server.close(error => error ? reject(error) : resolve());
    }) };
}
