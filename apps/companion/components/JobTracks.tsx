'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isScheduledAshbyJobUrl } from '../../../src/contracts/workspace/ashby-job-url';
import { coverLetterMaxLength } from '../../../src/contracts/workspace/cover-letters';
import type { Client } from './client';
import { job as jobRecord, object, type Job, type Resume } from './contracts';

type Schedule = { time: string; days: number[] };
type Stage = { nextAt: string | null; lastRun: { status: string; summary: Record<string, unknown> | null } | null };
type Search = { targetTitles?: string[]; sources?: string[]; location?: string; remotePreference?: string;
    employmentType?: string; compensation?: { amount: number; period: 'year' | 'hour' }; excludePatterns?: string[]; defaultTimeRange?: string };
type Track = { id: string; revision: number; name: string; enabled: boolean; resumeId: string | null;
    coverLetterId?: string | null;
    effectiveResumeId: string | null; resumeAvailable: boolean; search: Search;
    effectiveSearch: Omit<Search, 'compensation'> & { compensation?: Search['compensation'] | string };
    searchSchedule: Schedule | null; preparationSchedule: Schedule | null;
    stages?: { search: Stage; preparation: Stage } };
type Settings = { requireApproval: boolean; timeZone: string; revision: number; scheduleId: string | null; defaultCoverLetterId?: string | null };
type Data = { settings: Settings; tracks: Track[] };
type CoverLetter = { id: string; name: string; text: string; revision: number | bigint };

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const sources = { linkedin: 'LinkedIn', hn: 'Hacker News', x: 'X' };
const terms = (value: string) => [...new Set(value.split('\n').map(item => item.trim()).filter(Boolean))];
function textError(error: unknown): string {
    return error instanceof Error ? error.message : 'Unable to save Job Tracks.';
}

export function jobTrack(job: Job, searchDigest?: string): { id: string; decision: string; reason: string | null } | null {
    if (!object(job.track) || typeof job.track.id !== 'string' || typeof job.track.decision !== 'string') return null;
    const assigned = job.track;
    if (typeof assigned.revision !== 'number' && typeof assigned.revision !== 'bigint') return null;
    const criteriaChanged = assigned.decision === 'clear' && searchDigest !== undefined && assigned.searchDigest !== searchDigest;
    const current = BigInt(assigned.revision) === job.revision && !criteriaChanged;
    const provenance = object(job.provenance) ? job.provenance['/track'] : null;
    const ownerAssignment = current && assigned.reason === 'criteria_changed'
        && object(provenance) && provenance.origin === 'human';
    return { id: job.track.id as string, decision: current ? job.track.decision as string : 'uncertain',
        reason: current ? (ownerAssignment ? 'owner_assignment' : typeof assigned.reason === 'string' ? assigned.reason : null)
            : criteriaChanged ? 'search_criteria_changed' : 'criteria_changed' };
}

export function awaitingTrackApproval(job: Job, requireApproval: boolean, searchDigest?: string): boolean {
    const track = jobTrack(job, searchDigest);
    return track !== null && ['saved', 'ready'].includes(job.status) && isScheduledAshbyJobUrl(job.url)
        && (track.decision === 'uncertain' || (requireApproval && track.decision === 'clear'));
}

const reasons: Record<string, string> = {
    title: 'The title needs review.', location: 'The location needs review.', workplace: 'The workplace arrangement needs review.',
    employment_type: 'The employment type is missing.', compensation: 'The compensation needs review.',
    criteria_changed: 'The job changed after its last review.',
    owner_assignment: 'Added to this track from an approved selection.',
    search_criteria_changed: 'Track search criteria changed since this job was found.',
    managed_resume_required: 'Select a current managed resume.',
    confirmed_resume_facts_required: 'Confirm the selected resume facts.',
    resume_or_profile_preflight_failed: 'Check the selected resume and profile.',
    no_eligible_jobs: 'No eligible jobs yet.', unsupported_provider: 'The queued destinations require guided preparation.',
    run_expired: 'The run expired.',
};

export function TrackApproval({ client, job, name, requireApproval, searchDigest, disabled, onChanged, onBusyChanged }: {
    client: Client; job: Job; name: string; requireApproval: boolean; searchDigest: string; disabled: boolean;
    onChanged(job: Job): void; onBusyChanged(busy: boolean): void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const track = jobTrack(job, searchDigest);
    if (!track) return null;
    const queued = ['saved', 'ready'].includes(job.status);
    const supported = isScheduledAshbyJobUrl(job.url);
    return <section className="workspace-panel">
        <h3>Job track</h3>
        <p>{name}</p>
        {queued && !supported && <p>This posting requires guided preparation.</p>}
        {queued && supported && track.reason && <p>{reasons[track.reason]}</p>}
        {awaitingTrackApproval(job, requireApproval, searchDigest) && <button type="button" disabled={busy || disabled}
            onClick={async () => {
                setBusy(true);
                onBusyChanged(true);
                setError('');
                try {
                    const saved = jobRecord(await client.automationRequest(`/api/job-tracks/${encodeURIComponent(job.id)}/approve`,
                        'POST', { expectedRevision: job.revision }));
                    onChanged(saved);
                } catch (failure) { setError(textError(failure)); }
                finally { setBusy(false); onBusyChanged(false); }
            }}>Approve scheduled preparation</button>}
        {queued && supported && track.decision === 'approved' && <p>Approved for scheduled preparation.</p>}
        {error && <p className="error" role="alert">{error}</p>}
    </section>;
}

function ScheduleInput({ label, value, change }: { label: string; value: Schedule | null; change(value: Schedule | null): void }) {
    return <fieldset>
        <legend>{label}</legend>
        <label><span><input type="checkbox" checked={value !== null}
            onChange={e => change(e.target.checked ? { time: '09:00', days: [1, 2, 3, 4, 5] } : null)} />Enable {label.toLowerCase()}</span></label>
        {value && <>
            <label>{label} time<input type="time" required value={value.time} onChange={e => change({ ...value, time: e.target.value })} /></label>
            <div className="button-row">{week.map((name, i) => <label key={name}>
                <span><input type="checkbox" checked={value.days.includes(i + 1)} onChange={e => change({ ...value,
                    days: e.target.checked ? [...value.days, i + 1].sort() : value.days.filter(day => day !== i + 1) })} />{name}</span>
            </label>)}</div>
        </>}
    </fieldset>;
}

function StageStatus({ label, stage, zone }: { label: string; stage?: Stage; zone: string }) {
    const run = stage?.lastRun;
    const summary = run?.summary;
    const outcome = summary?.outcome === 'review' ? 'Ready for review' : summary?.outcome === 'needs_attention' ? 'Needs attention' : null;
    const reason = typeof summary?.reason === 'string' ? reasons[summary.reason] : null;
    const discovery = typeof summary?.saved === 'number' ? `${summary.saved} saved · ${String(summary.coverage)} coverage` : null;
    const next = stage?.nextAt ? new Intl.DateTimeFormat(undefined, { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' })
        .format(new Date(stage.nextAt)) : null;
    return <p><strong>{label}</strong> {next ? `· Next ${next}` : ''} {outcome || reason || discovery || (run ? run.status : '· Waiting for first run')}</p>;
}

function CoverLetterLibrary({ client, letters, busy, setBusy, onSaved, onDirty }: {
    client: Client; letters: CoverLetter[]; busy: boolean; setBusy(value: boolean): void;
    onSaved(letter: CoverLetter): void; onDirty(value: boolean): void;
}) {
    const [selectedId, setSelectedId] = useState('');
    const [edits, setEdits] = useState<CoverLetter | null>(null);
    const draft = edits ?? letters.find(row => row.id === selectedId) ?? { id: '', name: '', text: '', revision: 0 };
    const dirty = edits !== null;
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    function load(id: string) {
        setSelectedId(id);
        setEdits(null);
        onDirty(false);
        setError('');
        setNotice('');
    }
    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        setNotice('');
        const patch = { name: draft.name, text: draft.text };
        try {
            const letter = await client.automationRequest(draft.id ? `/api/cover-letters/${encodeURIComponent(draft.id)}` : '/api/cover-letters',
                draft.id ? 'PATCH' : 'POST', draft.id ? { expectedRevision: draft.revision, patch } : patch) as CoverLetter;
            setSelectedId(letter.id);
            onSaved(letter);
            setEdits(null);
            onDirty(false);
            setNotice('Cover letter saved.');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to save the cover letter.');
        } finally { setBusy(false); }
    }
    return <details className="automation-disclosure">
        <summary>Cover letter library</summary>
        <form className="automation-form automation-disclosure-body" onSubmit={save}>
            <fieldset disabled={busy}>
                <label>Saved cover letter<select aria-label="Saved cover letter" value={draft.id} onChange={event => {
                    if (!dirty || window.confirm('Discard the unsaved cover letter?')) load(event.target.value);
                }}>
                    <option value="">New cover letter</option>
                    {letters.map(letter => <option key={letter.id} value={letter.id}>{letter.name}</option>)}
                </select></label>
                <label>Cover letter name<input required maxLength={80} value={draft.name} onChange={event => {
                    setEdits({ ...draft, name: event.target.value }); onDirty(true); setNotice('');
                }} /></label>
                <label>Cover letter text<textarea required rows={8} maxLength={coverLetterMaxLength} aria-label="Cover letter text" aria-describedby="cover-letter-text-hint"
                    value={draft.text} onChange={event => {
                    setEdits({ ...draft, text: event.target.value }); onDirty(true); setNotice('');
                }} /></label>
                <small id="cover-letter-text-hint">Use the greeting you want pasted into the application.</small>
                <button type="submit" disabled={!dirty}>Save cover letter</button>
                {dirty && <button type="button" onClick={() => {
                    if (window.confirm('Discard the unsaved cover letter?')) load(draft.id);
                }}>Discard cover letter changes</button>}
            </fieldset>
            {notice && <p role="status">{notice}</p>}
            {error && <p className="error" role="alert">{error}</p>}
        </form>
    </details>;
}

function TrackForm({ client, saved, resumes, letters, defaultCoverLetterId, reload, busy, setBusy, setError, onSaved, onDraft }: {
    client: Client; saved: Track | null; resumes: Resume[]; letters: CoverLetter[]; defaultCoverLetterId?: string | null;
    reload(): Promise<void>; busy: boolean;
    setBusy(value: boolean): void; setError(value: string): void; onSaved(track: Track): void; onDraft(): void;
}) {
    const [revision, setRevision] = useState(saved?.revision);
    const [name, setName] = useState(saved?.name ?? '');
    const [enabled, setEnabled] = useState(saved?.enabled ?? true);
    const [resumeId, setResumeId] = useState(saved?.resumeId ?? '');
    const [coverLetterId, setCoverLetterId] = useState(saved?.coverLetterId ?? '');
    const [titles, setTitles] = useState(saved?.search.targetTitles?.join('\n') ?? '');
    const [sourceOverrides, setSources] = useState(saved?.search.sources ?? []);
    const [location, setLocation] = useState(saved?.search.location ?? '');
    const [remote, setRemote] = useState(saved?.search.remotePreference ?? '');
    const [employment, setEmployment] = useState(saved?.search.employmentType ?? '');
    const [floor, setFloor] = useState(saved?.search.compensation?.amount.toString() ?? '');
    const [period, setPeriod] = useState(saved?.search.compensation?.period ?? 'year');
    const [search, setSearch] = useState(saved?.searchSchedule ?? null);
    const [preparation, setPreparation] = useState(saved?.preparationSchedule ?? null);
    const inherited: Track['effectiveSearch'] | undefined = saved
        ? Object.fromEntries(Object.entries(saved.effectiveSearch).filter(([key]) => !Object.hasOwn(saved.search, key)))
        : undefined;
    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        const overrides: Search = { ...saved?.search };
        delete overrides.targetTitles;
        delete overrides.sources;
        delete overrides.location;
        delete overrides.remotePreference;
        delete overrides.employmentType;
        delete overrides.compensation;
        if (titles.trim()) overrides.targetTitles = terms(titles);
        if (sourceOverrides.length) overrides.sources = sourceOverrides;
        if (location.trim()) overrides.location = location.trim();
        if (remote.trim()) overrides.remotePreference = remote.trim();
        if (employment.trim()) overrides.employmentType = employment.trim();
        if (floor) overrides.compensation = { amount: Number(floor), period };
        const patch = { name, enabled, resumeId: resumeId || null,
            ...(coverLetterId || saved?.coverLetterId ? { coverLetterId: coverLetterId || null } : {}),
            search: overrides, searchSchedule: search, preparationSchedule: preparation };
        try {
            const result = await client.automationRequest(saved ? `/api/job-tracks/${encodeURIComponent(saved.id)}` : '/api/job-tracks',
                saved ? 'PATCH' : 'POST', saved ? { expectedRevision: revision, patch } : patch) as Track;
            setRevision(result.revision);
            onSaved(result);
            await reload().catch(error => setError(`Track saved. ${textError(error)}`));
        } catch (error) { setError(textError(error)); }
        finally { setBusy(false); }
    }
    const defaultResume = resumes.find(resume => resume.default)?.label;
    const defaultLetter = letters.find(letter => letter.id === defaultCoverLetterId)?.name;
    return <form className="automation-form" onSubmit={submit} onChange={onDraft}>
        <fieldset disabled={busy} style={{ margin: 0 }}>
            <label>Track name<input value={name} required maxLength={80} onChange={e => setName(e.target.value)} /></label>
            <label><span><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />Track enabled</span></label>
            <label>Resume<select aria-label="Resume" value={resumeId} onChange={e => setResumeId(e.target.value)}>
                <option value="">Workspace default{defaultResume ? ` · ${defaultResume}` : ''}</option>
                {resumeId && !resumes.some(resume => resume.id === resumeId) && <option value={resumeId}>Selected resume unavailable</option>}
                {resumes.map(resume => <option key={resume.id} value={resume.id}>{resume.label}</option>)}
            </select></label>
            <label>Cover letter<select aria-label="Cover letter" value={coverLetterId} onChange={event => setCoverLetterId(event.target.value)}>
                <option value="">Workspace default{defaultLetter ? ` · ${defaultLetter}` : ''}</option>
                <option value="none">No cover letter</option>
                {coverLetterId && coverLetterId !== 'none' && !letters.some(letter => letter.id === coverLetterId)
                    && <option value={coverLetterId}>Selected cover letter unavailable</option>}
                {letters.map(letter => <option key={letter.id} value={letter.id}>{letter.name}</option>)}
            </select></label>
            <label>Target titles<textarea rows={3} value={titles} placeholder={inherited?.targetTitles?.join('\n')}
                onChange={e => setTitles(e.target.value)} /><small>One title per line. Leave blank to use workspace preferences.</small></label>
            <details className="automation-disclosure"><summary>Search overrides</summary><fieldset className="automation-disclosure-body">
                <legend>Sources</legend>
                {Object.entries(sources).map(([key, label]) => <label key={key}><span><input type="checkbox" checked={sourceOverrides.includes(key)}
                    onChange={e => setSources(e.target.checked ? [...sourceOverrides, key] : sourceOverrides.filter(item => item !== key))} />{label}</span></label>)}
                <small>With none selected, use workspace sources{inherited?.sources ? ` · ${inherited.sources.join(', ')}` : ''}.</small>
                <label>Location<input value={location} placeholder={inherited?.location} onChange={e => setLocation(e.target.value)} /></label>
                <label>Remote preference<input value={remote} placeholder={inherited?.remotePreference} onChange={e => setRemote(e.target.value)} /></label>
                <label>Employment type<input value={employment} placeholder={inherited?.employmentType} onChange={e => setEmployment(e.target.value)} /></label>
                <label>Minimum compensation in USD<input type="number" min="1" step="1" value={floor} onChange={e => setFloor(e.target.value)} />
                    <small>{typeof inherited?.compensation === 'string' ? `Workspace floor · ${inherited.compensation}` : 'Leave blank to use the workspace floor.'}</small></label>
                <label>Compensation period<select value={period} onChange={e => setPeriod(e.target.value === 'hour' ? 'hour' : 'year')}>
                    <option value="year">Per year</option><option value="hour">Per hour</option>
                </select></label>
            </fieldset></details>
            <ScheduleInput label="Search schedule" value={search} change={setSearch} />
            <ScheduleInput label="Preparation schedule" value={preparation} change={setPreparation} />
            <button type="submit" disabled={search?.days.length === 0 || preparation?.days.length === 0}>{saved ? 'Save track' : 'Create track'}</button>
        </fieldset>
    </form>;
}

export function JobTracks({ client, dirtyChanged }: { client: Client; dirtyChanged(value: boolean): void }) {
    const [data, setData] = useState<Data | null>(null);
    const [resumes, setResumes] = useState<Resume[]>([]);
    const [letters, setLetters] = useState<CoverLetter[]>([]);
    const [letterLoadError, setLetterLoadError] = useState('');
    const [selected, setSelected] = useState('');
    const [editVersion, setEditVersion] = useState(0);
    const [busy, setBusy] = useState(false);
    const [trackDirty, setTrackDirty] = useState(false);
    const [letterDirty, setLetterDirty] = useState(false);
    const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
    const [error, setError] = useState('');
    const reloadVersion = useRef(0);
    const reload = useCallback(async () => {
        const version = ++reloadVersion.current;
        void client.automationRequest('/api/cover-letters').then(value => {
            if (version !== reloadVersion.current) return;
            setLetters(value as CoverLetter[]);
            setLetterLoadError('');
        }, failure => {
            if (version === reloadVersion.current) setLetterLoadError(textError(failure));
        });
        try {
            const [value, workspace] = await Promise.all([client.automationRequest('/api/job-tracks'), client.state()]);
            if (version !== reloadVersion.current) return;
            setData(value as Data);
            setResumes(workspace.resumes);
        } catch (failure) {
            if (version === reloadVersion.current) throw failure;
        }
    }, [client]);
    useEffect(() => {
        void reload().catch(error => setError(textError(error)));
        return () => { reloadVersion.current++; };
    }, [reload]);
    useEffect(() => {
        dirtyChanged(trackDirty || letterDirty || settingsDraft !== null || busy);
        return () => dirtyChanged(false);
    }, [trackDirty, letterDirty, settingsDraft, busy, dirtyChanged]);
    const saved = data?.tracks.find(track => track.id === selected) ?? null;
    const settings = settingsDraft ?? data?.settings;
    function acknowledgeTrack(track: Track) {
        setData(current => {
            if (!current) return current;
            const tracks = [...current.tracks];
            const index = tracks.findIndex(savedTrack => savedTrack.id === track.id);
            if (index < 0) tracks.push(track);
            else tracks[index] = { ...tracks[index], ...track };
            return { ...current, tracks };
        });
        setTrackDirty(false);
        setSelected(track.id);
    }
    async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!settings || busy) return;
        setError('');
        setBusy(true);
        try {
            const acknowledged = await client.automationRequest('/api/job-tracks/settings', 'PATCH', { expectedRevision: settings.revision,
                patch: { timeZone: settings.timeZone, requireApproval: settings.requireApproval,
                    defaultCoverLetterId: settings.defaultCoverLetterId } }) as Settings;
            setData(current => current && { ...current, settings: acknowledged });
            setSettingsDraft(current => current === settingsDraft || current === null ? null : {
                ...acknowledged, timeZone: current.timeZone, requireApproval: current.requireApproval,
                defaultCoverLetterId: current.defaultCoverLetterId,
            });
            await reload();
        } catch (failure) { setError(textError(failure)); }
        finally { setBusy(false); }
    }
    return <section className="workspace-panel automation-settings-panel" aria-labelledby="job-tracks-title">
        <div className="workspace-panel-heading"><h2 id="job-tracks-title">Job Tracks</h2>
            <button type="button" disabled={busy} onClick={() => void reload().catch(error => setError(textError(error)))}>Refresh tracks</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {data && settings && <>
            <form className="automation-form" onSubmit={saveSettings}>
                <label>Approval before scheduled preparation<select value={settings.requireApproval ? 'required' : 'automatic'}
                    onChange={event => setSettingsDraft({ ...settings, requireApproval: event.target.value === 'required' })}>
                    <option value="required">Require approval</option><option value="automatic">Automatically prepare clear matches</option>
                </select></label>
                <label>Workspace time zone<input required value={settings.timeZone}
                    onChange={event => setSettingsDraft({ ...settings, timeZone: event.target.value })} /></label>
                <label>Workspace default cover letter<select aria-label="Workspace default cover letter" value={settings.defaultCoverLetterId ?? ''}
                    onChange={event => setSettingsDraft({ ...settings, defaultCoverLetterId: event.target.value || null })}>
                    <option value="">No cover letter</option>
                    {settings.defaultCoverLetterId && !letters.some(letter => letter.id === settings.defaultCoverLetterId)
                        && <option value={settings.defaultCoverLetterId}>Selected cover letter unavailable</option>}
                    {letters.map(letter => <option key={letter.id} value={letter.id}>{letter.name}</option>)}
                </select></label>
                <button type="submit" disabled={busy}>Save workspace settings</button>
                {settingsDraft && <button type="button" disabled={busy} onClick={() => setSettingsDraft(null)}>Load saved workspace settings</button>}
            </form>
            {letterLoadError && <p className="error" role="alert">Could not refresh cover letters. {letterLoadError}</p>}
            <CoverLetterLibrary client={client} letters={letters} busy={busy} setBusy={setBusy} onDirty={setLetterDirty}
                onSaved={letter => {
                    reloadVersion.current++;
                    setLetters(current => current.some(item => item.id === letter.id)
                        ? current.map(item => item.id === letter.id && BigInt(letter.revision) > BigInt(item.revision) ? letter : item)
                        : [...current, letter]);
                }} />
            <p>{data.settings.scheduleId ? 'Host schedule registered.' : 'Host schedule setup required. Ask Job Apply to set up Job Tracks scheduling in Codex.'}</p>
            <label>Track<select aria-label="Track" value={selected} disabled={busy} onChange={e => {
                if (trackDirty && !window.confirm('Discard unsaved track settings?')) return;
                setTrackDirty(false);
                setSelected(e.target.value);
                setError('');
            }}>
                <option value="">New track</option>{data.tracks.map(track => <option key={track.id} value={track.id}>{track.name}</option>)}
            </select></label>
            {saved && <div>
                <StageStatus label="Search" stage={saved.stages?.search} zone={data.settings.timeZone} />
                <StageStatus label="Preparation" stage={saved.stages?.preparation} zone={data.settings.timeZone} />
                <button type="button" disabled={busy} onClick={() => {
                    setEditVersion(value => value + 1);
                    setTrackDirty(false);
                    setError('');
                }}>Load saved track settings</button>
            </div>}
            <TrackForm key={`${selected}:${editVersion}`} client={client} saved={saved} resumes={resumes}
                letters={letters} defaultCoverLetterId={data.settings.defaultCoverLetterId} reload={reload} busy={busy}
                setBusy={setBusy} setError={setError} onDraft={() => setTrackDirty(true)} onSaved={acknowledgeTrack} />
        </>}
    </section>;
}
