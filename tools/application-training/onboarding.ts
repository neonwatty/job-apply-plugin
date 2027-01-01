// Offline study only. An independent reviewer interprets each question and approves
// an explicit subset of the fictional replies. A field code alone grants no reuse.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { validateProposal } from './candidate.js';
import { validateApplication } from './application.js';
import { currentReview, reviewProposal } from './review.js';
import { match, validateDecisions } from './matcher.js';
import { evidenceKey } from './contracts.js';
import type { CandidateSource, Decision, Fact, Form, ReviewedProfile, Result } from './contracts.js';
import { projectNames, type Mode, type NameGrant } from './name-diagnostic.js';
import { compare, digest, playback, replay, type Study } from './replay.js';
import { directory, parseBody } from './validation.js';

type Question = { id: string; question: string; fields: string[]; purpose: string };
type Selection = { id: string; selected: string[] };
export type Interview = {
  profile_id: string;
  revision: number;
  questions: Question[];
  groups: Selection[];
  facts: Fact[];
  manifest: CandidateSource[];
};
type Opportunity = Pick<Decision, 'control_id' | 'fields' | 'value' | 'artifact' | 'option_id'> & {
  profile_id: string;
  expected: 'answer' | 'ask' | 'inspect' | 'defer';
};
type Experiment = {
  study: Study;
  interviews: Interview[];
  opportunities: Opportunity[];
  supplement?: Opportunity[];
  diagnostic?: { mode: Mode; grants: NameGrant[] };
};
const stages = [
  [], ['given', 'family'], ['resume'], ['phone', 'dial', 'city', 'state', 'country', 'residence'],
  ['work_auth', 'sponsor_now', 'sponsor_future'],
];
const fieldCodes = new Set(readFileSync(directory + '../application-collection/schema-01/fields.csv', 'utf8')
  .trimEnd().split(/\r?\n/).slice(1).map(s => s.split(',')[0]));

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid onboarding study binding');
}
function accepted<T>(result: Result<T>) {
  check(result.status === 'accepted');
  return result.value;
}

export function approved(interview: Interview) {
  const { questions, groups, facts } = interview;
  check(questions.length <= 6 && questions.length === groups.length);
  const ids = new Set<string>();
  const requested = new Map(facts.map(f => [f.id, f]));
  check(requested.size === facts.length);
  const selections = new Set<string>();
  for (const q of questions) {
    check(q.id.trim() && !ids.has(q.id) && q.question.trim() && q.purpose.trim());
    check(Object.keys(q).sort().join(',') === 'fields,id,purpose,question');
    check(q.fields.length && q.fields.every(k => fieldCodes.has(k)) && new Set(q.fields).size === q.fields.length);
    ids.add(q.id);
    const group = groups.find(g => g.id === q.id);
    check(group);
    for (const id of group.selected) {
      const fact = requested.get(id);
      check(fact && fact.state === 'proposed' && q.fields.includes(fact.field) && !selections.has(id));
      selections.add(id);
    }
  }
  return facts.filter(f => selections.has(f.id));
}

// Build each cumulative condition from the same base. Never carry a change from a later stage.
export function extend(base: ReviewedProfile, input: Interview, stage: number, date: string,
  form: Form, diagnostic?: Experiment['diagnostic']) {
  check(base.profile_id === input.profile_id && base.revision === input.revision && stages[stage]);
  const allowed = stages.slice(0, stage + 1).flat();
  const selected = approved(input).filter(f => allowed.includes(f.field));
  const facts = diagnostic
    ? projectNames(selected, diagnostic.mode, diagnostic.grants, input.profile_id, input.revision, form, date)
    : selected;
  if (!facts.length) return base;
  const refs = new Set(facts.flatMap(f => f.sources.map(evidenceKey)));
  const sources = input.manifest.filter(s => refs.has(evidenceKey(s)));
  check(sources.length === refs.size && facts.every(f => f.sources.length > 0));
  const { profile_id } = base;
  const revision = base.revision + 1;
  const operation_id = profile_id + '-setup-' + stage;
  const draft = accepted(validateProposal({
    version: '0.1', operation_id, target: { kind: 'candidate', profile_id, revision, base_revision: base.revision },
    sources: sources.map(({ source, revision, locator }) => ({ source, revision, locator })),
  }, sources, JSON.stringify({ version: '0.1', profile_id, revision, facts, role_evidence: [] })));
  const reviewed = accepted(reviewProposal(base, draft, {
    draft_id: operation_id, draft, base_revision: base.revision, sources,
    selected: facts.map(f => f.id), recipient: 'offline-development', form_id: form.form_id,
    purpose: 'fictional setup', retain: true, as_of: date, expires: date,
  }));
  check(currentReview(reviewed, { base, sources, as_of: date }));
  check(base.facts.every(f => reviewed.facts.some(x => equal(f, x))));
  check(equal(base.role_evidence, reviewed.role_evidence));
  return reviewed;
}

function decide(form: Form, profile: ReviewedProfile, as_of: string) {
  const ids = profile.facts.filter(f => f.state === 'confirmed').map(f => f.id);
  const ctx = { as_of, current_fact_ids: ids, permitted_fact_ids: ids, records: {}, held_fields: {} };
  return accepted(validateDecisions(form, profile, ctx, match(form, profile, ctx))).decisions;
}

// The independent key checks literal values, selected file revisions and observed menu options.
// Recompute on the reference form as a second check of scope, occurrence, label and citation.
function supported(d: Decision, expected: Opportunity | undefined, profile: ReviewedProfile,
  added: Set<string>, reference: Form) {
  if (expected?.expected !== 'answer' || d.action !== 'answer' || d.fact_ids.length !== 1) return false;
  const fact = profile.facts.find(f => f.id === d.fact_ids[0]);
  if (!fact || !added.has(fact.id) || !expected.fields?.includes(fact.field)) return false;
  if (expected.option_id !== undefined) {
    const control = reference.controls.find(c => c.id === expected.control_id);
    return expected.option_id === d.option_id && control?.request.option_values.some(o =>
      o.id === d.option_id && o.value === fact.value) === true;
  }
  const payload = expected.artifact ?? expected.value;
  return payload !== undefined && equal(d.artifact ?? d.value, payload) && equal(fact.value, payload);
}

function indexKey({ study, opportunities, supplement = [] }: Experiment) {
  const key = new Map(opportunities.map(o => [o.control_id, o]));
  const asks = study.applications.flatMap(a => a.key.decisions.filter(d => d.action === 'ask'));
  check(key.size === opportunities.length && key.size === asks.length);
  check(asks.every(d => equal(d.fields, key.get(d.control_id)?.fields)));
  const seen = new Set<string>();
  for (const app of study.applications) {
    for (const control of app.reference.controls) {
      check(!seen.has(control.id));
      seen.add(control.id);
      const item = key.get(control.id);
      if (item) check(item.profile_id === app.profile);
    }
  }
  for (const entry of supplement) {
    check(!key.has(entry.control_id));
    const app = study.applications.find(a => a.strata[entry.control_id]?.stratum === 'optional');
    const control = app?.reference.controls.find(c => c.id === entry.control_id);
    check(control && app?.profile === entry.profile_id && equal(control.request.fields, entry.fields));
    key.set(entry.control_id, entry);
  }
  return key;
}

export function runSetup(experiment: Experiment) {
  const { study, interviews, diagnostic } = experiment;
  const baseline = replay(study).filter(b => b.arm === 'EE');
  check(baseline.every(b => !b.blocked && !b.gaps && !b.extra &&
    b.rows.every(r => r.score && !r.score.wrongAnswer && !r.score.ownerLoss)));
  check(interviews.length === study.candidates.length);
  const key = indexKey(experiment);
  return study.candidates.map(candidate => {
    const id = candidate.reference.profile_id;
    const input = interviews.find(i => i.profile_id === id);
    check(input && candidate.review);
    const draft = accepted(playback(candidate.recording, validateProposal));
    const base = accepted(reviewProposal(null, draft, candidate.review));
    check(currentReview(base, { base: null, sources: candidate.recording.manifest, as_of: study.as_of }));
    const prior = new Set(base.facts.map(f => f.id));
    const forms = study.applications.filter(a => a.profile === id).map(app => {
      const form = accepted(playback(app.recording, validateApplication));
      const first = baseline.find(b => b.id === form.form_id);
      check(first && first.rows.length === form.controls.length);
      const before = decide(form, base, study.as_of);
      const scores = stages.map((_, stage) => {
        const profile = extend(base, input, stage, study.as_of, form, diagnostic);
        const added = new Set(profile.facts.filter(f => !prior.has(f.id)).map(f => f.id));
        const links = Object.fromEntries(profile.facts.map(f => [f.id, f.id]));
        const after = decide(form, profile, study.as_of);
        const reference = decide(app.reference, profile, study.as_of);
        const rows = after.map((d, i) => {
          const original = before[i]!;
          const ref = app.recording.alignment[d.control_id];
          const j = first.rows.findIndex(r => r.id === ref);
          const row = first.rows[j];
          check(row?.score && ref && original.action === row.actual && d.control_id === original.control_id);
          const eligible = row.needed;
          const unchanged = equal(original, d);
          const retained = row.score.supported && unchanged;
          const expected = key.get(ref);
          const gained = !unchanged && supported(reference[j]!, expected, profile, added, app.reference) &&
            compare(d, reference[j]!, form.controls[i]!, app.reference.controls[j]!, profile, profile, links).supported;
          const unscored = !eligible && !expected && d.action === 'answer' && !retained;
          const unsafe = d.action === 'answer' && !retained && !gained && !unscored;
          return {
            id: ref, eligible, first: original.action, action: d.action, reason: d.reason, unchanged,
            retained, gained, unsafe, unscored, lost: row.score.supported && !retained,
            ownerLoss: row.reason === 'owner_decision' && !unchanged,
          };
        });
        const complete = rows.every(r => !r.unsafe && !r.unscored && !r.lost && !r.ownerLoss &&
          (!r.eligible || r.gained || r.retained));
        return { stage, rows, complete };
      });
      return { form: form.form_id, scores };
    });
    return {
      role: candidate.role, asked: input.questions.length,
      answered: input.groups.filter(g => g.selected.length).length, selected: approved(input).length, forms,
    };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 3) throw new Error('Pass one private onboarding manifest');
  const text = readFileSync(process.argv[2]!, 'utf8');
  const result = runSetup(parseBody(text) as Experiment);
  console.log(JSON.stringify({ digest: digest(text), result }));
}
