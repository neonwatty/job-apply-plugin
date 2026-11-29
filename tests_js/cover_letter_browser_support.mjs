import assert from 'node:assert/strict';
import { buildReadinessPacket } from '../apps/companion/readiness-packet.mjs';
import { forms } from './job_track_ashby_replay_support.mjs';

const coverLetter = { id: 'cover-letter', role: 'textbox', required: true, label: 'Cover letter' };

export async function coverLetterReplay(browser, attempt, authorize) {
  const page = await browser.newPage();
  try {
    await page.route('**/*', route => route.abort());
    await page.setContent(`
      <form data-submissions="0">
        <fieldset>
          <label>Full name<input required></label>
          <label>Email address<input required type="email"></label>
          <label>Resume<input required type="file"></label>
          <label>Cover letter<textarea required></textarea></label>
          <button type="button">Continue</button>
        </fieldset>
        <section hidden>
          <h1>Review application</h1>
          <button type="submit">Submit application</button>
        </section>
      </form>
      <script>
        const form = document.querySelector('form');
        form.addEventListener('submit', event => {
          event.preventDefault();
          form.dataset.submissions = String(Number(form.dataset.submissions) + 1);
        });
        form.querySelector('button').addEventListener('click', () => {
          if (form.reportValidity()) {
            form.querySelector('fieldset').hidden = true;
            form.querySelector('section').hidden = false;
          }
        });
      </script>
    `);
    const decision = await authorize(['fill_canonical_profile', 'upload_managed_resume', 'paste_cover_letter', 'navigate_non_final']);
    assert.equal(decision.authorized, true);
    assert.ok(decision.operations.includes('paste_cover_letter'));
    await page.getByLabel('Full name').fill('Fictional Applicant');
    await page.getByLabel('Email address').fill('fictional@example.invalid');
    await page.getByLabel('Resume').setInputFiles(attempt.resume.path);
    const field = page.getByLabel(coverLetter.label, { exact: true });
    await field.fill(attempt.coverLetter.text);
    assert.ok(await field.inputValue() === attempt.coverLetter.text, 'Form text differs from the approved letter');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('heading', { name: 'Review application' }).waitFor();
    assert.equal(await page.locator('form').getAttribute('data-submissions'), '0');
    const controls = [...forms, coverLetter];
    const { readinessInput } = buildReadinessPacket({
      attemptRevision: attempt.job.revision, platformFamily: 'ashby', observationRevision: 1, complete: true,
      inventories: [{ controls: controls.map(({ id, role, required }) => ({ id, role, required })) }],
      verifiedStates: controls.map(({ id, role }) => ({ id, state: role === 'file' ? 'accepted' : 'complete' })),
      adapterState: 'accessible', uploadCapability: 'available', validationErrorControlIds: [], finalControlState: 'available',
    });
    return readinessInput;
  } finally { await page.close(); }
}
