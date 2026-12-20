import { join } from 'node:path';
import { PolicyRepository, exists, readDocument } from './repository.js';
import { parseCampaign } from './campaign-schema.js';
import { check, fingerprint, formatTime, MAX_DURATION, object, parseRule, parseTime, reference, canonical } from './model.js';
export function campaignMode(campaign, now) {
    if (campaign.killSwitch)
        return { mode: 'review_only', reason: 'kill_switch' };
    if (campaign.status !== 'active')
        return { mode: 'review_only', reason: campaign.status };
    if (now.getTime() >= parseTime(campaign.expiresAt))
        return { mode: 'review_only', reason: 'expired' };
    return { mode: 'auto_submit', reason: 'active_campaign' };
}
export class CampaignPolicy extends PolicyRepository {
    async loadCampaign() {
        check(await exists(this.campaignPath), 'campaign does not exist');
        return parseCampaign(await readDocument(this.campaignPath, 'campaign'));
    }
    async loadCampaignById(campaignId) {
        reference(campaignId, 'campaign', 'campaignId');
        const current = await this.loadCampaign();
        if (current.campaignId === campaignId)
            return current;
        const path = join(this.archiveDir, `${campaignId.split(':')[1]}.json`);
        check(await exists(path), 'campaign does not exist');
        const archived = parseCampaign(await readDocument(path, 'campaign archive'));
        check(archived.campaignId === campaignId, 'campaign archive does not match');
        return archived;
    }
    async status() {
        // Python status is a pure observation, never a grant and never a writer.
        try {
            const campaign = await this.loadCampaign();
            const decision = campaignMode(campaign, this.clock());
            return { ...decision, campaignId: decision.mode === 'auto_submit' ? campaign.campaignId : null };
        }
        catch {
            return { mode: 'review_only', reason: 'policy_unavailable', campaignId: null };
        }
    }
    async activate(value) {
        const incoming = object(value, 'campaign input');
        const now = this.clock();
        const allowed = ['riskAcknowledged', 'applicationRules', 'resumeRevision', 'sensitiveAllowlist', 'confirmationAuthorityRevision', 'maxApplications', 'durationSeconds'];
        check(Object.keys(incoming).every(key => allowed.includes(key)), 'campaign input contains unsupported fields');
        check(incoming.riskAcknowledged === true, 'explicit risk acknowledgement is required');
        check(Array.isArray(incoming.applicationRules) && incoming.applicationRules.length > 0, 'campaign requires application rules');
        const rules = incoming.applicationRules.map(parseRule);
        const duration = Object.hasOwn(incoming, 'durationSeconds') ? incoming.durationSeconds : MAX_DURATION / 1000;
        check(Number.isSafeInteger(duration) && Number(duration) >= 1 && Number(duration) <= MAX_DURATION / 1000, 'campaign duration is invalid');
        const campaign = parseCampaign({ schemaVersion: 1, campaignId: this.newReference('campaign'), mode: 'auto_submit', status: 'active',
            createdAt: formatTime(now), expiresAt: formatTime(new Date(now.getTime() + Number(duration) * 1000)),
            maxApplications: Object.hasOwn(incoming, 'maxApplications') ? incoming.maxApplications : 10,
            applicationRules: rules, resumeRevision: fingerprint(incoming.resumeRevision, 'resumeRevision'),
            sensitiveAllowlist: Object.hasOwn(incoming, 'sensitiveAllowlist') ? incoming.sensitiveAllowlist : [],
            confirmationAuthorityRevision: fingerprint(incoming.confirmationAuthorityRevision, 'confirmationAuthorityRevision'),
            riskAcknowledgedAt: formatTime(now), killSwitch: false, killSwitchAt: null, reservedApplications: 0 });
        return this.locked(async () => {
            if (await exists(this.campaignPath)) {
                const previous = await this.loadCampaign();
                check(campaignMode(previous, now).mode !== 'auto_submit' && !previous.killSwitch, 'an active or killed campaign cannot be replaced');
                await this.privateDirectory(this.archiveDir);
                const path = join(this.archiveDir, `${previous.campaignId.split(':')[1]}.json`);
                if (await exists(path)) {
                    const archived = parseCampaign(await readDocument(path, 'campaign archive'));
                    check(canonical(archived) === canonical(previous), 'campaign archive already exists');
                }
                else
                    await this.writeDocument(path, previous);
            }
            await this.writeDocument(this.campaignPath, campaign);
            return campaign;
        });
    }
    async stop(status, kill) {
        const now = this.clock();
        return this.locked(async () => {
            const campaign = await this.loadCampaign();
            check(!campaign.killSwitch || kill, 'kill switch cannot be cleared by revocation');
            campaign.status = status;
            campaign.killSwitch = kill;
            campaign.killSwitchAt = kill ? formatTime(now) : null;
            await this.writeDocument(this.campaignPath, parseCampaign(campaign));
            return { mode: 'review_only', reason: status, campaignId: campaign.campaignId };
        });
    }
    kill() { return this.stop('killed', true); }
    revoke() { return this.stop('revoked', false); }
}
