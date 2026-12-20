import { check, closed, fingerprint, MAX_DURATION, object, parseRule, parseSensitive, parseTime, reference, unique } from './model.js';
import type { Campaign } from './model.js';

export function parseCampaign(value: unknown): Campaign {
  const campaign = object(value, 'campaign');
  closed(campaign, ['schemaVersion', 'campaignId', 'mode', 'status', 'createdAt', 'expiresAt', 'maxApplications', 'applicationRules', 'resumeRevision', 'sensitiveAllowlist', 'confirmationAuthorityRevision', 'riskAcknowledgedAt', 'killSwitch', 'killSwitchAt', 'reservedApplications'], 'campaign');
  check(campaign.schemaVersion === 1, 'campaign schema version is unsupported');
  reference(campaign.campaignId, 'campaign', 'campaignId');
  check(campaign.mode === 'auto_submit', 'campaign mode is invalid');
  check(typeof campaign.status === 'string' && ['active', 'revoked', 'killed', 'expired'].includes(campaign.status), 'campaign status is invalid');
  const created = parseTime(campaign.createdAt), expires = parseTime(campaign.expiresAt);
  check(expires > created && expires - created <= MAX_DURATION, 'campaign duration is invalid');
  check(Number.isSafeInteger(campaign.maxApplications) && Number(campaign.maxApplications) >= 1 && Number(campaign.maxApplications) <= 10, 'campaign application limit is invalid');
  check(Array.isArray(campaign.applicationRules) && campaign.applicationRules.length > 0, 'campaign requires application rules');
  const rules = campaign.applicationRules.map(parseRule);
  unique(rules, rule => rule.applicationRef, 'campaign application rules contain duplicates');
  fingerprint(campaign.resumeRevision, 'resumeRevision');
  fingerprint(campaign.confirmationAuthorityRevision, 'confirmationAuthorityRevision');
  check(Array.isArray(campaign.sensitiveAllowlist), 'sensitiveAllowlist must be a list');
  const allowlist = campaign.sensitiveAllowlist.map(parseSensitive);
  unique(allowlist, item => item.answerRef, 'sensitiveAllowlist contains duplicates');
  parseTime(campaign.riskAcknowledgedAt);
  check(typeof campaign.killSwitch === 'boolean', 'campaign kill switch is invalid');
  if (campaign.killSwitchAt !== null) parseTime(campaign.killSwitchAt);
  check(campaign.killSwitch === (campaign.status === 'killed'), 'campaign kill switch state is inconsistent');
  check(campaign.killSwitch === (campaign.killSwitchAt !== null), 'campaign kill switch timestamp is inconsistent');
  check(Number.isSafeInteger(campaign.reservedApplications) && Number(campaign.reservedApplications) >= 0 && Number(campaign.reservedApplications) <= Number(campaign.maxApplications), 'campaign reservation count is invalid');
  return structuredClone(campaign) as unknown as Campaign;
}
