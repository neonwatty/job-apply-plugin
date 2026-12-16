import { chromium } from 'playwright';
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { layout, setup, readDocument } from './layout.mjs';
import { startStore } from './store.mjs';
import { buildReviewedPacket } from '../../apps/companion/readiness-packet.mjs';
import { openReview } from '../../apps/companion/form-correction.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const files = new Map(['resume', 'letter'].map(id => [id, {
  name: id + '.txt', mimeType: 'text/plain', buffer: Buffer.from('Fictional studio document ' + id)
}]));
export const documents = Object.fromEntries([...files].map(([id, file]) => [id, hash(file.buffer)]));
files.set('replacement', { ...files.get('letter'), buffer: Buffer.from('Different fictional document') });
files.set('failed', { ...files.get('letter'), name: 'failed.txt' });

function check(condition) {
  if (!condition) throw Error('Invalid fixture action or stale review');
}

export async function openDraft(mode = 'single', directory) {
  const browser = await chromium.launch({ headless: true, handleSIGINT: false, handleSIGTERM: false, env: { PATH: process.env.PATH } });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    check(['single', 'steps'].includes(mode));
    const platformFamily = mode === 'steps' ? 'workday' : 'lever';
    await page.setContent(layout(mode === 'steps'));
    const identity = randomUUID();
    await page.evaluate(setup, identity);
    let invalid = false;
    context.on('page', () => { invalid = true; });
    page.on('framenavigated', () => { invalid = true; });

    async function inspect() {
      const snapshot = await page.evaluate(readDocument);
      check(!invalid && snapshot.id === identity && context.pages().length === 1 && context.pages()[0] === page);
      for (const control of snapshot.controls) {
        control.files = control.files.map(({ name, bytes }) => ({ name, sha256: hash(Buffer.from(bytes)) }));
      }
      return snapshot;
    }

    let frozen, store, sources, review, report, stored;
    let reads = 0;
    let writes = 0;
    let round = 0;
    let observed = false;
    const fingerprint = snapshot => hash(JSON.stringify([snapshot, round]));
    const binding = () => ({ directory, draft: identity, attemptRevision: store?.attemptRevision ?? 1,
      writer: 'filler', platformFamily });

    function evidence(snapshot, facts) {
      const observationRevision = writes + round + 1;
      const common = { draft: identity, attemptRevision: binding().attemptRevision, observationRevision };
      return {
        current: { ...common, writer: 'filler', platformFamily, pages: snapshot.pages,
          session: { stored, pending: [], checklist: [] } },
        observation: { ...common, verifier: 'observer', pages: snapshot.pages, complete: snapshot.final,
          adapterState: 'accessible', uploadCapability: 'available',
          finalControlState: snapshot.final ? 'available' : 'unavailable', validationErrorControlIds: [],
          fields: snapshot.controls.map(field => ({ ...field, observationRevision })) },
        sources: facts
      };
    }

    async function fill(control, value) {
      check(control?.editable && typeof value === 'string' && value.length <= 200);
      const field = page.locator('[data-page=' + control.page + '] #' + control.key);
      if (control.role === 'file') {
        check(files.has(value));
        await field.setInputFiles(files.get(value));
      } else if (control.role === 'combobox') {
        check(['Yes', 'No'].includes(value));
        await field.selectOption(value);
      } else if (control.role === 'checkbox') {
        check(['true', 'false'].includes(value));
        await field.setChecked(value === 'true');
      } else await field.fill(value);
      writes++;
    }

    async function freeze(initialize) {
      if (directory) {
        check(store);
        stored = await store.session();
        review = await openReview({ ...binding(), initialize });
      }
      round++;
      observed = false;
      report = undefined;
      const snapshot = await inspect();
      frozen = fingerprint(snapshot);
      const { controls, ...proof } = snapshot;
      return { frozen, ...proof, reads, writes };
    }

    async function validate() {
      await store.check();
      const snapshot = await inspect();
      check(fingerprint(snapshot) === frozen && isDeepStrictEqual(await store.session(), stored));
      return evidence(snapshot, sources);
    }

    async function edit(id, source, target) {
      await store.check();
      const control = (await inspect()).controls.find(item => item.id === id);
      const { observationRevision, ...original } = target;
      check(control && isDeepStrictEqual({ ...control, generation: original.generation }, original));
      if (control.role === 'file') check(documents[source.document] === source.sha256);
      await fill(control, control.role === 'file' ? source.document : String(source.value));
    }

    async function request([action, ...args]) {
      if (frozen) {
        check(args[0] === frozen && args.length === (action === 'audit' && !directory ? 2 : 1));
        const snapshot = await inspect();
        check(fingerprint(snapshot) === frozen);
        const { controls, ...proof } = snapshot;
        if (action === 'audit') {
          check(observed && !report);
          reads++;
          if (!directory) return buildReviewedPacket(evidence(snapshot, JSON.parse(args[1])));
          report = review.audit(evidence(snapshot, sources));
          return report;
        }
        if (action === 'correct') {
          check(report?.correctable.length);
          await review.correct({ validate, edit });
          return freeze(false);
        }
        if (action === 'handoff') {
          check(report);
          return review.handoff({ validate, send: store.handoff });
        }
        check(['observe', 'verify'].includes(action));
        if (action === 'observe') {
          observed = true;
          reads++;
        }
        return { frozen, ...proof, reads, writes, controls: action === 'observe' ? controls : undefined };
      }
      if (action === 'authorize') {
        check(directory && !store && args.length === 1 && !writes);
        const facts = JSON.parse(args[0]);
        const name = facts.find(item => item.key === 'name' && item.page === (mode === 'steps' ? 'profile' : 'all'));
        check(typeof name?.value === 'string' && name.value.trim() && name.authorized === true && name.verified === true);
        for (const item of facts.filter(item => item.role === 'file' && item.policy === 'eligible')) {
          check(item.document === item.key && documents[item.key] === item.sha256);
        }
        store = await startStore(directory, platformFamily, files.get('resume').buffer, name.value);
        sources = facts;
        return { authorized: true };
      }
      const snapshot = await inspect();
      if (action === 'view' && !args.length) return snapshot;
      check(!directory || store);
      if (action === 'freeze' && !args.length) return freeze(true);
      if (action === 'next' && !args.length && !snapshot.final) {
        await page.getByRole('button', { name: 'Next' }).click();
        return { writes: ++writes };
      }
      const [id, value] = args;
      check(action === 'set' && args.length === 2);
      await fill(snapshot.controls.find(item => item.id === id), value);
      return { writes };
    }
    async function close() {
      try { await store?.close(); } finally { await browser.close(); }
    }
    return { request, close, version: browser.version() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
