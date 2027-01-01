// Portable markers for the controller rehearsal, never a source of candidate data.
export default function sample(b: Record<string, unknown>) {
  const result: object[] = [];
  function add(area: number, topic: string, value: unknown, state = 'known', revision = {}) {
    const usable = value !== null;
    result.push({ topic, value, state, area, use: usable ? 'current' : 'none', retain: false,
      reply: area === 2 ? 'annual USD ' + String(value)
        + (topic === 'total_target' ? ' including commissions' : ' base') : 'marker', ...revision });
  }
  for (const t of ['work_auth', 'sponsor_now', 'sponsor_future']) add(1, t, b[t]);
  for (const t of ['base_min', 'base_range_low', 'base_target', 'base_range_high', 'total_target']) add(2, t, 1);
  add(3, 'home_city', b.city);
  add(3, 'home_state', b.state);
  add(4, 'unresolved', null, 'uncertain');
  add(5, 'missing', null, 'partial');
  add(6, 'test', false, 'negative');
  add(7, 'old', 1, 'known', { effective: '2026-12-01' });
  if (b.role === 'software') add(7, 'old', 2, 'known', { effective: '2026-12-02', corrects: 'old' });
  add(8, 'sample', 'marker');
  add(9, 'sample2', 'marker');
  add(10, 'sample3', 'marker');
  add(11, 'demographics', null, 'owner');
  add(11, 'salary_history', null, 'declined');
  add(12, 'reuse_purpose', 'application_drafts');
  add(12, 'reuse_until', '2027-02-01');
  add(12, 'reuse_recipients', 'test');
  return result;
}
