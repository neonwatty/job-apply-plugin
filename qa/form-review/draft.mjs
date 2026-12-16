import { chromium } from 'playwright';
import { createHash, randomUUID } from 'node:crypto';

const html = `<!doctype html><title>Fictional studio</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'">
<label>Name <input id="name" required></label>
<label>City <input id="city" required></label>
<label>Portfolio available?
<select id="portfolio" required><option></option><option>Yes</option><option>No</option></select></label>
<label hidden>Portfolio URL <input id="url" type="url" required disabled></label>
<label>Specialty <input id="specialty"></label>
<label>Nickname <input id="nickname"></label>
<label>Résumé <input id="resume" required type="file"></label>
<label>Cover letter <input id="letter" type="file"></label>`;

const hash = value => createHash('sha256').update(value).digest('hex');
const files = new Map(['resume', 'letter'].map(id => [id, {
  name: id + '.txt', mimeType: 'text/plain', buffer: Buffer.from('Fictional studio document ' + id)
}]));
export const documents = Object.fromEntries([...files].map(([id, file]) => [id, hash(file.buffer)]));

export async function openDraft() {
  const browser = await chromium.launch({ headless: true, handleSIGINT: false, handleSIGTERM: false, env: { PATH: process.env.PATH } });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.setContent(html);
    const identity = randomUUID();
    await page.evaluate(id => {
      const select = document.querySelector('select');
      const url = document.querySelector('#url');
      select.onchange = () => {
        url.disabled = select.value !== 'Yes';
        url.parentElement.hidden = url.disabled;
      };
      document.proof = { id, edits: 0, mutations: 0 };
      for (const event of ['input', 'change']) {
        document.addEventListener(event, () => document.proof.edits++, true);
      }
      new MutationObserver(records => document.proof.mutations += records.length)
        .observe(document, { subtree: true, attributes: true, characterData: true, childList: true });
    }, identity);
    let invalid = false;
    context.on('page', () => { invalid = true; });
    page.on('framenavigated', () => { invalid = true; });

    async function inspect() {
      const snapshot = await page.evaluate(async () => {
        const controls = [];
        for (const node of document.querySelectorAll('input,select,textarea,button')) {
          if (!node.checkVisibility()) continue;
          const files = [];
          for (const file of node.files ?? []) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            files.push({ name: file.name, bytes: [...bytes] });
          }
          controls.push({
            id: node.id, label: node.labels[0].firstChild.textContent.trim(),
            type: node.type, required: node.required, disabled: node.disabled,
            value: node.files ? undefined : node.value, valid: node.validity.valid, files
          });
        }
        return { ...document.proof, controls };
      });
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
        if (!['observe', 'verify'].includes(action) || args.length !== 1 || args[0] !== frozen) {
          throw Error('Read only or stale');
        }
        const snapshot = await inspect();
        if (hash(JSON.stringify(snapshot)) !== frozen) throw Error('Changed draft');
        const { controls, ...proof } = snapshot;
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
      const [id, value] = args;
      const control = snapshot.controls.find(item => item.id === id);
      if (action !== 'set' || args.length !== 2 || !control || typeof value !== 'string' ||
          value.length > 200) throw Error('Invalid edit');
      const field = page.locator('#' + id);
      if (control.type === 'file') {
        if (!files.has(value)) throw Error('Unknown synthetic file');
        await field.setInputFiles(files.get(value));
      } else if (control.type === 'select-one') {
        if (!['Yes', 'No'].includes(value)) throw Error('Unknown choice');
        await field.selectOption(value);
      } else {
        await field.fill(value);
      }
      return { writes: ++writes };
    }
    return { request, close: () => browser.close(), version: browser.version() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
