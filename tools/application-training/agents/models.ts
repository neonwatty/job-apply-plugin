import { parseArgs } from 'node:util';

export const roles = ['matcher', 'clarifier', 'selector'] as const;
export type Role = typeof roles[number];
export const defaultModel = 'gpt-6-luna';
const efforts = ['low', 'medium', 'high', 'xhigh'] as const;
export type Setting = { model: string; effort: typeof efforts[number] };

export function settings(args: string[]): { run: boolean; menus: boolean; agents: Record<Role, Setting> } {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    model: { type: 'string' },
    'matcher-model': { type: 'string' },
    'clarifier-model': { type: 'string' },
    'selector-model': { type: 'string' },
    effort: { type: 'string' },
    'check-public': { type: 'boolean' },
    'check-menus': { type: 'boolean' },
  } });
  const names = tokens.flatMap(t => t.kind === 'option' ? [t.name] : []);
  if (new Set(names).size !== names.length) throw new Error('duplicate option');
  const effort = efforts.find(e => e === (values.effort ?? 'medium'));
  if (!effort) throw new Error('unknown effort');

  if (values['check-public'] && values['check-menus']) throw new Error('choose one public check');
  const shared = values.model ?? defaultModel;
  const matcher = values['matcher-model'] ?? shared;
  const clarifier = values['clarifier-model'] ?? shared;
  const selector = values['selector-model'] ?? shared;
  for (const name of [shared, matcher, clarifier, selector]) {
    if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(name)) throw new Error('invalid model ID');
  }
  return {
    run: !!(values['check-public'] || values['check-menus']),
    menus: values['check-menus'] === true,
    agents: {
      matcher: { model: matcher, effort },
      clarifier: { model: clarifier, effort },
      selector: { model: selector, effort },
    },
  };
}
