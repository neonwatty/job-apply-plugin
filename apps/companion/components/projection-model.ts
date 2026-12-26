import { signInActions } from '../../../src/contracts/workspace/sign-in-actions';
import { get, has, int, object, parse, string } from '../../../src/contracts/workspace/values';
import type { Document, Value } from '../../../src/contracts/workspace/values';
import { screeningSourceAttribution, type ScreeningSource } from '../../../src/contracts/workspace/screening-sources';
export const attentionReasons = {
  expired_agent_attempt: 'Expired agent attempt', claimless_interrupted_attempt: 'Interrupted agent attempt',
  awaiting_human_review: 'Awaiting your review', browser_action_required: 'Browser action required', needs_information: 'Needs information',
  owner_confirmation_required: 'Confirmation needed', pending_live_reconfirmation: 'Live confirmation needed',
  site_consent_conflict: 'Site consent conflict',
  verify_submission_status: 'Verify submission status', reconcile_submission_receipt: 'Record confirmed submission',
} as const;
export const handoffActionLabels: Record<string,string> = {
  ...signInActions,
  resume_upload: 'Attach resume', passport_country: 'Answer passport country',
  country_of_residence: 'Answer country of residence', age_over_18: 'Answer over-18 question',
  profile_fact: 'Provide missing profile fact', saved_answer: 'Confirm saved answer',
  cover_letter: 'Provide the required cover letter',
  required_question: 'Answer required question', consent_choice: 'Decide consent request',
  sign_in: 'Sign in', verification: 'Complete verification', captcha: 'Complete CAPTCHA',
  browser_control: 'Complete browser control', other_required_field: 'Complete another required field',
};
export function handoffChecklistLabels(codes:string[]):string[] {
  const counts=new Map<string,number>();
  for(const code of codes) counts.set(code,(counts.get(code) ?? 0)+1);
  return [...counts].map(([code,count])=>`${handoffActionLabels[code]}${count>1 ? ` (${count})` : ''}`);
}
export type AttentionReason = keyof typeof attentionReasons;
export const recoveryGuidance = {
  expired: 'Ask Job Apply to check delivery and reset this expired attempt.',
  interrupted: 'Open Job details and change this interrupted attempt to Needs information, then resolve it before starting a new attempt.',
};
export const attentionGuidance: Record<AttentionReason, string> = {
  expired_agent_attempt: recoveryGuidance.expired, claimless_interrupted_attempt: recoveryGuidance.interrupted,
  awaiting_human_review: 'Open the review steps and check the draft in your application tab. After the employer confirms submission, record it in Companion.',
  browser_action_required: 'Continue in your application tab. The agent needs your help with a form control.',
  needs_information: 'Open Job details and resolve missing facts, resume, or answers. Run preflight, then mark the job Ready.',
  owner_confirmation_required: 'Confirm the requested action for the visible application form, then mark the job Ready to resume the attempt.',
  pending_live_reconfirmation: 'This Ready job still has a pending question. Resume its exact application and confirm the choice against the live form.',
  site_consent_conflict: 'The site requires an opt-in that conflicts with a saved decline. Review the visible notice and draft; do not opt in merely to advance.',
  verify_submission_status: 'Check the employer portal or confirmation email for this exact application before trying again.',
  reconcile_submission_receipt: 'Companion has a portal receipt. Open Job details to review it and record the submission.',
};
function str(d: Document, key: string, fallback?: string): string {
  const value = get(d,key);
  if ((value === undefined || value === null) && fallback !== undefined) return fallback;
  const result = string(value);
  if (result === null) throw Error('Invalid projection text');
  return result;
}
function revision(d: Document, key: string, minimum = 1n): bigint {
  const result = int(get(d,key));
  if (result === null || result < minimum) throw Error('Invalid projection revision');
  return result;
}
function array(d: Document, key: string, optional = false): Value[] {
  const value = get(d,key);
  if (!has(d,key) && optional) return [];
  if (!Array.isArray(value)) throw Error('Invalid projection list');
  return value;
}
function bool(d: Document, key: string, fallback?: boolean): boolean {
  const value = get(d,key);
  if (!has(d,key) && fallback !== undefined) return fallback;
  if (typeof value !== 'boolean') throw Error('Invalid projection eligibility');
  return value;
}
function nullableRecord(value: Value | undefined): Document | null {
  return value === null || value === undefined ? null : object(value,'projection');
}
export interface SessionSummary {
  readiness: string; reviewChecksRecorded: boolean; blockers: {type:string;code:string}[]; handoff: string; handoffReason: string; handoffChecklist:string[]; handoffChecklistRecorded:boolean;
  optionalUnansweredControlIds:string[]; optionalUnansweredRecorded:boolean; attemptRevision?: bigint;
  screeningSourceControlIds:string[];
  screeningSourcesByControl:Map<string,ScreeningSource[]>;
}
function readinessControlIds(readiness: Document | null, field: string): string[] {
  const ids = readiness ? array(readiness, field, true).map(value => {
    const id = string(value);
    if (id === null || !/^[a-z][a-z0-9._-]{0,127}$/u.test(id)) throw Error('Invalid review control id');
    return id;
  }) : [];
  if (ids.some((id, index) => index > 0 && ids[index - 1]! >= id)) throw Error('Invalid review control order');
  return ids;
}
function summary(d: Document | null): SessionSummary {
  const readiness = d && nullableRecord(get(d,'readiness'));
  const handoff = d && nullableRecord(get(d,'browserHandoff'));
  const attempt = d ? int(get(d,'attemptRevision')) : null;
  const assertions = readiness && nullableRecord(get(readiness,'assertions'));
  const reviewChecksRecorded = readiness !== null && attempt !== null && attempt > 0n
    && int(get(readiness,'attemptRevision')) === attempt
    && str(readiness,'status','') === 'ready'
    && str(readiness,'evidenceKind','') === 'agent_attested_current_attempt'
    && assertions !== null && ['required-controls-complete','validation-clear','final-action-untouched']
      .every(key => str(assertions,key,'') === 'passed')
    && handoff !== null && str(handoff,'state','') === 'ready_for_owner'
    && str(handoff,'reasonCode','') === 'final-review-required';
  const checklist = d ? array(d,'handoffChecklist',true).map(value=>{
    const code=string(value);
    if (code===null || !Object.hasOwn(handoffActionLabels,code)) throw Error('Invalid handoff checklist');
    return code;
  }) : [];
  const legacyLinkedIn = readiness !== null && has(readiness, 'linkedinControlIds') && !has(readiness, 'screeningSourceControlIds');
  const screeningSourceControlIds = readinessControlIds(readiness, legacyLinkedIn ? 'linkedinControlIds' : 'screeningSourceControlIds');
  return {
    readiness: readiness ? str(readiness,'status','Not recorded') : 'Not recorded',
    reviewChecksRecorded,
    blockers: d ? array(d,'blockers',true).map(value=>{const item=object(value,'blocker');return {type:str(item,'type'),code:str(item,'code')};}) : [],
    handoff: handoff ? str(handoff,'state','Not recorded') : 'Not recorded',
    handoffReason: handoff ? str(handoff,'reasonCode','') : '',
    handoffChecklist:checklist,
    handoffChecklistRecorded:d !== null && has(d,'handoffChecklist'),
    optionalUnansweredControlIds:readinessControlIds(readiness,'optionalUnansweredControlIds'),
    optionalUnansweredRecorded:readiness !== null && has(readiness,'optionalUnansweredControlIds'),
    screeningSourceControlIds,
    screeningSourcesByControl:legacyLinkedIn
      ? new Map(screeningSourceControlIds.map(id => [id, ['linkedin']]))
      : screeningSourceAttribution(readiness ? get(readiness, 'screeningSourcesByControl') : null, screeningSourceControlIds),
    ...(d && has(d,'attemptRevision') && get(d,'attemptRevision') !== null ? {attemptRevision:revision(d,'attemptRevision')} : {}),
  };
}
const manualActions = new Map([
  ['login-required', { code: 'sign_in', label: 'Sign in' }],
  ['account-creation-required', { code: 'sign_in', label: 'Create a job site account' }],
  ['captcha-required', { code: 'captcha', label: 'Complete CAPTCHA' }],
  ['email-verification-required', { code: 'verification', label: signInActions.sign_in_email! }],
  ['mfa-required', { code: 'verification', label: 'Complete multi-factor authentication' }],
]);
const uploadBlockerCodes = new Set([
  'owner-upload-required', 'required-upload-missing', 'external-upload-capability-unavailable',
]);
export function recordedFormActions(session: SessionSummary): string[] {
  const checklist = [...session.handoffChecklist];
  const manual = session.handoff === 'required' && manualActions.get(session.handoffReason ?? '');
  const specific = checklist.some(code => Object.hasOwn(signInActions, code));
  const showManual = manual && !(specific && session.handoffReason === 'login-required')
    && !(checklist.includes('sign_in_captcha') && session.handoffReason === 'captcha-required')
    && !(checklist.includes('sign_in_signup') && session.handoffReason === 'account-creation-required')
    && !(checklist.includes('sign_in_email') && session.handoffReason === 'email-verification-required')
    && !(checklist.includes('sign_in_security') && session.handoffReason === 'mfa-required');
  if (manual && showManual) {
    const generic = checklist.indexOf(manual.code);
    if (generic >= 0) checklist.splice(generic, 1);
  }
  const uploadRequired = session.handoff === 'required' && session.handoffReason === 'owner-upload-required';
  const actions = handoffChecklistLabels(uploadRequired && !checklist.includes('resume_upload')
    ? ['resume_upload', ...checklist] : checklist);
  if (manual && showManual) actions.unshift(manual.label);
  if (uploadRequired && actions.length === 1 && session.blockers.some(({code}) => !uploadBlockerCodes.has(code))) {
    actions.push('Review the remaining form checks');
  }
  return actions;
}
export function isCurrentHandoff(session: SessionSummary, jobRevision: bigint): boolean {
  // A claim writes evidence for its attempt, then advances the job once on handoff.
  return session.attemptRevision === jobRevision - 1n;
}
// Parking happens outside an attempt. Surface only the saved sign-in reminder
// across job revisions, never prior form evidence or submission authority.
export function savedSignInSteps(session: SessionSummary): string[] {
  if (session.handoff !== 'required' && session.handoff !== 'ready_for_owner') return [];
  return handoffChecklistLabels(session.handoffChecklist.filter(code => Object.hasOwn(signInActions,code)));
}
export interface AttentionItem {
  parkedStep?: string;
  jobId:string; status:string; revision:bigint; reasonCode:AttentionReason; attentionAt:string; missingInformationCount:bigint; session:SessionSummary;
}
export function attentionProjection(raw:string): {items:AttentionItem[]} {
  const doc=object(parse(raw),'attention');
  const items=array(doc,'items').map(value=>{
    const item=object(value,'attention item'), reasonCode=str(item,'reasonCode');
    if (!Object.hasOwn(attentionReasons,reasonCode)) throw Error('Invalid attention reason');
    const guidance = string(get(item,'guidance'));
    const parkedStep = reasonCode === 'browser_action_required' && guidance && Object.values(signInActions).includes(guidance)
      ? guidance : undefined;
    return {jobId:str(item,'jobId'),status:str(item,'status'),revision:revision(item,'revision'),reasonCode:reasonCode as AttentionReason,
      ...(parkedStep ? { parkedStep } : {}),
      attentionAt:str(item,'attentionAt'),missingInformationCount:revision(item,'missingInformationCount',0n),session:summary(nullableRecord(get(item,'session')))};
  });
  if (new Set(items.map(item=>item.jobId)).size !== items.length) throw Error('Duplicate attention job');
  // The server sorts by reason, descending priority, timestamp, then canonical id.
  return {items};
}
export function filterAttention<T extends AttentionItem>(items:T[],reason:string):T[] { return reason ? items.filter(item=>item.reasonCode===reason) : items; }
type SubmissionOutcome = { status: 'verify_submission_status'; retryAttempted?: boolean }
  | { status: 'confirmed_submitted'; receiptId: string; retryAttempted?: boolean };

function submissionOutcome(value: Value | undefined): SubmissionOutcome | null {
  const outcome = nullableRecord(value);
  if (outcome === null) return null;
  const status = str(outcome, 'status');
  const retry = bool(outcome, 'retryAttempted', false) ? { retryAttempted:true } : {};
  if (status === 'verify_submission_status') return { status, ...retry };
  if (status === 'confirmed_submitted' && str(outcome, 'evidence') === 'agent_observed_portal_confirmation') {
    const receiptId = str(outcome, 'receiptId');
    if (/^receipt:[a-f0-9]{64}$/.test(receiptId)) return { status, receiptId, ...retry };
  }
  throw Error('Invalid submission outcome');
}

export interface ActivityProjection {
  job:{status:string;revision:bigint};
  submission: SubmissionOutcome | null;
  submitAfterApproval: boolean;
  session:(SessionSummary & {revision:bigint;status:string;step:string;updatedAt:string;approvalCount:number;pending:{sensitive:boolean;eligible:boolean;approved:boolean;state:string;fieldClass:string}[]}) | null;
  claim:{state:string;acquiredAt:string;heartbeatAt:string;expiresAt:string}; history:{event:string;status:string;at:string}[];
}
export function activityProjection(raw:string):ActivityProjection {
  const doc=object(parse(raw),'activity'), job=object(get(doc,'job'),'job'), session=nullableRecord(get(doc,'session')), claim=object(get(doc,'claim'),'claim');
  const state=str(claim,'state');
  const approvals=session ? array(session,'approvals',true).map(value=>object(value,'approval')) : [];
  if (!['none','active','expired','interrupted'].includes(state)) throw Error('Invalid claim state');
  return {job:{status:str(job,'status'),revision:revision(job,'revision')},
    submission: submissionOutcome(get(doc, 'submission')),
    submitAfterApproval: bool(doc, 'submitAfterApproval', false),
    session:session ? {...summary(session),revision:revision(session,'revision'),status:str(session,'status','Not recorded'),step:str(session,'step','Not recorded'),updatedAt:str(session,'updatedAt','Not recorded'),approvalCount:approvals.length,
      pending:array(session,'pendingInformation',true).map(value=>{const field=object(value,'pending information');return {sensitive:bool(field,'sensitive',false)||str(field,'state','')==='sensitive',eligible:bool(field,'resolutionEligible'),approved:approvals.some(approval=>str(approval,'reference','')===str(field,'reference','') && str(field,'reference','')!==''),state:str(field,'state','Not recorded'),fieldClass:str(field,'fieldClass','general')};})} : null,
    claim:{state,acquiredAt:str(claim,'acquiredAt','Not recorded'),heartbeatAt:str(claim,'heartbeatAt','Not recorded'),expiresAt:str(claim,'expiresAt','Not recorded')},
    history:array(doc,'history').map(value=>{const event=object(value,'history event');return {event:str(event,'event','Event'),status:str(event,'status','Not recorded'),at:str(event,'at','Not recorded')};}),
  };
}
