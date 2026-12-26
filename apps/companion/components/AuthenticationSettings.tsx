import { signInFlags, signInPreferences, validAccounts } from '../../../src/contracts/workspace/sign-in-permissions';
import type { ProfileSnapshot } from './facts-model';

type Flag = typeof signInFlags[number];
const descriptions: Record<Flag, [string, string]> = {
  allowGoogleSignIn: ['Allow Google sign-in', 'Use only one clearly matching approved account already signed in to Google in Chrome. Basic profile sharing needs separate permission.'],
  shareGoogleProfile: ['Share basic Google profile', 'Share only your name, email address and profile picture with the job site.'],
  createJobAccounts: ['Create job-site accounts', 'Allow signup on the selected job site, including combined sign-in and registration.'],
  allowGmailCodes: ['Use Gmail verification codes', 'Read only a matching job-site code for an active challenge in the approved mailbox. Excludes Google security and account recovery.'],
};

export function AuthenticationSettings({ base, disabled, manual, save, draft, setDraft }: {
  base: ProfileSnapshot;
  disabled: boolean;
  manual: boolean;
  draft: string;
  setDraft: (value:string) => void;
  save: (key: Flag | 'approvedGoogleAccounts', value: boolean | string[], label: string) => Promise<boolean>;
}) {
  const grants = signInPreferences(base.profile, base.provenance);
  const accounts = grants.approvedGoogleAccounts;
  const proposed = [...accounts, draft.trim()];
  const valid = validAccounts(proposed);
  return <section className="workspace-panel lab-panel" aria-label="Authentication">
    <h2>Authentication</h2>
    <p>{manual && <strong>Manual sign-in is on. Saved sign-in permissions are paused. </strong>}
      These permissions apply only to one approved Guided application at a time. You handle new sign-ins in queues and scheduled runs.
      Marketing and additional access always require your decision.</p>
    <fieldset className="settings-group" disabled={disabled}>
      <legend>Approved Google accounts</legend>
      {accounts.map(address => <div className="button-row" key={address}>
        <span>{address}</span>
        <button type="button" className="secondary" aria-label={'Remove ' + address}
          onClick={() => void save('approvedGoogleAccounts', accounts.filter(entry => entry !== address), 'Approved accounts')}>Remove</button>
      </div>)}
      <form onSubmit={async event => {
        event.preventDefault();
        if (valid && await save('approvedGoogleAccounts', proposed, 'Approved accounts')) setDraft('');
      }}>
        <label>Google account email
          <input type="email" autoComplete="off" value={draft} onChange={event => setDraft(event.target.value)} />
        </label>
        <button type="submit" className="secondary" disabled={!valid}>Approve account</button>
        {draft && !valid && <p>Enter a valid address that is not already approved.</p>}
      </form>
    </fieldset>
    {signInFlags.map(key => {
      const [label, description] = descriptions[key];
      return <label className="lab-toggle" key={key}>
        <span><strong>{label}</strong><span id={key + '-help'}>{description}</span></span>
        <input type="checkbox" role="switch" aria-label={label} aria-describedby={key + '-help'}
          checked={grants[key]} disabled={disabled} onChange={event => void save(key, event.target.checked, label)} />
      </label>;
    })}
  </section>;
}
