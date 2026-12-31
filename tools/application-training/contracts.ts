// The v0.1 schemas validate the wire format. Only validated records enter these interfaces.
export type Evidence = { source: string; revision: number; locator: string };
export type Target =
  | { kind: 'application'; form_id: string; revision: number }
  | { kind: 'candidate'; profile_id: string; revision: number; base_revision: number | null };
export type Issue = {
  path: string;
  rule: 'syntax' | 'schema' | 'identity' | 'reference' | 'consistency';
  expected: string;
  evidence: readonly Evidence[];
};
export type ExtractionRequest = {
  version: '0.1';
  operation_id: string;
  target: Target;
  sources: readonly Evidence[];
  repair?: { previous_output_ref: string; issue: Issue };
};
export type ExtractionReturn = { operation_id: string; body: string };
export type Result<T> =
  | { status: 'accepted'; value: T; coverageIssues: string[] }
  | { status: 'repair'; issue: Issue }
  | { status: 'blocked'; reason: string };
export const accepted = <T>(value: T, coverageIssues: string[] = []): Result<T> =>
  ({ status: 'accepted', value, coverageIssues });
export const blocked = (reason: string): Result<never> => ({ status: 'blocked', reason });
export function repair(path: string, expected: string, evidence: readonly Evidence[] = [],
  rule: Issue['rule'] = 'consistency'): Result<never> {
  return { status: 'repair', issue: { path, rule, expected, evidence } };
}
export const evidenceKey = (ref: Evidence) => JSON.stringify([ref.source, ref.revision, ref.locator]);

export type Requirement = 'required' | 'optional' | 'unknown';
export type RowState = 'present' | 'absent' | 'unknown';
export type View = Evidence & {
  step: string;
  order: number;
  capture: string;
  modality: 'text' | 'image';
  region?: string;
  available: boolean;
  rows?: Record<string, RowState>;
  verifiedOptions?: Record<string, string>;
};
export type CandidateSource = Evidence & {
  kind: 'resume' | 'profile' | 'applicant' | 'saved' | 'artifact';
  date: string;
  origin: string;
  artifact?: Artifact;
};
export type Observation = {
  step: string;
  group: null | { id: string; row_id: string; entry_required: Requirement; row_state: RowState };
  condition: null | { parent_id: string | null; wording: string | null; option_ids: string[] };
  applicability: 'active' | 'inactive' | 'unknown';
  wording: string | null;
  instructions: { kind: 'heading' | 'instruction' | 'constraint' | 'notice' | 'validation';
    text: string; evidence: number }[];
  kind: 'text' | 'textarea' | 'email' | 'url' | 'tel' | 'number' | 'date' | 'select'
    | 'combobox' | 'radio' | 'checkbox' | 'multiselect' | 'file' | 'unknown';
  required: Requirement;
  choices: { coverage: 'none' | 'unknown' | 'sampled' | 'complete'; evidence?: number;
    options: { id: string; label: string }[] };
  sources: Evidence[];
};
export type Scope = {
  purpose: string;
  jurisdiction?: string;
  employer?: string;
  role?: string;
  conditions?: string;
  horizon?: string;
};
export type Qualifier = { basis: 'explicit' | 'inherited' | 'unresolved'; evidence: number };
export type Request = {
  op: 'direct' | 'any' | 'all' | 'context' | 'mixed' | 'unresolved';
  fields: string[];
  contexts: string[];
  topics: string[];
  scope: Partial<Omit<Scope, 'horizon'>>;
  horizons: Record<string, string>;
  qualifiers: { purpose: Qualifier; jurisdiction?: Qualifier; employer?: Qualifier; role?: Qualifier;
    conditions?: Qualifier; horizons?: Record<string, Qualifier> };
  polarity: 'positive' | 'negative' | 'unknown';
  transform: 'identity' | 'boolean_choice' | 'choice' | 'year' | 'month' | 'artifact' | 'none' | 'unsupported';
  option_values: { id: string; value: string | boolean | number }[];
  restrictions: string[];
  gaps: string[];
};
export type Control = { id: string; observation: Observation; request: Request };
export type Form = { version: '0.1'; form_id: string; revision: number; controls: Control[] };

export type Artifact = { artifact_id: string; revision: number };
export type Money = { amount: number; currency: string; period: 'hour' | 'week' | 'month' | 'year';
  basis: 'target' | 'minimum' | 'range'; components: string[]; upper_bound?: number };
type Claim = {
  id: string;
  state: 'unknown' | 'proposed' | 'confirmed' | 'absent' | 'ambiguous' | 'conflicting' | 'stale';
  scope: Scope;
  as_of: string;
  sources: Evidence[];
};
export type Fact = Claim & {
  field: string;
  record?: string;
  value?: string | boolean | Money | Artifact | string[];
};
export type RoleEvidence = Claim & {
  type: 'experience' | 'credential' | 'achievement' | 'education' | 'project' | 'self_report';
  subject: string;
  record: string;
  value?: { claim: string; from?: string; to?: string;
    measurement?: { quantity: number; unit: string; basis: string } };
};
export type Profile = {
  version: '0.1'; profile_id: string; revision: number; facts: Fact[]; role_evidence: RoleEvidence[];
};
declare const stage: unique symbol;
export type Proposal = Profile & { readonly [stage]: 'proposal' };
export type ReviewedProfile = Profile & { readonly [stage]: 'reviewed' };
export type Review = {
  draft_id: string;
  draft: Profile;
  base_revision: number | null;
  sources: readonly CandidateSource[];
  selected: readonly string[];
  recipient: string;
  purpose: string;
  form_id: string;
  retain: boolean;
  expires: string;
};
export type MatchContext = {
  readonly as_of: string;
  readonly current_fact_ids: readonly string[];
  readonly permitted_fact_ids: readonly string[];
  readonly records: Readonly<Record<string, string>>;
  readonly held_fields: Readonly<Record<string, readonly string[]>>;
};
export type Decision = {
  control_id: string;
  action: 'answer' | 'ask' | 'inspect' | 'defer' | 'skip';
  reason: 'matched' | 'missing_fact' | 'form_gap' | 'option_unseen' | 'option_ambiguous'
    | 'owner_decision' | 'unsupported_request' | 'candidate_undecided' | 'review_evidence'
    | 'permission_required' | 'unsupported_value' | 'no_matching_option' | 'inactive' | 'optional_gap';
  fact_ids: string[];
  fields?: string[];
  value?: string;
  option_id?: string;
  artifact?: Artifact;
};
export type Decisions = {
  version: '0.1'; form_id: string; form_revision: number;
  profile_id: string; profile_revision: number; decisions: Decision[];
};

export type ApplicationValidator = (request: ExtractionRequest, views: readonly View[], body: string) => Result<Form>;
export type ProposalValidator = (request: ExtractionRequest, sources: readonly CandidateSource[], body: string) => Result<Proposal>;
export type Matcher = (form: Form, profile: ReviewedProfile, context: MatchContext) => Decisions;
export const booleanFields = ['work_auth', 'sponsor_now', 'sponsor_future', 'studying', 'current_job',
  'work_auth_future', 'proof', 'transfer', 'renewal', 'employment_visa'];
export const qualifiedFields = ['work_auth', 'work_auth_future', 'sponsor_now', 'sponsor_future',
  'renewal', 'transfer', 'employment_visa', 'immigration_status', 'proof', 'visa_details'];
export const horizons: Readonly<Record<string, string>> = {
  work_auth: 'now', work_auth_future: 'future', sponsor_now: 'now', sponsor_future: 'future',
};
export const purposes: Readonly<Record<string, string>> = {
  email: 'Application contact', phone: 'Application contact', dial: 'Application contact',
  portfolio: 'Portfolio', work_auth: 'Work authorization', work_auth_future: 'Work authorization',
  sponsor_now: 'Employment sponsorship', sponsor_future: 'Employment sponsorship',
};
export const dateFields = ['edu_start', 'edu_end', 'job_start', 'job_end'];
const nonText = ['base_pay', 'total_pay', 'total_cash', 'annual_gross', 'hourly_pay', 'languages'];
const files = ['resume', 'projects'];
export function compatible({ observation: { kind }, request: req }: Control): boolean {
  if (req.op === 'mixed' || req.op === 'unresolved' || req.op === 'context') return false;
  const single = req.op === 'direct' && req.fields.length === 1;
  const bool = req.fields.length > 0 && req.fields.every(field => booleanFields.includes(field));
  if (req.polarity !== 'positive' && !(bool && req.polarity === 'negative')) return false;
  const field = req.fields[0];
  if (!field || nonText.includes(field)) return false;
  const choice = ['select', 'radio', 'combobox'].includes(kind);
  if (req.transform === 'boolean_choice') return bool && choice;
  if (!single || bool) return false;
  if (files.includes(field)) return req.transform === 'artifact' && kind === 'file';
  if (req.transform === 'choice') return choice;
  if (req.transform === 'identity') return ['text', 'textarea', 'email', 'tel', 'url'].includes(kind);
  if (req.transform === 'year' || req.transform === 'month') {
    return ['text', 'number'].includes(kind) &&
      (dateFields.includes(field) || (req.transform === 'year' && field === 'high_grad'));
  }
  return false;
}
