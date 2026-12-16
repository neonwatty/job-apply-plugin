const head = `<!doctype html><title>Fictional studio</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'">`;
const profile = `<label>Name <input id="name" required></label>
<label>City <input id="city" required></label>
<label>Portfolio available?
<select id="portfolio" required><option></option><option>Yes</option><option>No</option></select></label>
<label hidden>Portfolio URL <input id="url" type="url" required disabled></label>`;
const details = `<label>Specialty <input id="specialty"></label>
<label>Nickname <input id="nickname"></label>
<label>Remote experience <input type="checkbox" id="remote"></label>
<label>Résumé <input id="resume" required type="file"><output>empty</output></label>
<label>Cover letter <input id="letter" type="file"><output>empty</output></label>`;

export function layout(stepped) {
  if (!stepped) return head + '<section data-page="all">' + profile + details + '</section>';
  return head + `<fieldset data-page="profile"><legend>Contact</legend>
    ${profile}<button type="button">Next</button></fieldset>
    <article data-page="details" hidden><h1>Work samples</h1>
    ${details.replace('id="specialty"', 'id="name"')}</article>`;
}

export function setup(id) {
  const select = document.querySelector('select');
  select.onchange = () => {
    const previous = document.querySelector('#url');
    const url = previous.cloneNode();
    previous.replaceWith(url);
    url.disabled = select.value !== 'Yes';
    url.parentElement.hidden = url.disabled;
  };
  document.querySelector('button')?.addEventListener('click', event => {
    event.target.closest('fieldset').inert = true;
    event.target.remove();
    document.querySelector('article').hidden = false;
  });
  for (const field of document.querySelectorAll('input[type=file]')) {
    field.onchange = () => {
      const file = field.files[0];
      field.nextElementSibling.textContent = !file ? 'empty' : file.name === 'failed.txt' ? 'rejected' : 'accepted';
    };
  }
  // This fictional portal resets specialty when the experience category changes.
  document.querySelector('#remote').onchange = () => {
    document.querySelector('article #name, #specialty').value = '';
  };
  document.proof = { id, edits: 0, mutations: 0 };
  for (const event of ['input', 'change']) {
    document.addEventListener(event, () => document.proof.edits++, true);
  }
  new MutationObserver(records => document.proof.mutations += records.length)
    .observe(document, { subtree: true, attributes: true, characterData: true, childList: true });
}

// Build a fresh verifier inventory from the current rendered document, including
// the retained, read-only first step. Never infer earlier values from writes.
export async function readDocument() {
  const controls = [];
  const generation = document.proof.mutations + 1;
  const pages = [];
  for (const group of document.querySelectorAll('[data-page]')) {
    if (!group.checkVisibility()) continue;
    const page = group.dataset.page;
    pages.push({ id: page, generation, current: true });
    for (const node of group.querySelectorAll('input,select,textarea')) {
      if (!node.checkVisibility()) continue;
      const files = [];
      for (const file of node.files ?? []) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        files.push({ name: file.name, bytes: [...bytes] });
      }
      controls.push({
        id: page + '.' + node.id, page, generation, key: node.id,
        label: node.closest('label').firstChild.textContent.trim(),
        role: ({ file: 'file', checkbox: 'checkbox', 'select-one': 'combobox' })[node.type] ?? 'textbox',
        required: node.required, accessible: !node.disabled, editable: !group.inert,
        value: node.files ? undefined : node.type === 'checkbox' ? node.checked : node.value,
        valid: node.validity.valid, files, upload: node.files ? node.nextElementSibling.textContent : undefined
      });
    }
  }
  return { ...document.proof, pages, controls, final: !document.querySelector('button') };
}
