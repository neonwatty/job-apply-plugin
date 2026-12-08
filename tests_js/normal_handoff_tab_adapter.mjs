import { randomBytes, randomUUID } from 'node:crypto';

const token = () => randomBytes(32).toString('hex');
const id = /^[a-f0-9]{64}$/;

export function fixtureReviewAdapter(existingTab) {
  const sessions = new Map();
  const attempts = new Map();
  const sending = new Map();
  const connected = page => Boolean(existingTab ? page?.response : page?.open);
  function begin(jobId, attemptRevision) {
    if (typeof attemptRevision !== 'string' || !/^[1-9][0-9]{0,29}$/.test(attemptRevision)) return false;
    const previous = attempts.get(jobId);
    if (previous && BigInt(attemptRevision) < BigInt(previous.attemptRevision)) return false;
    if (previous?.attemptRevision !== attemptRevision) attempts.set(jobId, { attemptRevision });
    return true;
  }
  function open(jobId) {
    const session = token();
    sessions.set(session, { jobId, attemptRevision: attempts.get(jobId)?.attemptRevision, open: true });
    return session;
  }
  function stream(jobId, session, response) {
    const page = sessions.get(session);
    if (!page || page.jobId !== jobId || page.response) return false;
    page.response = response;
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    response.write(': waiting for exact review activation\n\n');
    response.on('close', () => { delete page.response; });
    return true;
  }
  function attached(jobId, session) {
    return id.test(session ?? '') && sessions.get(session)?.jobId === jobId;
  }
  function recordReview(session, review) {
    const page = sessions.get(session);
    if (!connected(page) || page.review || !page.attemptRevision
      || attempts.get(page.jobId)?.attemptRevision !== page.attemptRevision) return null;
    page.review = review;
    page.reference = token();
    page.acknowledgment = 'review-' + randomUUID();
    return page.acknowledgment;
  }
  function bind({ jobId, attemptRevision, jobRevision, acknowledgment }) {
    const current = attempts.get(jobId);
    if (!current || (existingTab ? typeof acknowledgment !== 'string' || !/^review-[0-9a-f-]{36}$/.test(acknowledgment)
      : acknowledgment !== undefined)
      || typeof jobRevision !== 'string' || current.attemptRevision !== attemptRevision
      || jobRevision !== String(BigInt(attemptRevision) + 1n)) return null;
    const candidates = [...sessions.values()].filter(page => page.jobId === jobId && page.attemptRevision === attemptRevision
      && (!existingTab || page.acknowledgment === acknowledgment) && connected(page) && page.review);
    if (candidates.length !== 1) return null;
    const [page] = candidates;
    if (current.binding) return current.binding.page === page ? current.binding.reference : null;
    current.binding = { jobRevision, reference: page.reference, page };
    return page.reference;
  }
  function retained({ jobId, attemptRevision, jobRevision, reference }) {
    const current = attempts.get(jobId);
    if (current?.attemptRevision !== attemptRevision || !current?.binding) return null;
    const { binding } = current;
    return binding.jobRevision === jobRevision && binding.reference === reference && connected(binding.page) ? binding.page : null;
  }
  function currentReview(proof) {
    return retained(proof)?.review ?? null;
  }
  function matchesActivation(incoming, session) {
    const page = incoming.review && retained(incoming.review);
    return Boolean(page && (!existingTab || sessions.get(session) === page) && page.jobId === incoming.jobId
      && page.review.acceptance === incoming.attachment.acceptance
      && JSON.stringify(page.review.observation) === JSON.stringify(incoming.observation));
  }
  async function activate(incoming, session, permit, authorize) {
    const page = sessions.get(session);
    if (!page?.response || !matchesActivation(incoming, session) || Date.now() >= incoming.deadline)
      return { status: 'not_sent' };
    return new Promise(resolve => {
      const settle = result => {
        clearTimeout(timer);
        sending.delete(permit);
        resolve(result);
      };
      const timer = setTimeout(() => settle({ status: 'uncertain' }), Math.min(5500, incoming.deadline - Date.now()));
      sending.set(permit, { session, settle });
      authorize();
      page.response.write('data: ' + JSON.stringify({ observation: incoming.observation,
        acceptance: incoming.attachment.acceptance, deadline: incoming.deadline, permit }) + '\n\n');
    });
  }
  function report(session, result, accepted) {
    const pending = sending.get(result?.permit);
    if (!pending || pending.session !== session) return false;
    if (result.status === 'not_sent' && !accepted) pending.settle({ status: 'not_sent' });
    else if (result.status === 'confirmed' && accepted?.confirmation === result.confirmation)
      pending.settle({ status: 'confirmed', confirmation: result.confirmation });
    else return false;
    return true;
  }
  function close() {
    for (const page of sessions.values()) page.response?.end();
    sessions.clear();
  }
  function disconnect(session) {
    const page = sessions.get(session);
    if (page) page.open = false;
  }
  return { begin, open, stream, attached, recordReview, bind, currentReview, matchesActivation, activate, report, disconnect, close };
}

export function tabActivationScript(endpoint) {
  return `
  const endpoint = ${JSON.stringify(endpoint)};
  const exact = values => JSON.stringify(values.sort((left,right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  function matchesWireFields(final, controls) {
    const submitted = [...new FormData(form, final)].map(([id, value]) => ({ id, value }));
    const expected = controls.flatMap(({ id, kind, value }) => kind === 'text' ? [{ id, value }]
      : kind === 'choice' ? value.map(value => ({ id, value })) : []);
    expected.push({ id: 'permit', value: '' }, { id: 'session', value: endpoint.split('/').at(-1) },
      { id: 'upload', value: upload.value });
    return exact(submitted) === exact(expected);
  }
  function observe(final) {
    if (!(final instanceof HTMLButtonElement) || final.type !== 'submit' || final.form !== form) return null;
    const destination = location.href + '/submit';
    const action = final.hasAttribute('formaction') ? final.formAction : form.action;
    const method = final.hasAttribute('formmethod') ? final.formMethod : form.method;
    const controls = [...Element.prototype.querySelectorAll.call(form, 'input:not([type=hidden]):not([type=radio]):not(:disabled), select:not(:disabled)')]
      .map(field => {
        if (field instanceof HTMLSelectElement) return { id: field.id, kind: 'choice', value: [...field.selectedOptions].map(option => option.value) };
        const kind = field.type === 'file' ? 'file' : field.type === 'checkbox' ? 'check' : 'text';
        return { id: field.id, kind, value: kind === 'file' ? [...field.files].map(item => item.name) : kind === 'check' ? field.checked : field.value };
      });
    for (const group of Element.prototype.querySelectorAll.call(form, 'fieldset[data-fixture-radio]')) {
      const selected = [...group.querySelectorAll('input[type=radio]:checked:not(:disabled)')].map(radio => radio.value);
      controls.push({ id: group.id, kind: 'choice', value: selected });
    }
    const complete = HTMLFormElement.prototype.checkValidity.call(form) && !controls.some(control => control.id === 'agreement') && !!file.files[0] &&
      attachment.textContent === 'Accepted: ' + file.files[0].name && !!upload.value &&
      document.querySelector('#stage').textContent === 'Review application' && form.action === destination && action === destination &&
      method === 'post' && matchesWireFields(final, controls);
    return {complete,destination:location.href,jobIdentity:document.querySelector('#posting').textContent,controls,
      finalControl:{id:final.id,label:final.textContent,enabled:!final.hidden&&!final.disabled}};
  }
  const stream = new EventSource(endpoint);
  document.querySelector('#continue').addEventListener('click', async () => {
    const observation=observe(document.querySelector('#submit'));
    if (!observation?.complete || !observation.finalControl.enabled) return;
    const recorded=await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({status:'review',observation,acceptance:upload.value})});
    if (recorded.ok) {
      const {acknowledgment}=await recorded.json();
      const heading=document.querySelector('#stage');
      heading.dataset.reviewAck=acknowledgment;
      heading.dataset.reviewRecorded='true';
    }
  });
  stream.onmessage = event => {
    const {observation,acceptance,deadline,permit}=JSON.parse(event.data);
    const final=document.querySelector('#submit');
    const current=observe(final);
    if (!current?.complete || !current.finalControl.enabled || upload.value !== acceptance || Date.now() >= deadline ||
      current.destination !== observation.destination || current.jobIdentity !== observation.jobIdentity ||
      current.finalControl.id !== observation.finalControl.id || current.finalControl.label !== observation.finalControl.label ||
      exact(current.controls) !== exact(observation.controls)) {
      void fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({permit,status:'not_sent'})});
      return;
    }
    stream.close();
    document.querySelector('#permit').value=permit;
    HTMLFormElement.prototype.requestSubmit.call(form, final);
  };
  `;
}
