import { AuthenticationSettings } from './AuthenticationSettings';
import { PythonObject } from '../../../src/contracts/python-object';
import { get, string, type Document } from '../../../src/contracts/workspace/values';
import { signInPreferences } from '../../../src/contracts/workspace/sign-in-permissions';
import { useEffect,useMemo,useRef,useState } from 'react';
import { ApiError,type Client } from './client';
import { applicationPreferencesPatch,readApplicationPreferences,optionalActions,optionalKeys,optionalTopics,preferenceKeys,type ApplicationPreferences } from './application-preferences-model';
import { readAgentModelPreferences, validAgentModelId, validCodexReasoningEffort, type AgentModelPreferences } from './agent-model-preferences-model';
import type { ProfileSnapshot } from './facts-model';
import { object } from './contracts';
import { captchaEnabled, manualSignInRequired, submitAfterApprovalEnabled } from '../../../src/contracts/workspace/submission-preference';
import { ScreeningSourcesSettings } from './ScreeningSourcesSettings';
import { createSubmissionLabClient, type TrackAutoSettingsState } from './submission-lab-client';
import './submission-lab.css';

function BrowserReadiness({ profile }: { profile: Document }) {
  // The editor proposes defaults even when no preference has been saved.
  const saved = get(profile, 'applicationPreferences');
  const read = (key: string) => saved instanceof PythonObject ? string(get(saved, key)) : null;
  const browser = read('preferredBrowser');
  const preferred = browser === 'chrome' ? 'Chrome' : browser === 'codex_browser' ? 'the Codex built-in browser' : null;
  const alternate = browser === 'chrome' ? 'the Codex built-in browser' : 'Chrome';
  return <section className="workspace-panel lab-panel" aria-label="Browser readiness">
    <h2>Browser readiness</h2>
    <p>{preferred ? <>Codex prefers <strong>{preferred}</strong>. If unavailable, Codex {read('browserFallback') === 'other_supported'
      ? <>can use {alternate} for a new job.</> : 'asks before switching.'}</>
      : 'No browser preference saved. Codex chooses a browser for the job.'} Claude Code uses Chrome.</p>
    <p>Companion can’t see the active profile or account. For Google sign-in, sign in to the account you want
      in the Chrome profile you’ll use. Ask the agent to check the browser, profile and account before filling.</p>
  </section>;
}

const permissions = {
  requireManualSignIn: { label: 'Require manual sign-in', read: manualSignInRequired },
  allowCaptcha: { label: 'CAPTCHA assistance', read: captchaEnabled },
  submitAfterApproval: { label: 'Submit after approval', read: submitAfterApprovalEnabled },
};

const equal=(a:ApplicationPreferences,b:ApplicationPreferences)=>preferenceKeys.every(key=>a[key]===b[key]);
const modelKeys=['codexSearch','codexApplication','claudeCodeSearch','claudeCodeApplication'] as const;
const effortKeys=['codexSearchEffort','codexApplicationEffort'] as const;
const settingKeys=[...modelKeys,...effortKeys] as const;
const equalModels=(a:AgentModelPreferences,b:AgentModelPreferences)=>settingKeys.every(key=>a[key].trim()===b[key]);
function reapplyPreferences(before:ProfileSnapshot,draft:ApplicationPreferences,latest:ProfileSnapshot):ApplicationPreferences {
  const previous=readApplicationPreferences(before.profile,before.provenance).preferences;
  const result={...readApplicationPreferences(latest.profile,latest.provenance).preferences};
  for(const key of preferenceKeys)if(draft[key]!==previous[key])Object.assign(result,{[key]:draft[key]});
  return result;
}
function reapplyModels(before:ProfileSnapshot,draft:AgentModelPreferences,latest:ProfileSnapshot):AgentModelPreferences {
  const previous=readAgentModelPreferences(before.profile),result=readAgentModelPreferences(latest.profile);
  for(const key of settingKeys)if(draft[key].trim()!==previous[key])result[key]=draft[key];
  return result;
}

export function ApplicationSettings({client,dirtyChanged,refreshKey=0,trackAutoToken}:{client:Client;dirtyChanged:(dirty:boolean)=>void;refreshKey?:number;trackAutoToken?:string}) {
  const [base,setBase]=useState<ProfileSnapshot|null>(null),[draft,setDraft]=useState<ApplicationPreferences|null>(null);
  const [models,setModels]=useState<AgentModelPreferences|null>(null);
  const [complete,setComplete]=useState(false),[latest,setLatest]=useState<ProfileSnapshot|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const alive=useRef(false),request=useRef<AbortController|null>(null),generation=useRef(0),dirtyRef=useRef(false);
  const previousRefreshKey=useRef(refreshKey);
  const dirty=Boolean(base&&draft&&models&&(!equal(readApplicationPreferences(base.profile,base.provenance).preferences,draft)
    ||!equalModels(readAgentModelPreferences(base.profile),models)));
  const canSave=!complete||dirty;
  const invalidModel=Boolean(models&&modelKeys.some(key=>!validAgentModelId(models[key].trim())));
  const invalidEffort=Boolean(models&&effortKeys.some(key=>!validCodexReasoningEffort(models[key].trim())));
  const [accountDraft,setAccountDraft]=useState('');
  const manualSignIn=!base || manualSignInRequired(base.profile,base.provenance);
  const allowCaptcha=base ? captchaEnabled(base.profile,base.provenance) : false;
  const approvalEnabled=base ? submitAfterApprovalEnabled(base.profile,base.provenance) : false;
  dirtyRef.current=dirty;
  useEffect(()=>{dirtyChanged(dirty||busy||Boolean(accountDraft));return()=>dirtyChanged(false);},[dirty,busy,accountDraft,dirtyChanged]);
  async function refresh(discard=false) {
    request.current?.abort();const controller=new AbortController();request.current=controller;const version=++generation.current;
    setLoading(true);setError('');
    try {
      const next=await client.profile(controller.signal);if(!alive.current||version!==generation.current)return;
      if(dirtyRef.current&&!discard){setLatest(next.revision===base?.revision?null:next);setNotice('Latest setup loaded. Your choices are retained.');return;}
      const parsed=readApplicationPreferences(next.profile,next.provenance);setBase(next);setDraft(parsed.preferences);
      setModels(readAgentModelPreferences(next.profile));setComplete(parsed.complete);setLatest(null);
      setNotice(parsed.complete?'Saved application setup loaded.':'');
    } catch(cause){if(alive.current&&version===generation.current&&!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Unable to load setup');}
    finally{if(alive.current&&version===generation.current)setLoading(false);}
  }
  useEffect(()=>{alive.current=true;void refresh(true);return()=>{alive.current=false;generation.current++;request.current?.abort();};},[client]);
  useEffect(()=>{if(previousRefreshKey.current===refreshKey)return;previousRefreshKey.current=refreshKey;void refresh();},[refreshKey]);
  async function save() {
    if(!base||!draft||!models||!canSave||invalidModel||invalidEffort)return;request.current?.abort();const controller=new AbortController();request.current=controller;const version=++generation.current;
    setBusy(true);setError('');setNotice('');
    try {
      const next=await client.patchProfile(applicationPreferencesPatch(base,draft,models),controller.signal);if(!alive.current||version!==generation.current)return;
      const parsed=readApplicationPreferences(next.profile,next.provenance);setBase(next);setDraft(parsed.preferences);
      setModels(readAgentModelPreferences(next.profile));setComplete(parsed.complete);setLatest(null);setNotice('Application setup saved.');
    } catch(cause){
      if(!alive.current||version!==generation.current)return;setError(cause instanceof Error?cause.message:'Unable to save setup');
      if(cause instanceof ApiError&&cause.status===409){try{const next=await client.profile(controller.signal);if(alive.current&&version===generation.current)setLatest(next);}catch{setError('Setup changed elsewhere. Refresh to load the current revision; your choices are retained.');}}
    } finally{if(alive.current&&version===generation.current)setBusy(false);}
  }
  async function changePermission(key:keyof typeof permissions | keyof ReturnType<typeof signInPreferences>,
    enabled:boolean | string[],label?:string) {
    if(!base||busy||loading||latest)return false;
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    const version=++generation.current;
    setBusy(true);setError('');setNotice('');
    try {
      const patch=object.stringifyJson({patch:{applicationPreferences:{[key]:enabled}},
        expectedRevision:base.revision,atomicPaths:[],deletedPaths:[]});
      const next=await client.patchProfile(patch,controller.signal);
      if(!alive.current||version!==generation.current)return false;
      setBase(next);
      const permission=key in permissions ? permissions[key as keyof typeof permissions] : null;
      const grants=signInPreferences(next.profile,next.provenance);
      const effective=permission ? permission.read(next.profile,next.provenance) : grants[key as keyof typeof grants];
      if(JSON.stringify(effective)!==JSON.stringify(enabled)) {
        setError('The requested permission did not take effect.');
        return false;
      }
      setNotice((permission?.label ?? label)+(Array.isArray(enabled)?' saved.':effective?' is on.':' is off.'));
      return true;
    } catch(cause) {
      if(!alive.current||version!==generation.current)return false;
      setError(cause instanceof Error?cause.message:'Unable to save permission');
      if(cause instanceof ApiError&&cause.status===409) {
        try {
          const next=await client.profile(controller.signal);
          if(alive.current&&version===generation.current)setLatest(next);
        } catch { /* Keep the draft and let the user refresh. */ }
      }
      return false;
    } finally {if(alive.current&&version===generation.current)setBusy(false);}
  }
  return <section className="settings-workspace" aria-labelledby="settings-workspace-title">
    <header className="workspace-hero"><div className="workspace-hero-copy"><p className="eyebrow">Controls</p><h1 id="settings-workspace-title">Settings</h1><p>Choose defaults for new tasks.</p></div><div className="workspace-hero-actions"><button className="secondary" disabled={busy||loading} onClick={()=>void refresh()}>Refresh setup</button></div></header>
    <p className="workspace-status" role="status">{loading?'Loading setup…':notice}</p>
    {error&&<p className="error" role="alert">{error} <button disabled={busy||loading} onClick={()=>void refresh()}>Retry loading setup</button></p>}
    {latest&&base&&draft&&models&&<aside className="notice facts-conflict" role="alert"><p><strong>Setup changed elsewhere.</strong> Your choices are retained.</p><button disabled={busy} onClick={()=>{setDraft(reapplyPreferences(base,draft,latest));setModels(reapplyModels(base,models,latest));setBase(latest);setComplete(readApplicationPreferences(latest.profile,latest.provenance).complete);setLatest(null);setError('');setNotice('Only your changed choices were reapplied to the latest revision. Review before saving.');}}>Reapply my setup choices</button><button disabled={busy} onClick={()=>{const parsed=readApplicationPreferences(latest.profile,latest.provenance);setBase(latest);setDraft(parsed.preferences);setModels(readAgentModelPreferences(latest.profile));setComplete(parsed.complete);setLatest(null);setError('');setNotice('Saved setup loaded.');}}>Load saved setup</button></aside>}
    {base&&<BrowserReadiness profile={(latest ?? base).profile}/>}
    {base&&<div className="workspace-panel lab-panel">
      <label className="lab-toggle"><span><strong>Submit after approval</strong>
        <span id="application-submission-description">{approvalEnabled
          ? 'Job Apply can send applications after you approve the exact review.'
          : trackAutoToken ? 'Applications using this mode stop at Review.' : 'Job Apply stops all applications at Review.'}</span></span>
        <input type="checkbox" role="switch" aria-label="Submit after approval" aria-describedby="application-submission-description"
          checked={approvalEnabled} disabled={busy||loading||Boolean(latest)}
          onChange={event=>void changePermission('submitAfterApproval',event.target.checked)}/>
      </label>
      <label className="lab-toggle"><span><strong>Require manual sign-in</strong>
        <span id="application-sign-in-description">{manualSignIn
          ? 'You handle new sign-ins. Job Apply can use an existing session after checking the account.'
          : 'Choose approved accounts and permissions under Authentication.'}</span></span>
        <input type="checkbox" role="switch" aria-label="Require manual sign-in" aria-describedby="application-sign-in-description"
          checked={manualSignIn} disabled={busy||loading||Boolean(latest)}
          onChange={event=>void changePermission('requireManualSignIn',event.target.checked)}/>
      </label>
      <label className="lab-toggle"><span><strong>Allow agent to complete CAPTCHAs</strong>
        <span id="application-captcha-description">Only for standalone CAPTCHAs on one approved application in a supported browser.
          You handle challenges in queues and scheduled runs, or if assistance fails. Sign-in and submission need separate approval.</span></span>
        <input type="checkbox" role="switch" aria-label="Allow agent to complete CAPTCHAs" aria-describedby="application-captcha-description"
          checked={allowCaptcha} disabled={busy||loading||Boolean(latest)}
          onChange={event=>void changePermission('allowCaptcha',event.target.checked)}/>
      </label>
    </div>}
    {base&&<AuthenticationSettings draft={accountDraft} setDraft={setAccountDraft} base={base} disabled={busy||loading||Boolean(latest)} manual={manualSignIn} save={changePermission}/>}
    {trackAutoToken&&<TrackAutoSettings token={trackAutoToken} refreshKey={refreshKey} />}
    <ScreeningSourcesSettings client={client} refreshKey={refreshKey} />
    {base&&draft&&models&&<form className="workspace-panel settings-panel" onSubmit={event=>{event.preventDefault();void save();}}><fieldset disabled={busy||loading}><legend className="visually-hidden">Application and agent defaults</legend>
      <fieldset className="settings-group"><legend>Browser preferences</legend>
      <label>Preferred Codex browser<select value={draft.preferredBrowser} onChange={event=>setDraft({...draft,preferredBrowser:event.target.value as ApplicationPreferences['preferredBrowser']})}><option value="codex_browser">Codex built-in browser</option><option value="chrome">Chrome</option></select></label>
      <label>If that browser is unavailable<select value={draft.browserFallback} onChange={event=>setDraft({...draft,browserFallback:event.target.value as ApplicationPreferences['browserFallback']})}><option value="ask">Ask before switching</option><option value="other_supported">Use {draft.preferredBrowser==='chrome'?'Codex built-in browser':'Chrome'}</option></select></label>
      <span className="field-help">Save setup to change defaults for new jobs. A browser you request for a job takes priority. Keep existing drafts in their original tabs.</span>
      </fieldset>
      <fieldset className="settings-group"><legend>Application preferences</legend>
      <label>Page transitions<select aria-label="Page transitions" aria-describedby="page-transition-help" value={draft.progressionMode} onChange={event=>setDraft({...draft,progressionMode:event.target.value as ApplicationPreferences['progressionMode']})}><option value="standard">Standard</option><option value="guided">Guided</option></select>
        <span className="field-help" id="page-transition-help">{draft.progressionMode==='standard'
          ?'Continue through clearly non-final steps.'
          :'Pause before every page transition.'}</span></label>
      <label>Preferred application mode<select value={draft.preferredAutomationMode} onChange={event=>setDraft({...draft,preferredAutomationMode:event.target.value as ApplicationPreferences['preferredAutomationMode']})}><option value="guided">Guided</option><option value="autofill_to_review">Autofill to Review</option><option value="campaign_to_review">Campaign to Review</option></select><span className="field-help">This chooses what the agent offers. Autofill and campaigns still require approval for the exact jobs and expiration.</span></label>
      <label>When I have no website
        <select value={draft.websiteFallback ?? 'ask'} onChange={event=>{
          const choice = event.target.value as ApplicationPreferences['websiteFallback'];
          const original = readApplicationPreferences(base.profile,base.provenance).preferences.websiteFallback;
          setDraft({...draft,websiteFallback: choice==='ask' && original===undefined ? undefined : choice});
        }}>
          <option value="ask">Ask me</option>
          <option value="github">Use my confirmed GitHub profile where accepted</option>
          <option value="blank">Leave optional websites blank</option>
        </select>
      </label>
      </fieldset>
      <fieldset className="settings-group"><legend>Optional self-identification</legend>
        <p className="field-help">Choose how to handle voluntary questions. Sharing an answer or choosing a decline option still requires your approval for that application.</p>
        {optionalKeys.map(key=><label key={key}>{optionalTopics[key]}
          <select value={draft[key] ?? 'ask'} onChange={event=>{
            const value=event.target.value;
            const original=readApplicationPreferences(base.profile,base.provenance).preferences[key];
            setDraft({...draft,[key]:value==='ask' && original===undefined ? undefined : value});
          }}>
            {Object.entries(optionalActions).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>)}
      </fieldset>
      <details className="settings-advanced"><summary>Advanced agent model defaults</summary>
      <p>Leave a field blank to use the host default. These choices apply to new agent tasks.</p>
      <h3>Find jobs</h3>
      <label>Codex job search task model<input value={models.codexSearch} maxLength={120} placeholder="Host default" onChange={event=>setModels({...models,codexSearch:event.target.value})}/></label>
      <label>Codex job search reasoning effort<select value={models.codexSearchEffort} onChange={event=>setModels({...models,codexSearchEffort:event.target.value})}><option value="">Host default</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>{!validCodexReasoningEffort(models.codexSearchEffort)&&<option value={models.codexSearchEffort}>Unsupported saved value</option>}</select></label>
      <label>Claude Code job search worker model<input value={models.claudeCodeSearch} maxLength={120} placeholder="Host default" onChange={event=>setModels({...models,claudeCodeSearch:event.target.value})}/></label>
      <h3>Fill an application</h3>
      <label>Codex application task model<input value={models.codexApplication} maxLength={120} placeholder="Host default" onChange={event=>setModels({...models,codexApplication:event.target.value})}/></label>
      <label>Codex application reasoning effort<select value={models.codexApplicationEffort} onChange={event=>setModels({...models,codexApplicationEffort:event.target.value})}><option value="">Host default</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>{!validCodexReasoningEffort(models.codexApplicationEffort)&&<option value={models.codexApplicationEffort}>Unsupported saved value</option>}</select></label>
      <label>Claude Code application filling worker model<input value={models.claudeCodeApplication} maxLength={120} placeholder="Host default" onChange={event=>setModels({...models,claudeCodeApplication:event.target.value})}/></label>
      </details>
      {invalidModel&&<p role="alert" className="error">Open Advanced agent model defaults and use a model ID with letters, numbers, . _ : / + or -.</p>}
      {invalidEffort&&<p role="alert" className="error">Open Advanced agent model defaults and choose Host default, Low, Medium, or High for Codex reasoning effort.</p>}
      <div className="settings-boundaries"><strong>Owner actions</strong><p>Passwords, identity verification, MFA, sensitive-answer approval, and legal consent still require your involvement.</p></div>
      <div className="button-row settings-actions"><button className="primary" type="submit" disabled={!canSave||Boolean(latest)||invalidModel||invalidEffort}>Save setup</button><button className="secondary" type="button" disabled={!dirty} onClick={()=>{const parsed=readApplicationPreferences(base.profile,base.provenance);setDraft(parsed.preferences);setModels(readAgentModelPreferences(base.profile));setComplete(parsed.complete);setLatest(null);setError('');setNotice('Unsaved setup changes discarded.');}}>Discard changes</button></div>
    </fieldset></form>}
  </section>;
}

function TrackAutoSettings({ token, refreshKey }: { token: string; refreshKey: number }) {
    const client = useMemo(() => createSubmissionLabClient(token), [token]);
    const [settings, setSettings] = useState<TrackAutoSettingsState | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const writes = useRef(0);
    const apply = (next: TrackAutoSettingsState) =>
        setSettings(current => current && current.generation > next.generation ? current : next);

    useEffect(() => {
        const controller = new AbortController();
        const beforeWrite = writes.current;
        const current = () => !controller.signal.aborted && writes.current === beforeWrite;
        void client.readTrackAuto(controller.signal).then(state => {
            if (current()) apply(state);
        }).catch(cause => {
            if (current()) setError(cause.message);
        });
        return () => controller.abort();
    }, [client, refreshKey]);

    async function save(enabled: boolean, trackIds: string[]) {
        if (!settings || busy) return;
        writes.current++;
        setBusy(true);
        setError('');
        try {
            apply(await client.setTrackAuto(enabled, trackIds, settings.generation));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to save Auto-submit settings.');
            const latest = await client.readTrackAuto().catch(() => null);
            if (latest) apply(latest);
        } finally {
            writes.current++;
            setBusy(false);
        }
    }

    return <section className="workspace-panel lab-panel" aria-label="Track Auto-submit">
        <label className="lab-toggle">
            <span><strong>Auto-submit</strong>
                <span id="track-auto-description">Send eligible drafts already waiting on selected Job Tracks and later eligible jobs on those tracks. This setting applies to fictional test applications.</span>
            </span>
            <input type="checkbox" role="switch" aria-label="Auto-submit" aria-describedby="track-auto-description"
                checked={settings?.enabled ?? false} disabled={busy || !settings || (!settings.enabled && !settings.trackIds.length)}
                onChange={event => settings && void save(event.target.checked, settings.trackIds)} />
        </label>
        {settings && <fieldset className="lab-options" disabled={busy}>
            <legend>Auto-submit Job Tracks</legend>
            {settings.tracks.map(track => <label key={track.id}>
                <input type="checkbox" checked={settings.trackIds.includes(track.id)} onChange={event => {
                    const ids = event.target.checked ? [...settings.trackIds, track.id] : settings.trackIds.filter(id => id !== track.id);
                    void save(settings.enabled && ids.length > 0, ids);
                }} /> {track.name}
            </label>)}
        </fieldset>}
        {error && <p role="alert">{error}</p>}
    </section>;
}
