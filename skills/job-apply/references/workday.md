### Workday

**Characteristics:**
- Multi-page wizard with heavy JavaScript
- Non-standard UI components (custom dropdowns, date pickers)
- Requires a tenant-host account realm; use [Account Setup](../../account-setup/SKILL.md) for value-free local metadata

**Approach (visible browser first):**
1. For a standalone CAPTCHA outside account flows, check [owner permission](browser.md#application-captchas). If login, an account challenge, MFA, or account creation is required, pause for the user. Account Setup may configure redacted local metadata, but only the user handles the live account and macOS Keychain credential.
2. Navigate through "My Information" → "My Experience" → "Application Questions"
3. Read the visible form structure on each page
4. For dropdowns: open the field, read the visible options, then choose the supported value
5. For date fields: May need to click calendar icon, then select date
6. Use "Save and Continue" for intermediate steps, but stop before "Submit" or any equivalent final action
7. Upload the resume through the visible file control and verify the filename

**Special handling:**
- Workday dropdowns: Click field → wait → read the visible options → click the supported option
- Date pickers: Often format-sensitive, try MM/DD/YYYY
- Required fields marked with asterisk or red border after validation

**Legacy U.S. disability self-identification declines:**

After the saved disability answer matches the visible question and exact scope, and
current-use approval covers that answer for this form, resolve differently worded
decline choices with the bundled helper. Use it for a legacy saved answer without a
structured answer or consent intent. Put `fieldClass: "disability_status"`, the
string `savedValue`, and `optionLabels` (the labels of all visible, selectable
options in their observed order) in a private temporary JSON file. Run
`node "<plugin-root>/apps/companion/workday-decline-option.mjs" --input <private-file>`
and remove the file immediately. Keep the saved value and packet out of chat,
diagnostics, and progress.

An integer `optionIndex` identifies the one equivalent option in that zero-based
list. If the control and options still match the observation, select that option and
verify the selected state without asking for approval again. If the helper returns
`null`, fails, or the live control changed, leave the choice untouched until the
ambiguity is resolved. The lookup grants no permission to act on consent or
attestation controls.

---
