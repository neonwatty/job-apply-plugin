export const recoverySteps = {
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

export function parkingMessage(reason: Block): string {
  return (reason === 'captcha' ? 'Application paused. ' : 'Sign-in paused. ') + recoverySteps[reason];
}

// A pre-claim pause has no attempt or session. Match only a complete, known
// final reminder line for display. Never expose note text or derive permission.
const reminders = new Map((Object.keys(recoverySteps) as Block[]).map(reason =>
  [parkingMessage(reason), recoverySteps[reason]]));
export function parkedReminder(notes: string | null): string | undefined {
  return notes ? reminders.get(notes.slice(notes.lastIndexOf('\n') + 1)) : undefined;
}

export const signInActions: Record<string,string> = Object.fromEntries(
  Object.entries(recoverySteps).map(([key, label]) => ['sign_in_' + key, label]));
