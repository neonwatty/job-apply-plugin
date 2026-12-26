export const recoverySteps = {
  browser: 'Check the selected browser and fallback choice. Keep the draft open and check again.',
  profile: 'Open the intended browser profile. Sign in only if the site requires it, then check again.',
  draft: 'Check the original tab, draft and attachments before continuing.',
  login: 'Sign in on the job site.',
  signup: 'Create an account on the job site.',
  captcha: 'Complete the CAPTCHA on the job site.',
  phone: 'Verify your phone on the job site.',
  security: 'Complete the password, identity or multi-factor check yourself.',
  consent: 'Review additional access or required marketing consent.',
  identity: 'Check the signed-in account and approved address.',
  destination: 'Confirm the job site and original posting.',
  permission: 'Check Authentication permissions in Settings.',
  email: 'Complete email verification on the job site.',
  interrupted: 'Check whether sign-in or registration already succeeded before resuming.',
  tabs: 'Finish an open draft or free an agent tab.',
} as const;
export type Block = keyof typeof recoverySteps;

function pausePrefix(revision: bigint): string {
  return 'Application paused (revision ' + revision + '). ';
}

export function parkingMessage(reason: Block, revision: bigint): string {
  return pausePrefix(revision) + recoverySteps[reason];
}

// Show only a known last line written for this pause. Never project free-form
// notes or let a reminder from a previous selection authorize any action.
export function parkedReminder(notes: string | null, revision: bigint): string | undefined {
  if (!notes) return undefined;
  const last = notes.slice(notes.lastIndexOf('\n') + 1);
  // Recognize the original reminder without rewriting existing job notes.
  const previousProfileStep = 'Open the intended browser profile, sign in there yourself and check again.';
  if (last === pausePrefix(revision) + previousProfileStep) return recoverySteps.profile;
  const reason = (Object.keys(recoverySteps) as Block[]).find(key => parkingMessage(key, revision) === last);
  return reason && recoverySteps[reason];
}

export const reminderGates = new Map([
  ['login', ['login-required', 'sign_in']],
  ['signup', ['account-creation-required', 'sign_in']],
  ['captcha', ['captcha-required', 'captcha']],
  ['email', ['email-verification-required', 'verification']],
  ['security', ['mfa-required', 'verification']],
]);

export const signInActions: Record<string,string> = Object.fromEntries(
  Object.entries(recoverySteps).map(([key, label]) => ['sign_in_' + key, label]));
