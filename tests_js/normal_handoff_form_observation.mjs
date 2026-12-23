// This function runs in the fixture page, both in Playwright and in the retained tab script.
export function inspectFixtureForm({ review, activation }) {
  const form = document.querySelector('form');
  const final = document.querySelector('#submit');
  if (!form || !(final instanceof HTMLButtonElement) || final.form !== form
    || (review && (form !== review.form || final !== review.final))) return null;
  const fields = [...Element.prototype.querySelectorAll.call(form, 'input:not([type=hidden]):not([type=radio]):not(:disabled), select:not(:disabled)')].map(input => ({
    id: input.id,
    role: input.type === 'file' ? 'file' : input.type === 'checkbox' ? 'checkbox' : input instanceof HTMLSelectElement ? 'combobox' : 'textbox',
    required: input.type === 'file' || input.required,
    verified: input.type === 'file' ? document.querySelector('#attachment').textContent === 'Accepted: ' + input.files[0]?.name && !!document.querySelector('#upload').value
      : input.type === 'checkbox' ? input.checked : input.value.trim().length > 0 && input.validity.valid,
    exact: input.type === 'file' ? [...input.files].map(file => file.name) : input.type === 'checkbox' ? input.checked
      : input instanceof HTMLSelectElement ? [...input.selectedOptions].map(option => option.value) : input.value,
    visuallyMasked: input.type === 'tel' && getComputedStyle(input).color === 'rgba(0, 0, 0, 0)',
  }));
  const elements = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'elements').get.call(form);
  const radioGroups = new Map();
  for (const radio of elements) {
    if (!(radio instanceof HTMLInputElement) || radio.type !== 'radio' || radio.matches(':disabled')) continue;
    if (!radio.name) return null;
    const group = radioGroups.get(radio.name) ?? [];
    group.push(radio);
    radioGroups.set(radio.name, group);
  }
  const radioInventory = [];
  for (const [name, radios] of radioGroups) {
    const selected = radios.filter(radio => radio.checked).map(radio => radio.value);
    fields.push({ id: name, role: 'radiogroup', required: radios.some(radio => radio.required),
      verified: selected.length === 1 && radios.every(radio => radio.validity.valid), exact: selected });
    // Wire values alone cannot detect changes to unanswered groups or unchecked options.
    radioInventory.push([name, radios.map(radio => [
      radio.id, radio.value, radio.required, [...radio.labels].map(label => label.textContent.trim()),
    ])]);
  }
  const observed = { fields, radioInventory: JSON.stringify(radioInventory),
    posting: document.querySelector('#posting').textContent, stage: document.querySelector('#stage').textContent,
    final: { id: final.id, label: final.textContent, enabled: !final.hidden && !final.disabled },
    destination: location.href, action: final.hasAttribute('formaction') ? final.formAction : form.action,
    upload: document.querySelector('#upload').value };
  if (!activation) return observed;
  if (Date.now() >= activation.deadline || JSON.stringify(observed) !== JSON.stringify(activation.form)) return false;
  review.form.requestSubmit(review.final);
  return true;
}
