### Greenhouse

**Characteristics:**
- Single long-form page with sections
- Clear field labels
- Often has "Add another" for work history/education
- May be embedded in an iframe on a company career site
- A direct Greenhouse job application is account-free. A `my.greenhouse.io` request is a distinct optional passwordless flow owned by [Account Setup](../../account-setup/SKILL.md).

For an embedded application, verify the visible employer, role and posting against the approved page and the embedded recipient before sharing data. Check the frame's employer and job identity against the posting, including the job identifier where available. An anchor that scrolls to the form does not establish who receives the data. Stop on ambiguity or mismatch and follow [campaign destination checks](application-automation.md#campaign-answer-check).

Read the controls in the actual form frame. Compare each visible label and its required marker with the control's native `required` and `aria-required` attributes. A plain accessible name and an absent native attribute can accompany a starred label and `aria-required="true"`. Reinspect conflicts. If the frame cannot be read, keep the inventory incomplete and preserve the draft.

**Approach (visible browser first):**
1. Navigate to the application URL in the host-managed visible browser
2. Read the visible form; if an embedded form is inaccessible, follow the [browser fallback rules](browser.md) or leave it for the user
3. Fill from top to bottom
4. **Phone country code**: Select the country code supported by the confirmed applicant phone number and country; never assume United States or +1. Ask if those facts conflict.
5. For work history sections:
   - Fill most recent position
   - Click "Add another" if form allows and user has more history
6. Education section similar pattern
7. Handle custom questions at bottom
8. Upload the resume through the visible file control and confirm the filename
9. Stop before the final "Submit Application" button, give a value-free field-name/status summary, and follow the [Review handoff](application.md)

**Field patterns:**
- Standard `<input>` and `<select>` elements
- `#first_name`, `#last_name`, `#email`, `#phone` common IDs
- `.field-container` or `.field` wrapping each question
