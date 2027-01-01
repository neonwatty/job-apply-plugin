// Offline ablation only. Apply to selected replies before validation and review for one form.
import { isDeepStrictEqual as equal } from 'node:util';
import type { Evidence, Fact, Form } from './contracts.js';
import { calendarDate } from './validation.js';

export type Mode = 'raw' | 'employer' | 'horizon' | 'both';
type Recipient = Pick<Form, 'form_id' | 'revision'>;
export type NameGrant = {
  profile_id: string;
  id: string;
  field: string;
  sources: Evidence[];
  purpose: string;
  employer: string;
  horizon: string;
  start: string;
  endExclusive: string;
  value: string;
  profile_revision: number;
  forms: Recipient[];
  allowed: boolean;
};

function eligible(fact: Fact, grant: NameGrant, form: Recipient, date: string,
  profileRevision: number): boolean {
  const { start, endExclusive, forms } = grant;
  if (![start, endExclusive, fact.as_of, date].every(calendarDate) ||
      Date.parse(endExclusive) - Date.parse(start) !== 30 * 86_400_000 ||
      !(start <= fact.as_of && fact.as_of <= date && date < endExclusive)) return false;
  if (!Array.isArray(forms) || !form.form_id.trim() ||
      !forms.some(f => equal(f, { form_id: form.form_id, revision: form.revision }))) return false;
  const scope = { purpose: 'name', employer: 'Any employer', horizon: '30 days from ' + start };
  // Exact objects reject additional restrictions, including ones on the grant alone.
  return equal(fact.scope, scope) && equal(grant, {
    profile_id: grant.profile_id, id: fact.id, field: fact.field, sources: fact.sources,
    profile_revision: profileRevision, value: fact.value,
    ...scope, start, endExclusive, forms, allowed: true,
  });
}

export function projectNames(facts: Fact[], mode: Mode, grants: NameGrant[],
  profileId: string, profileRevision: number, form: Recipient, date: string): Fact[] {
  if (mode === 'raw' || !profileId.trim()) return facts;
  return facts.map(fact => {
    if (fact.state !== 'proposed' || fact.record !== 'ordinary' ||
        !['given', 'family'].includes(fact.field) || typeof fact.value !== 'string' ||
        !fact.value.trim() || !fact.sources.length) return fact;
    const matches = grants.filter(g => g.profile_id === profileId && g.id === fact.id);
    const grant = matches[0];
    if (!grant || matches.length !== 1 || !eligible(fact, grant, form, date, profileRevision)) return fact;
    const scope = { ...fact.scope };
    if (mode === 'employer' || mode === 'both') delete scope.employer;
    if (mode === 'horizon' || mode === 'both') delete scope.horizon;
    return { ...fact, scope };
  });
}
