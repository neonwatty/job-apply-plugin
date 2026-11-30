import { get, int, object, string, JobsError } from '../contracts/workspace/values.js';
import type { Document, Value } from '../contracts/workspace/values.js';

const minute = 60_000;
const day = 1440 * minute;
const slots = new Map<string, number>();

function wall(at: number, format: Intl.DateTimeFormat): number {
  const fields = format.formatToParts(at);
  const [y, m, d, h, n] = ['year', 'month', 'day', 'hour', 'minute']
    .map(type => Number(fields.find(field => field.type === type)!.value));
  return Date.UTC(y!, m! - 1, d!, h!, n!);
}

/** Resolve the earlier fold occurrence or the first valid wall minute after a gap. */
function instant(target: number, format: Intl.DateTimeFormat, timeZone: string): number {
  const key = `${target}:${timeZone}`;
  const cached = slots.get(key);
  if (cached !== undefined) return cached;
  const candidates = [-36, -24, -12, 0, 12, 24, 36].map(hour => {
    const sample = target + hour * 60 * minute;
    return target + sample - wall(sample, format);
  });
  let result = Math.min(...candidates.filter(candidate => wall(candidate, format) === target));
  if (!Number.isFinite(result)) {
    let best = Infinity;
    for (let at = Math.min(...candidates) - 60 * minute; at <= Math.max(...candidates) + 60 * minute; at += minute) {
      const local = wall(at, format);
      if (local >= target && local < best) { best = local; result = at; }
    }
  }
  if (!Number.isFinite(result)) throw new JobsError('job track schedule has no valid local slot');
  if (slots.size >= 256) slots.delete(slots.keys().next().value!);
  slots.set(key, result);
  return result;
}

export function trackSlot(schedule: Value, timeZone: string, now: number, prior: Document | null):
  { day: string; at: number; due: boolean } | null {
  if (schedule === null) return null;
  const config = object(schedule, 'job track schedule');
  const days = new Set((get(config, 'days') as Value[]).map(value => Number(int(value))));
  const [hour, minutes] = string(get(config, 'time'))!.split(':').map(Number);
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const today = Math.floor(wall(now, format) / day) * day;
  const last = prior === null || (string(get(prior, 'status')) === 'blocked' && get(prior, 'jobId') === null)
    ? '' : string(get(prior, 'day'))!;
  if (prior && string(get(prior, 'status')) === 'running' && Date.parse(string(get(prior, 'expiresAt'))!) > now) return null;
  for (let ahead = 0; ahead <= 8; ahead++) {
    const date = new Date(today + ahead * day);
    const localDay = date.toISOString().slice(0, 10);
    if (!days.has(date.getUTCDay() || 7) || localDay <= last) continue;
    const at = instant(date.getTime() + (hour! * 60 + minutes!) * minute, format, timeZone);
    return { day: localDay, at, due: at <= now };
  }
  return null;
}
