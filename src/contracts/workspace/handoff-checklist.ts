import { signInActions } from './sign-in-actions.js';
import { member, requireCondition as check } from './answer-session-fields.js';
import { JobsError } from './values.js';
import type { Value } from './values.js';

// Closed field/action categories keep applicant values and form wording out of sessions.
const handoffActionCodes = [
  ...Object.keys(signInActions),
  'resume_upload', 'passport_country', 'country_of_residence', 'age_over_18',
  'profile_fact', 'saved_answer', 'required_question', 'cover_letter', 'consent_choice',
  'sign_in', 'verification', 'captcha', 'browser_control', 'other_required_field',
] as const;

export function validateHandoffChecklist(value: Value): void {
  if (!Array.isArray(value) || value.length > 32) throw new JobsError('handoff checklist must be a bounded list');
  check(value.every(item => member(item, handoffActionCodes)), 'handoff checklist contains an unsupported action');
}
