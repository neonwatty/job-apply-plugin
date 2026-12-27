import { PythonObject } from '../../../src/contracts/python-object';
import { get, has, integer, object, set, string, text, serialize } from '../../../src/contracts/workspace/values';
import type { Document, Value } from '../../../src/contracts/workspace/values';
import type { ProfileSnapshot } from './facts-model';
import { agentModelPreferencesDiff } from './agent-model-preferences-model';
import type { AgentModelPreferences } from './agent-model-preferences-model';

type PreferredBrowser = 'codex_browser'|'chrome';
type BrowserFallback = 'ask'|'other_supported';
type ProgressionMode = 'standard'|'guided';
type PreferredAutomationMode = 'guided'|'autofill_to_review'|'campaign_to_review';
export const optionalTopics = {
  optionalRaceEthnicity: 'Race or ethnicity',
  optionalGender: 'Gender',
  optionalVeteran: 'Veteran status',
  optionalDisability: 'Disability status',
} as const;
export const optionalKeys = Object.keys(optionalTopics) as (keyof typeof optionalTopics)[];
export const optionalActions = {
  ask: 'Ask each time',
  blank: 'Leave blank',
  decline: 'Choose “Prefer not to answer”',
  saved: 'Use my approved saved answer',
} as const;
type OptionalAction = keyof typeof optionalActions;
export type ApplicationPreferences = Partial<Record<keyof typeof optionalTopics, OptionalAction>> & {
  websiteFallback?: 'ask'|'github'|'blank';
  preferredBrowser: PreferredBrowser;
  browserFallback: BrowserFallback;
  progressionMode: ProgressionMode;
  preferredAutomationMode: PreferredAutomationMode;
};

const defaultApplicationPreferences: ApplicationPreferences = {
  preferredBrowser: 'codex_browser', browserFallback: 'ask', progressionMode: 'standard', preferredAutomationMode: 'guided'
};

const allowedBrowsers = new Set<PreferredBrowser>(['codex_browser','chrome']);
const allowedFallbacks = new Set<BrowserFallback>(['ask','other_supported']);
const allowedProgression = new Set<ProgressionMode>(['standard','guided']);
const allowedAutomation = new Set<PreferredAutomationMode>(['guided','autofill_to_review','campaign_to_review']);
export const preferenceKeys = ['preferredBrowser','browserFallback','progressionMode','preferredAutomationMode','websiteFallback',...optionalKeys] as const;

export function readApplicationPreferences(profile: Document, provenance?: Document): { preferences: ApplicationPreferences; complete: boolean } {
  if (!has(profile,'applicationPreferences')) return { preferences: defaultApplicationPreferences, complete: false };
  let stored: Document;
  try { stored=object(get(profile,'applicationPreferences'),'application preferences'); }
  catch { return { preferences: defaultApplicationPreferences, complete: false }; }
  const browser=string(get(stored,'preferredBrowser')) as PreferredBrowser|null;
  const fallback=string(get(stored,'browserFallback')) as BrowserFallback|null;
  const progression=string(get(stored,'progressionMode')) as ProgressionMode|null;
  const automation=string(get(stored,'preferredAutomationMode')) as PreferredAutomationMode|null;
  const optional: Partial<ApplicationPreferences> = {};
  const website = provenance && get(provenance, '/applicationPreferences/websiteFallback');
  const choice = string(get(stored, 'websiteFallback'));
  if (website instanceof PythonObject && string(get(website, 'source')) === 'user'
    && (choice === 'ask' || choice === 'github' || choice === 'blank')) optional.websiteFallback = choice;
  for (const key of optionalKeys) {
    const stamp = provenance && get(provenance, '/applicationPreferences/' + key);
    if (!(stamp instanceof PythonObject) || string(get(stamp, 'source')) !== 'user') continue;
    const choice = string(get(stored, key));
    if (choice && Object.hasOwn(optionalActions, choice)) optional[key] = choice as OptionalAction;
  }
  return {
    preferences: {
      ...optional,
      preferredBrowser: browser&&allowedBrowsers.has(browser)?browser:defaultApplicationPreferences.preferredBrowser,
      browserFallback: fallback&&allowedFallbacks.has(fallback)?fallback:defaultApplicationPreferences.browserFallback,
      progressionMode: progression&&allowedProgression.has(progression)?progression:defaultApplicationPreferences.progressionMode,
      preferredAutomationMode: automation&&allowedAutomation.has(automation)?automation:defaultApplicationPreferences.preferredAutomationMode
    },
    complete: Boolean(browser&&allowedBrowsers.has(browser)&&fallback&&allowedFallbacks.has(fallback)
      &&progression&&allowedProgression.has(progression)&&automation&&allowedAutomation.has(automation))
  };
}

export function applicationPreferencesPatch(snapshot: ProfileSnapshot, preferences: ApplicationPreferences,
  models?: AgentModelPreferences): string {
  const stored = get(snapshot.profile,'applicationPreferences');
  const current = stored instanceof PythonObject ? stored : new PythonObject<Value>();
  const owned = readApplicationPreferences(snapshot.profile, snapshot.provenance).preferences;
  const values = new PythonObject<Value>();
  for (const key of preferenceKeys) {
    const value = preferences[key];
    const previous = key === 'websiteFallback' || Object.hasOwn(optionalTopics, key) ? owned[key] : string(get(current, key));
    if (value !== undefined && previous !== value) set(values,key,text(value));
  }
  const patch = new PythonObject<Value>(); set(patch,'applicationPreferences',values);
  if (models) {
    const modelPatch = agentModelPreferencesDiff(snapshot.profile, models);
    if (modelPatch.size) set(patch, 'agentModelPreferences', modelPatch);
  }
  const body = new PythonObject<Value>();
  set(body,'patch',patch); set(body,'expectedRevision',integer(snapshot.revision));
  set(body,'atomicPaths',[]); set(body,'deletedPaths',[]);
  return serialize(body);
}
