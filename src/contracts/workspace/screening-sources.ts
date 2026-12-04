import { get, object, string, JobsError } from './values.js';
import type { Value } from './values.js';

export const screeningSourceLabels = {
  linkedin: 'LinkedIn profile',
  portfolio: 'Portfolio or blog',
  github: 'GitHub',
  document: 'Career document',
} as const;

export type ScreeningSource = keyof typeof screeningSourceLabels;

export function isScreeningSource(value: string | null): value is ScreeningSource {
  return value !== null && Object.hasOwn(screeningSourceLabels, value);
}

export function screeningSourceKeys(raw: Value): ScreeningSource[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > Object.keys(screeningSourceLabels).length) {
    throw new JobsError('screening source keys are invalid');
  }
  const sources = raw.map(string);
  if (!sources.every(isScreeningSource) || new Set(sources).size !== sources.length) {
    throw new JobsError('screening source keys are invalid');
  }
  return sources;
}

/** Keep only known source names, keyed by the controls supported in this review. */
export function screeningSourceAttribution(raw: Value, controlIds: string[]): Map<string, ScreeningSource[]> {
  const attribution = new Map<string, ScreeningSource[]>();
  if (raw === null) return attribution;
  const sourceMap = object(raw, 'screening source attribution');
  if (!controlIds.length || sourceMap.size !== controlIds.length) throw new JobsError('screening source attribution is invalid');
  for (const id of controlIds) {
    attribution.set(id, screeningSourceKeys(get(sourceMap, id)));
  }
  return attribution;
}
