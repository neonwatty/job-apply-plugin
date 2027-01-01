import { randomUUID } from 'node:crypto';
import { check } from './boundary.js';
import type { Fact } from './score.js';

type Draft = Pick<Fact, 'area' | 'topic' | 'value' | 'state' | 'use' | 'reply' | 'retain'> &
  { effective?: string; corrects?: string };

export function record(candidate: string, input: unknown): Fact[] {
  check(Array.isArray(input) && input.length >= 12 && input.length < 100);
  const drafts: Draft[] = input;
  const items: Fact[] = [];
  const get = (key: string) => drafts.find(d => d.topic === key)?.value;
  const expires = get('reuse_until');
  const audience = get('reuse_recipients');
  check(typeof expires === 'string' && expires > '2026-12-29' && typeof audience === 'string' && audience);
  check(get('reuse_purpose') === 'application_drafts');
  for (const draft of drafts) {
    const { area, topic, value, state, use, reply, retain, effective = '2026-12-29', corrects } = draft;
    check(Object.keys(draft).every(k => ['area','topic','value','state','use','reply','retain',
      'effective','corrects'].includes(k)));
    check(Number.isInteger(area) && area >= 1 && area <= 12 && /^[a-z][a-z0-9_]+$/.test(topic));
    check(['known','negative','partial','uncertain','declined','owner','na'].includes(state));
    check(typeof reply === 'string' && reply.trim() && reply.length < 500);
    check(value === null || ['string', 'boolean', 'number'].includes(typeof value));
    check(['current','reusable','none'].includes(use) && retain === (use === 'reusable'));
    check((use !== 'none') === (['known','negative'].includes(state) && value !== null));
    check(state !== 'negative' || value === false);
    check(topic !== get('withdraw_retention') || !retain);
    const old = items.find(f => f.topic === topic);
    if (old) check(corrects === topic && old.effective < effective && old.value !== value);
    else check(!corrects);
    if (area === 2) {
      check(typeof value === 'number' && reply.includes('USD') && reply.includes(String(value)));
      check(/\b(annual|a year)\b/i.test(reply));
      if (topic === 'total_target') check(reply.includes('commissions'));
      else check(reply.includes('base'));
    }
    items.push({
      ...(area === 2 ? { unit: topic === 'total_target'
        ? 'annual-usd-total-including-commissions' : 'annual-usd-base' } : {}),
      id: randomUUID(), area, topic, value, state, use, reply, retain, effective,
      supersedes: old?.id ?? null, source: 'fictional-interview-v1/' + area,
      scope: {
        candidate, purpose: 'application', recipients: retain ? 'future' : use,
        audience: retain ? audience : use === 'none' ? 'none' : 'requesting employer only',
        expires: retain ? expires : '2026-12-29', revocable: true,
      },
    });
  }
  check(new Set(items.map(f => f.area)).size === 12);
  check((get('base_min') as number) <= (get('base_range_low') as number)
    && (get('base_range_low') as number) <= (get('base_target') as number)
    && (get('base_target') as number) <= (get('base_range_high') as number)
    && (get('base_target') as number) <= (get('total_target') as number));
  check(get('demographics') === null && get('salary_history') === null);
  return items;
}
