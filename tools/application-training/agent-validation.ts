import { repair, type Decisions, type Form, type Profile, type Result } from './contracts.js';
import { parseBodyAs } from './validation.js';

// Offline only. Confirmed, sourced claims in this snapshot are permitted for this run.
// The independent scorer evaluates meaning, including whether the citations support an answer.
export function validateAgentDecisions(form: Form, profile: Profile, body: string): Result<Decisions> {
  const result = parseBodyAs('decisions', body);
  if (result.status !== 'accepted') return result;

  const output = result.value;
  const pins = {
    form_id: form.form_id, form_revision: form.revision,
    profile_id: profile.profile_id, profile_revision: profile.revision,
  };
  for (const key of Object.keys(pins) as (keyof typeof pins)[]) {
    if (output[key] !== pins[key]) return repair('/' + key, 'match the supplied input', [], 'identity');
  }
  if (output.decisions.length !== form.controls.length) {
    return repair('/decisions', 'one decision per control in form order');
  }

  const claims = [...profile.facts, ...profile.role_evidence];
  for (const [i, row] of output.decisions.entries()) {
    const path = '/decisions/' + i;
    const control = form.controls[i]!;
    if (row.control_id !== control.id) {
      return repair(path + '/control_id', 'the control at this position in the form', [], 'identity');
    }
    for (const [j, id] of row.fact_ids.entries()) {
      const matches = claims.filter(claim => claim.id === id);
      const claim = matches[0];
      if (matches.length !== 1 || claim?.state !== 'confirmed' || !claim.sources.length) {
        return repair(path + '/fact_ids/' + j, 'one confirmed, sourced fact or role evidence ID', [], 'reference');
      }
    }
    if (row.action !== 'answer') continue;

    const { kind, choices } = control.observation;
    if (kind === 'file') {
      const artifact = row.artifact;
      if (!artifact || !profile.facts.some(({ id, value }) =>
        row.fact_ids.includes(id) && typeof value === 'object' && 'artifact_id' in value &&
        value.artifact_id === artifact.artifact_id && value.revision === artifact.revision)) {
        return repair(path + '/artifact', 'the exact artifact ID and revision of a cited fact', [], 'reference');
      }
    } else if (['select', 'combobox', 'radio', 'checkbox', 'multiselect'].includes(kind)) {
      if (!choices.options.some(option => option.id === row.option_id)) {
        return repair(path + '/option_id', 'an observed option ID on this control', [], 'reference');
      }
    } else if (row.value === undefined) {
      return repair(path + '/value', 'a text value for this control');
    }
  }
  return result;
}
