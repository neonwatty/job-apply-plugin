import { chromium } from 'playwright';
import { createHash, randomUUID } from 'node:crypto';

import { layout, setup, readDocument } from './layout.mjs';
import { buildReviewedPacket } from '../../apps/companion/readiness-packet.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const files = new Map(['resume', 'letter'].map(id => [id, {
  name: id + '.txt', mimeType: 'text/plain', buffer: Buffer.from('Fictional studio document ' + id)
}]));
export const documents = Object.fromEntries([...files].map(([id, file]) => [id, hash(file.buffer)]));

// Inert fault fixtures never read an external path.
files.set('replacement', { ...files.get('letter'), buffer: Buffer.from('Different fictional document') });
files.set('failed', { ...files.get('letter'), name: 'failed.txt' });

export async function openDraft(mode = 'single') {
  const browser = await chromium.launch({ headless: true, handleSIGINT: false, handleSIGTERM: false, env: { PATH: process.env.PATH } });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    if (!['single', 'steps'].includes(mode)) throw Error('Unknown layout');
    await page.setContent(layout(mode === 'steps'));
    const identity = randomUUID();
    await page.evaluate(setup, identity);
    let invalid = false;
    context.on('page', () => { invalid = true; });
    page.on('framenavigated', () => { invalid = true; });

    async function inspect() {
      const snapshot = await page.evaluate(readDocument);
      if (invalid || snapshot.id !== identity || context.pages().length !== 1 ||
          context.pages()[0] !== page) throw Error('Lost document');
      for (const control of snapshot.controls) {
        control.files = control.files.map(({ name, bytes }) => ({ name, sha256: hash(Buffer.from(bytes)) }));
      }
      return snapshot;
    }

    let frozen;
    let reads = 0;
    let writes = 0;
    async function request([action, ...args]) {
      if (frozen) {
        if (!['observe', 'verify', 'audit'].includes(action) || args.length !== (action === 'audit' ? 2 : 1) || args[0] !== frozen) {
          throw Error('Read only or stale');
        }
        const snapshot = await inspect();
        if (hash(JSON.stringify(snapshot)) !== frozen) throw Error('Changed draft');
        const { controls, ...proof } = snapshot;
        if (action === 'audit') {
          if (!reads) throw Error('Observe first');
          reads++;
          const observationRevision = writes + 1;
          const common = { draft: identity, attemptRevision: 1, observationRevision };
          return buildReviewedPacket({
            current: { ...common, writer: 'filler', platformFamily: mode === 'steps' ? 'workday' : 'lever',
              pages: snapshot.pages },
            observation: { ...common, verifier: 'observer', pages: snapshot.pages,
              complete: snapshot.final, adapterState: 'accessible', uploadCapability: 'available',
              finalControlState: snapshot.final ? 'available' : 'unavailable', validationErrorControlIds: [],
              fields: controls.map(field => ({ ...field, observationRevision })) },
            sources: JSON.parse(args[1])
          });
        }
        if (action === 'observe') reads++;
        return { frozen, ...proof, reads, writes, controls: action === 'observe' ? controls : undefined };
      }
      const snapshot = await inspect();
      if (action === 'view' && !args.length) return snapshot;
      if (action === 'freeze' && !args.length) {
        frozen = hash(JSON.stringify(snapshot));
        const { controls, ...proof } = snapshot;
        return { frozen, ...proof, reads, writes };
      }
      if (action === 'next' && !args.length && !snapshot.final) {
        await page.getByRole('button', { name: 'Next' }).click();
        return { writes: ++writes };
      }
      const [id, value] = args;
      const control = snapshot.controls.find(item => item.id === id);
      if (action !== 'set' || args.length !== 2 || !control?.editable || typeof value !== 'string' ||
          value.length > 200) throw Error('Invalid edit');
      const field = page.locator('[data-page=' + control.page + '] #' + control.key);
      if (control.role === 'file') {
        if (!files.has(value)) throw Error('Unknown synthetic file');
        await field.setInputFiles(files.get(value));
      } else if (control.role === 'combobox') {
        if (!['Yes', 'No'].includes(value)) throw Error('Unknown choice');
        await field.selectOption(value);
      } else {
        if (control.role === 'checkbox') {
          if (!['true', 'false'].includes(value)) throw Error('Boolean required');
          await field.setChecked(value === 'true');
        } else await field.fill(value);
      }
      return { writes: ++writes };
    }
    return { request, close: () => browser.close(), version: browser.version() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
