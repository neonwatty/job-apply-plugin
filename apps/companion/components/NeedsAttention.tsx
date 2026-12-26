'use client';
import { useState } from 'react';
import type { Client } from './client';
import { object, workspaceState } from './contracts';
import { attentionGuidance, attentionProjection, attentionReasons, filterAttention, handoffActionLabels, isCurrentHandoff, recordedFormActions, savedSignInSteps, type AttentionItem, type AttentionReason } from './projection-model';
import { formatActivityTime, useProjection } from './projection-view';
import { awaitingTrackApproval, jobTrack } from './JobTracks';

const attentionActionLabels: Record<AttentionReason, string> = {
  awaiting_human_review: 'See review steps',
  browser_action_required: 'See browser steps',
  needs_information: 'See what’s missing',
  owner_confirmation_required: 'See what to confirm',
  pending_live_reconfirmation: 'See what to confirm',
  site_consent_conflict: 'See consent details',
  expired_agent_attempt: 'See recovery steps',
  claimless_interrupted_attempt: 'See recovery steps',
  verify_submission_status: 'Open job to verify',
  reconcile_submission_receipt: 'See submission receipt',
};

function displayAttention(item: AttentionItem) {
  const {session, missingInformationCount} = item;
  const currentHandoff = item.status === 'needs_info' && isCurrentHandoff(session, item.revision);
  const browserHandoff = currentHandoff && session.handoff === 'required';
  const savedSteps = item.status === 'needs_info' && !currentHandoff ? savedSignInSteps(session) : [];
  const checklist = currentHandoff ? recordedFormActions(session) : savedSteps;
  let {reasonCode} = item;
  if (reasonCode === 'needs_information' && browserHandoff && session.handoffReason === 'owner-upload-required'
    && missingInformationCount === 0n) reasonCode = 'browser_action_required';
  return {...item, reasonCode, checklist, browserHandoff, savedSignIn: savedSteps.length > 0};
}

const jobLabels = (raw: string) => workspaceState(object.parseJson(raw));

function BrowserRecovery({ item }: { item: ReturnType<typeof displayAttention> }) {
  const steps = item.parkedStep ? [item.parkedStep] : item.checklist;
  const includes = (...codes: string[]) => codes.some(code => steps.includes(handoffActionLabels[code]!));
  const account = includes('sign_in_identity', 'sign_in_login', 'sign_in');
  if (!account && !includes('sign_in_captcha', 'captcha', 'sign_in_browser', 'sign_in_profile', 'sign_in_draft')) return null;
  return <p className="focus-guidance">
    Keep any draft and attachments in the original tab.
    {account && ' If the account is wrong or unclear, check the browser profile and sign in to the intended account there.'}
    {' '}Ask the agent to recheck the browser profile, account, posting and draft before resuming this job.
  </p>;
}

export function NeedsAttention({client,openJob,selectedId,select,back,refreshKey=0}:{
  client:Client;openJob:(job:{id:string;revision:bigint},opener:string)=>void;
  selectedId?:string;select:(id:string)=>void;back:()=>void;refreshKey?:number;
}) {
  const {data,loading,error,refresh}=useProjection(client,'/api/attention',attentionProjection,refreshKey);
  const labels = useProjection(client,'/api/state',jobLabels,refreshKey);
  function identity(item: AttentionItem) {
    const job = labels.data?.jobs.find(candidate => candidate.id === item.jobId);
    if (!job || job.revision !== item.revision) return [`Job ${item.jobId}`];
    const name = [job.company, job.role].filter((value): value is string => typeof value === 'string' && Boolean(value.trim()));
    return name.length ? name : [`Job ${item.jobId}`];
  }
  const [reason,setReason]=useState('');
  const [trackFilter,setTrackFilter]=useState('');
  const tracks=labels.data?.jobTracks?.tracks??[];
  const matching=(id:string, filter=trackFilter)=>!filter||labels.data?.jobs.some(job=>job.id===id&&jobTrack(job)?.id===filter);
  const items=data?.items.map(displayAttention) ?? [];
  const visible=filterAttention(items,reason).filter(item=>matching(item.jobId));
  const approvals=(labels.data?.jobs??[]).filter(job=>matching(job.id)&&awaitingTrackApproval(job,
    labels.data?.jobTracks?.requireApproval??true,tracks.find(track=>track.id===jobTrack(job)?.id)?.searchDigest));
  const routeSelection=selectedId ? items.find(item=>item.jobId===selectedId) : undefined;
  const selectionExcluded=routeSelection && ((reason && routeSelection.reasonCode!==reason) || !matching(routeSelection.jobId));
  const focused=Boolean(selectedId && !selectionExcluded);
  const selected=focused ? routeSelection : visible[0];
  function filterByReason(nextReason:string) {
    setReason(nextReason);
    if (selectedId && nextReason && routeSelection?.reasonCode!==nextReason) back();
  }
  function filterByTrack(nextTrack:string) {
    setTrackFilter(nextTrack);
    if (selectedId && !matching(selectedId,nextTrack)) back();
  }
  const checklist = selected?.checklist ?? [];
  const upload = selected?.reasonCode === 'browser_action_required'
    && checklist.length === 1 && checklist[0] === handoffActionLabels.resume_upload;
  const confirmBrowserStep = selected?.reasonCode === 'browser_action_required' && !selected.browserHandoff;
  return <section className="attention-workspace" aria-label="Needs Attention" data-focused={focused}>
    <header className="workspace-hero">
      <div className="workspace-hero-copy">
        <h1>Needs attention</h1>
      </div>
      <div className="workspace-hero-actions"><button type="button" onClick={() => { refresh(); labels.refresh(); }} disabled={loading || labels.loading}>Refresh attention</button></div>
    </header>
    {focused && <button className="attention-back" type="button" onClick={back}>
      <span aria-hidden="true">‹</span> Back to Needs Attention
    </button>}
    <div className="workspace-panel attention-panel">
      <div className="workspace-panel-heading">
        <h2>Jobs requiring action</h2>
        <div className="attention-controls">
          {tracks.length>0 && <label>Job track <select aria-label="Job track" value={trackFilter} onChange={event=>filterByTrack(event.target.value)}>
            <option value="">All tracks</option>{tracks.map(track=><option value={track.id} key={track.id}>{track.name}</option>)}
          </select></label>}
          {data && data.items.length>0 && <strong className="queue-count">{visible.length} {visible.length===1?'job':'jobs'}</strong>}
          {data && data.items.length>0 && <label>Filter by reason <select value={reason} onChange={event=>filterByReason(event.target.value)}>
            <option value="">All reasons</option>{Object.entries(attentionReasons).map(([code,label])=><option key={code} value={code}>{label}</option>)}
          </select></label>}
        </div>
      </div>
      {loading && <p className="workspace-status" role="status">{data?'Refreshing attention…':'Loading attention…'}</p>}
      {error && <p role="alert" className="error">{error} {data && 'Showing the last loaded data; it may be outdated.'}</p>}
      {data && <><p className="visually-hidden" role="status">{data.items.length} jobs need attention. {visible.length} shown.</p>
        {focused && !selected && <p role="status" className="notice">This job no longer needs attention.</p>}
        {!focused && data.items.length===0 && approvals.length===0 && <div className="workspace-empty attention-empty"><span className="empty-check" aria-hidden="true">✓</span><strong>Nothing needs your attention.</strong><span>Check Jobs to continue preparing applications.</span></div>}
        {!focused && data.items.length>0 && visible.length===0 && <div className="workspace-empty">
          <strong>{trackFilter?'No jobs match these filters.':'No jobs match this reason filter.'}</strong>
          <button className="text-action" type="button" onClick={()=>{setReason('');setTrackFilter('');}}>{trackFilter?'Clear filters':'Clear filter'}</button>
        </div>}
        {(selected || visible.length>0) &&
          <div className="focus-review-layout">
            <ul className="attention-list focus-items" aria-label="Choose a job to review">{visible.map(item=>{
              const [title, role] = identity(item);
              return <li key={item.jobId}>
                <button className="focus-item" type="button" aria-pressed={selected?.jobId===item.jobId}
                  onClick={()=>select(item.jobId)} data-workspace-focus={`attention:${item.jobId}`}>
                  <span>{title}</span>
                  {role && <small>{role}</small>}
                  <small>{attentionReasons[item.reasonCode]}</small>
                </button>
              </li>;
            })}</ul>
            {selected && <div id="focus-decision" className="focus-decision" aria-live="polite">
              <p className="focus-context">{identity(selected).join(' · ')}</p>
              <h2 tabIndex={-1} data-workspace-focus="attention-detail">{attentionReasons[selected.reasonCode]}</h2>
              <p className="focus-guidance">{upload
                ? 'The agent paused at the upload control. Attach your saved resume in your application tab.'
                : selected.parkedStep ? selected.parkedStep
                : confirmBrowserStep ? 'A browser action was recorded. Check your application tab or ask Job Apply to confirm the current step.'
                : attentionGuidance[selected.reasonCode]}</p>
              {selected.status === 'needs_info' && <BrowserRecovery item={selected}/>}
              <button className="primary" type="button" data-workspace-focus={`attention-action:${selected.jobId}`}
                onClick={()=>openJob({id:selected.jobId, revision:selected.revision},`attention-action:${selected.jobId}`)}
                disabled={loading || Boolean(error)}>{upload ? 'See upload steps'
                  : confirmBrowserStep ? 'Open job details' : attentionActionLabels[selected.reasonCode]}</button>
              <dl className="focus-context-list">
                <div><dt>{selected.reasonCode === 'verify_submission_status' || selected.reasonCode === 'reconcile_submission_receipt'
                  ? 'Job updated' : 'Since'}</dt><dd>{formatActivityTime(selected.attentionAt)}</dd></div>
                {selected.missingInformationCount > 0n && <div><dt>Missing information</dt><dd>{String(selected.missingInformationCount)}</dd></div>}
                {checklist.length > 0 && <div><dt>{selected.savedSignIn ? 'Saved sign-in step' : 'To do on form'}</dt><dd>{checklist.join(' · ')}</dd></div>}
              </dl>
              <span className="visually-hidden">Revision {String(selected.revision)}</span>
            </div>}
          </div>}
      </>}
      {approvals.length>0 && <div>
        <h3>Scheduled preparation approvals</h3>
        <ul className="attention-list">{approvals.map(job=><li key={job.id}>
          <button type="button" data-workspace-focus={`attention-approval:${job.id}`}
            onClick={()=>openJob({id:job.id,revision:job.revision},`attention-approval:${job.id}`)}>
            {[job.role,job.company,tracks.find(track=>track.id===jobTrack(job)?.id)?.name].filter(Boolean).join(' · ')}
          </button>
        </li>)}</ul>
      </div>}
    </div>
  </section>;
}
