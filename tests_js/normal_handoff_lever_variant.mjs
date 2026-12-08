import { readFileSync } from 'node:fs';

const scenario = new URL('../qa/scenarios/lever-complete-profile/', import.meta.url);
const profile = JSON.parse(readFileSync(new URL('profile.json', scenario), 'utf8'));
const fixture = JSON.parse(readFileSync(new URL('../qa/fixtures/lever-application-2026-08-v1/fixture.json', import.meta.url), 'utf8'));
const controls = new Map(fixture.steps[0].controls.map(control => [control.id, control]));
export const leverResume = readFileSync(new URL(profile.resumePath, scenario));
export const leverFacts = { name: profile.name, email: profile.email, phone: profile.phone };
export const leverContactFields = [['contact.full_name', 'name'], ['contact.email', 'email'], ['contact.phone', 'phone']];
export const leverAnswers = {
  'contact.location': [profile.location.city, profile.location.state, profile.location.country].join(', '),
  'profile.linkedin': 'https://profiles.example.invalid/avery-replay',
  'source.discovery_radio': 'Career site',
};
export const leverAnswerKey = field => 'simulator-lever-' + field;
export const leverExpected = {
  ...Object.fromEntries(leverContactFields.map(([field, fact]) => [field, leverFacts[fact]])),
  ...leverAnswers,
};

const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function field(id, { type = 'text', required = controls.get(id).required } = {}) {
  const control = controls.get(id);
  const label = escapeHtml(control.label), requiredAttribute = required ? ' required' : '';
  if (control.role === 'combobox') {
    const options = control.choices.map(choice => '<option>' + escapeHtml(choice) + '</option>').join('');
    return `<label for="${id}">${label}</label><select id="${id}" name="${id}"${requiredAttribute}><option value="">Choose a location</option>${options}</select>`;
  }
  if (control.role === 'radiogroup') {
    const options = control.choices.map(choice =>
      `<label><input type="radio" name="${id}" value="${escapeHtml(choice)}"${requiredAttribute}>${escapeHtml(choice)}</label>`).join('');
    return `<fieldset id="${id}" data-fixture-radio><legend>${label}</legend>${options}</fieldset>`;
  }
  return `<label for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}"${requiredAttribute}>`;
}

export const leverPostingDetails = `
<article aria-label="Job description">
  <p>Fictional Engineering · Product Engineering · Full-time</p>
  <h3>What you’ll do</h3>
  <p>Build fictional tools for project teams and make routine systems easier to operate.</p>
  <h3>How we work</h3>
  <p>Share technical decisions with the team, review changes together, and document operating procedures.</p>
  <p>This simulator posting uses a fictional candidate and a project-owned local application.</p>
</article>`;
export const leverFormFields = `
<h2>Apply for this job</h2>
<label for="resume">${escapeHtml(controls.get('resume.file').label)}</label><input id="resume" type="file">
<output id="attachment" role="status"></output><input type="hidden" id="upload" name="upload">
<h3>Contact information</h3>
${field('contact.full_name')}${field('contact.email', { type: 'email' })}${field('contact.phone', { type: 'tel' })}${field('contact.location')}
<h3>Links</h3>
${field('profile.linkedin', { type: 'url' })}
<h3>Additional information</h3>
${field('source.discovery_radio', { required: true })}`;

export async function seedLeverAnswers({ cli, file }) {
  for (const [field, value] of Object.entries(leverAnswers)) {
    await cli('store', 'answer-put', '--input', await file({
      key: leverAnswerKey(field), question: controls.get(field).label, state: 'confirmed', scope: { simulator: 'lever' }, value,
    }));
  }
}
