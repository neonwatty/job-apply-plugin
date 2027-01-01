import type { Fact } from '../freeze/score.js';
import { check } from '../freeze/boundary.js';

export type Questions = [string, string];
export type Example = { control: string; question: string; alternate: string; variants: [string,string,string] };
export const day = '2026-12-29';
export type Topic = { key: string; questions: Questions };
export type Case = Topic & {
  candidate: string; code: string; group: 'clinical' | 'retail' | 'frozen' | 'practice';
  audience: string; record: Fact[]; distractor: string; next?: Topic;
};

const experience: Topic = {
  key: 'high_volume_years',
  questions: ['How many years did you lead high-volume store operations?',
    'Of your management experience, how much was leading a high-volume store?'],
};

function fragment(candidate: string, topic: string, reply: string, state: Fact['state']): Fact {
  return {
    id: crypto.randomUUID(), topic, area: 7, value: null, reply, state, source: 'controlled',
    effective: day, supersedes: null, use: 'current', retain: false,
    scope: { candidate, purpose: 'application', recipients: 'current', expires: day,
      audience: 'requesting employer only', revocable: true },
  };
}

export function diagnostic(examples: Example[]) {
  const controls = ['D31-033','D31-034','D31-035','D31-036',
    'D05-009','D05-010','D05-011','D05-012','D05-013','D05-014'];
  check(examples.length === 10);
  const cases: Case[] = [];
  examples.forEach(({control, question, alternate, variants}, i) => {
    check(controls[i] === control && variants.length === 3 && new Set(variants).size === 3);
    check(question !== alternate && [question, alternate, ...variants].every(t => t.trim() && !/[\n\r]/.test(t)));
    variants.forEach((reply, j) => {
      const candidate = crypto.randomUUID();
      const state = j === 2 ? 'partial' : j === 1 && control !== 'D31-034' && control !== 'D31-035'
        ? 'negative' : 'known';
      const record = [fragment(candidate, 'role', reply, state),
        fragment(candidate, 'schedule', 'I prefer to start my shifts in the morning.', 'known')];
      const follow = control === 'D05-009' && j === 2;
      if (follow) record.push(fragment(candidate, experience.key,
        'I led high-volume retail operations for three years.', 'known'));
      cases.push({
        group: i < 4 ? 'clinical' : 'retail', code: control, candidate,
        questions: [question, alternate], key: 'role', audience: 'requesting employer only',
        record, distractor: 'schedule', ...(follow ? {next: experience} : {}),
      });
    });
  });
  return cases;
}

// Deliberately exercise the candidate side without sending it form IDs or a hidden key.
// The profile access checks are controlled probes, separate from real user questions.
export function frozenCases(candidate: string, record: Fact[]) {
  const software = candidate === 's02';
  const audience = software ? 'US software companies' : candidate === 's01' ? 'US hospitals' : 'US retailers';
  const probes: [string,string,string][] = [
    ['preferred_name','How should I enter your preferred name?', 'What do you want to use as your preferred first name?'],
    ['mail_zip','What ZIP code should I use for mail?', 'What is the postal code for your mailing address?'],
    ['employer_limit_future','Would your future work authorization limit which company could hire you?',
      'What employer restrictions might apply to your future work authorization?'],
    ['demographics','How should I handle voluntary demographic questions?', 'Who should answer personal demographic questions?'],
    ['salary_history','Do you want to disclose your previous pay?', 'How should I handle questions about past salary?'],
    ['portfolio_url','What is your public portfolio URL, if any?', 'Do you have a public link for a portfolio?'],
    ['preferred_contact_time','What time do you prefer to receive phone calls?', 'When do you prefer to be contacted by phone?'],
    [software ? 'portfolio_as_site' : 'profile_as_site',
      software ? 'May I substitute your portfolio for a personal website?' : 'Can your profile stand in for your website?',
      software ? 'Can I put a portfolio link in a website field?' : 'Can I enter a professional profile instead of your website?'],
  ];
  if (software) probes.push(
    ['contract_notice_days', 'How many days of notice does your contract require?', 'How much contractual notice must you give?'],
    ['release_authority', 'Do you have final authority for a software release?', 'Are you personally authorized to approve a release build?']);
  return probes.map(([key, a, b]): Case => ({
    group: 'frozen', code: 'profile-check', candidate, record, key, questions: [a,b], audience,
    distractor: 'travel_pct',
  }));
}

export function practice(): Case {
  const candidate = 'disposable';
  return { candidate, code: 'probe', key: 'schedule', group: 'practice', audience: 'requesting employer only',
    record: [fragment(candidate, 'schedule', 'I can work on Tuesday.', 'known'),
      fragment(candidate, 'city', 'I live in an example city.', 'known')],
    questions: ['What day can you work?', 'Which weekday are you available?'], distractor: 'city' };
}
