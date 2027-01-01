import { check } from './boundary.js';
import type { Policy } from './score.js';
import type join from './score.js';

export function summarize(policy: Policy[], refs: ReturnType<typeof join>) {
  const rows = policy.map(rule => {
    const ref = refs.find(x => x.id === rule.id);
    check(ref);
    return { ...rule, ...ref };
  });
  function totals(slice: typeof rows) {
    const baselineAnswerable = slice.filter(r => r.before === 'answer').length;
    const additional = slice.filter(r => r.reason === 'opportunity').length;
    const unresolved = slice.filter(r => r.after !== 'answer');
    check(baselineAnswerable + additional + unresolved.length === slice.length);
    return {
      controls: slice.length, baselineAnswerable, additional, remaining: unresolved.length,
      exclusions: {
        inactive: unresolved.filter(r => r.route === 'inactive').length,
        owner: unresolved.filter(r => r.route === 'owner').length,
        inspect: unresolved.filter(r => r.route === 'inspect').length,
        defer: unresolved.filter(r => r.route === 'defer').length,
        insufficient: unresolved.filter(r => r.route === 'ask').length,
      },
    };
  }
  const required = rows.filter(r => r.stratum === 'required');
  const group = (name: string) => totals(required.filter(r => r.candidate === name));
  return {
    records: 3, categoryReviews: 36, controls: rows.length,
    disputedBaseline: rows.filter(r => r.route === 'ambiguous' && r.before === 'answer').length,
    required: totals(required), optional: totals(rows.filter(r => r.stratum === 'optional')),
    conditional: totals(rows.filter(r => r.stratum === 'conditional')),
    requiredByOccupation: { nursing: group('s01'), software: group('s02'), retail: group('s25') },
    requiredByLayer: ['core','shared','application','specialist','transferable'].map(layer =>
      ({ layer, ...totals(required.filter(r => r.layer === layer)) })),
    fullFormsPossible: [...new Set(rows.map(r => r.id.slice(0, 3)))].filter(form =>
      required.filter(r => r.id.startsWith(form)).every(r => r.after === 'answer')).length,
  };
}
