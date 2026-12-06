import { useEffect, useMemo, useState } from 'react';
import { createSubmissionLabClient, type LabPreview, type LabReport, type LabState } from './submission-lab-client';
import './submission-lab.css';

const outcomeLabels: Record<string, string> = {
    at_review: 'Awaiting Review', claimed: 'Submitting', pending: 'Ready to submit', awaiting_approval: 'Awaiting approval', in_progress: 'In progress',
    confirmed_submitted: 'Submitted', needs_attention: 'Needs attention', submission_uncertain: 'Submission uncertain',
    stopped: 'Stopped', expired: 'Approval expired',
};
const reasons: Record<string, string> = {
    review_changed: 'The application changed after approval.',
    submission_blocked: 'The submission check blocked this application.',
    run_unavailable: 'The test form is unavailable.',
    auto_off: 'Auto-submit is off.',
    unselected_track: 'This Job Track is outside the selected scope.',
    fresh_consent_required: 'Fresh consent is required.',
    verify_previous: 'Verify the previous submission before continuing.',
    scope_changed: 'The Auto-submit setting, Job Track, or job changed.',
    claim_expired: 'The internal claim expired.',
};

function Preview({ preview }: { preview: LabPreview }) {
    return <div className="lab-previews">
        {preview.jobs.map((job, index) => <details key={job.runId} open={index === 0}>
            <summary>{job.role} at {job.employer}</summary>
            <dl className="lab-fields">
                <dt>Destination</dt><dd>{job.destination}</dd>
                <dt>Résumé</dt><dd><a href={`${job.destination}/__qa/lab-resume`} target="_blank" rel="noreferrer">{job.resume}</a></dd>
                {job.fields.map(field => <div className="lab-field" key={field.id}><dt>{field.label}</dt><dd>{field.value || 'Blank'}</dd></div>)}
            </dl>
        </details>)}
    </div>;
}

function Outcomes({ report }: { report: LabReport }) {
    return <section aria-labelledby="lab-outcomes" className="workspace-panel lab-panel">
        <h2 id="lab-outcomes">Batch outcomes</h2>
        <ul className="lab-jobs">
            {report.jobs.map(job => <li key={job.runId}>
                <div><strong>{job.role}</strong><p>{job.employer}</p></div>
                <div><strong>{outcomeLabels[job.status] ?? job.status}</strong>
                    {job.reason && <p>{reasons[job.reason]}</p>}
                    {job.receiptId && <details><summary>Receipt</summary><code>{job.receiptId}</code></details>}
                </div>
            </li>)}
        </ul>
    </section>;
}

export function SubmissionLab({ token }: { token: string }) {
    const client = useMemo(() => createSubmissionLabClient(token), [token]);
    const [state, setState] = useState<LabState | null>(null);
    const [pendingApproval, setPendingApproval] = useState<boolean | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [preview, setPreview] = useState<LabPreview | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [submittingBatchId, setSubmittingBatchId] = useState<string | null>(null);
    const [stopping, setStopping] = useState(false);
    const [error, setError] = useState('');
    const [settingTrackAuto, setSettingTrackAuto] = useState(false);
    const autoSession = state?.session?.trackAuto === true;

    useEffect(() => {
        const controller = new AbortController();
        void client.load(controller.signal).then(setState).catch(cause => {
            if (!controller.signal.aborted) setError(cause.message);
        });
        return () => controller.abort();
    }, [client]);

    useEffect(() => {
        if (!autoSession) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function poll() {
            try {
                const fresh = await client.load(controller.signal);
                setState(current => current && fresh.trackAuto.generation >= current.trackAuto.generation
                    ? { ...current, trackAuto: fresh.trackAuto } : current);
            } catch { /* The explicit refresh remains available. */ }
            if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 750);
        }
        void poll();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [autoSession, client]);

    async function changeTrackAuto(enabled: boolean, trackIds: string[]) {
        if (!state) return;
        setSettingTrackAuto(true);
        setError('');
        try {
            const trackAuto = await client.setTrackAuto(enabled, trackIds, state.trackAuto.generation);
            setState(current => current && { ...current, trackAuto });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to change Track Auto-submit.');
            await refresh().catch(() => {});
        } finally { setSettingTrackAuto(false); }
    }

    async function perform(action: string, operation: () => Promise<void>) {
        setBusy(action);
        setError('');
        try { await operation(); }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to complete this action.');
            if (action === 'submit') await refresh().catch(() => {});
        }
        finally { setBusy(null); }
    }
    async function refresh() {
        const fresh = await client.load();
        setState(fresh);
        if (!fresh.session || fresh.report?.batchId !== preview?.batchId) setPreview(null);
    }
    async function executeApproved(batchId: string) {
        setSubmittingBatchId(batchId);
        try {
            const result = await client.execute(batchId);
            setState(current => current && { ...current, report: {
                ...result, status: current.report?.status === 'stopped' ? 'stopped' : result.status,
            } });
        } finally { setSubmittingBatchId(null); }
    }
    async function changeApproval(enabled: boolean) {
        setPendingApproval(enabled);
        setError('');
        try {
            const setting = await client.setApproval(enabled);
            if (!enabled) setPreview(null);
            setState(current => current && { ...current, approvalEnabled: setting.approvalEnabled,
                report: current.report?.status === 'finished' ? current.report : setting.report ?? current.report,
            });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to change the approval setting.');
            await refresh().catch(() => {});
        } finally { setPendingApproval(null); }
    }
    async function stop(batchId: string) {
        setStopping(true);
        setError('');
        try {
            const report = await client.stop(batchId);
            setState(current => {
                if (!current) return current;
                const settled = current.report?.status === 'finished' ? current.report.jobs : null;
                return { ...current, report: { ...report, jobs: settled ?? report.jobs } };
            });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to stop the batch.');
        } finally { setStopping(false); }
    }
    const session = state?.session, report = state?.report;
    const approvalEnabled = state?.approvalEnabled === true;
    const trackAuto = state?.trackAuto;
    const settingApproval = pendingApproval !== null;
    const reviewed = Boolean(session?.runs.every(run => run.reviewed));
    const untouchedBatch = report?.status === 'stopped' && report.jobs.every(job => job.status === 'stopped');
    const canReviewBatch = approvalEnabled && (!report || report.status === 'awaiting_approval' || untouchedBatch);
    const canApprove = approvalEnabled && preview && (!report || report.status === 'awaiting_approval');
    const stoppableBatchId = report?.status === 'stopped' ? null
        : submittingBatchId ?? (report?.status === 'approved' ? report.batchId : null);
    const status = submittingBatchId ? (report?.status === 'stopped' ? 'Stopping remaining jobs…' : 'Submitting the approved test applications…')
        : report?.status === 'finished' ? 'Batch finished.'
        : report?.status === 'stopped' ? 'Batch stopped.'
        : report?.status === 'approved' ? 'Batch approved. You can resume submission.'
        : report?.status === 'expired' ? 'Batch approval expired.'
        : reviewed && !approvalEnabled ? 'All selected jobs reached Review.'
        : busy ? 'Working…' : state ? '' : 'Loading submission lab…';

    return <section className="submission-lab" aria-labelledby="lab-title">
        <header className="workspace-hero">
            <div className="workspace-hero-copy"><h1 id="lab-title">Submission lab</h1>
                <p>Try submission modes with fictional Greenhouse applications.</p></div>
            <div className="workspace-hero-actions"><button type="button" className="secondary" disabled={Boolean(busy) || stopping || settingApproval}
                onClick={() => void perform('refresh', refresh)}>Refresh status</button></div>
        </header>
        <p className="workspace-status" role="status">{status}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {state && <div className="workspace-panel lab-panel">
            <label className="lab-toggle">
                <span><strong>Submit after approval</strong>
                    <span id="lab-mode-description">{(pendingApproval ?? approvalEnabled)
                        ? 'All test applications require approval before sending.'
                        : 'All test applications stop at Review.'}</span>
                </span>
                <input type="checkbox" role="switch" aria-label="Submit after approval" aria-describedby="lab-mode-description"
                    checked={pendingApproval ?? approvalEnabled} disabled={settingApproval || stopping || Boolean(busy && !submittingBatchId)}
                    onChange={event => void changeApproval(event.target.checked)} />
            </label>
        </div>}
        {trackAuto && <section className="workspace-panel lab-panel" aria-label="Track Auto-submit">
            <label className="lab-toggle">
                <span><strong>Auto-submit</strong><span id="track-auto-description">Send eligible fictional applications from the selected Job Tracks, including future jobs.</span></span>
                <input type="checkbox" role="switch" aria-label="Auto-submit" aria-describedby="track-auto-description"
                    checked={trackAuto.enabled} disabled={settingTrackAuto || !trackAuto.trackIds.length}
                    onChange={event => void changeTrackAuto(event.target.checked, trackAuto.trackIds)} />
            </label>
            <fieldset className="lab-options" disabled={settingTrackAuto}>
                <legend>Auto-submit Job Tracks</legend>
                {trackAuto.tracks.map(track => <label key={track.id}>
                    <input type="checkbox" checked={trackAuto.trackIds.includes(track.id)} onChange={event => {
                        const ids = event.target.checked ? [...trackAuto.trackIds, track.id] : trackAuto.trackIds.filter(id => id !== track.id);
                        void changeTrackAuto(trackAuto.enabled && ids.length > 0, ids);
                    }} /> {track.name}
                </label>)}
            </fieldset>
        </section>}
        {state && (!session || autoSession) && <form className="workspace-panel lab-panel" onSubmit={event => {
            event.preventDefault();
            const track = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'track-auto';
            void perform('start', async () => {
                const session = track ? await client.startTrackAuto(selected) : await client.start(selected);
                if (track) {
                    setSelected([]);
                    const fresh = await client.load();
                    setState(fresh);
                } else setState(current => current && { ...current, session, report: null });
            });
        }}>
            <fieldset className="lab-options" disabled={Boolean(busy) || settingApproval}>
                <legend>Fictional jobs</legend>
                <p>Select one to three jobs.</p>
                {state.jobs.filter(job => !autoSession || !session?.runs.some(run => run.jobId === job.jobId)).map(job => <label key={job.jobId}>
                    <input type="checkbox" checked={selected.includes(job.jobId)} onChange={event => {
                        const checked = event.target.checked;
                        setSelected(current => checked ? [...current, job.jobId] : current.filter(id => id !== job.jobId));
                    }} /> {job.role} at {job.employer}
                </label>)}
            </fieldset>
            <div className="button-row">
                {!autoSession && <button className="primary" type="submit" value="manual" disabled={Boolean(busy) || settingApproval || !selected.length}>Prepare test applications</button>}
                <button className={autoSession ? 'primary' : 'secondary'} type="submit" value="track-auto"
                    disabled={Boolean(busy) || !selected.length}>Prepare Track test applications</button>
            </div>
        </form>}
        {session?.trackAuto && <section className="workspace-panel lab-panel" aria-label="Track Auto-submit outcomes">
            <h2>Track test applications</h2>
            <p>Open each test form, load the fictional answers and résumé, and continue to Review.</p>
            <ol className="lab-jobs">
                {session.runs.map(run => {
                    const job = trackAuto?.jobs.find(entry => entry.runId === run.runId);
                    const track = trackAuto?.tracks.find(entry => entry.id === job?.trackId);
                    return <li key={run.runId}>
                        <div><strong>{run.role}</strong><p>{track?.name}</p></div>
                        <div><p>{job?.status === 'review_pending' ? 'Review pending' : outcomeLabels[job?.status ?? ''] ?? 'Checking status'}</p>
                            {job?.reason && reasons[job.reason] && <p>{reasons[job.reason]}</p>}
                            {job?.receiptId && <details><summary>Receipt</summary><code>{job.receiptId}</code></details>}
                            <a href={run.url} target="_blank" rel="noreferrer" aria-label={`Open test form for ${run.role}`}>Open test form</a></div>
                    </li>;
                })}
            </ol>
            <button className="secondary" type="button" disabled={Boolean(busy)} onClick={() => void perform('end', async () => {
                await client.end();
                setSelected([]);
                await refresh();
            })}>End lab session</button>
        </section>}
        {session && !session.trackAuto && <>
            <section className="workspace-panel lab-panel" aria-labelledby="lab-runs">
                <h2 id="lab-runs">Test applications</h2>
                <p>Open each test form, load the fictional answers and résumé, then continue to Review.</p>
                <ol className="lab-jobs">
                    {session.runs.map(run => <li key={run.runId}>
                        <div><strong>{run.role}</strong><p>{run.employer}</p></div>
                        <div><p>{run.reviewed ? 'Review reached' : 'Review pending'}</p>
                            <a href={run.url} target="_blank" rel="noreferrer" aria-label={`Open test form for ${run.role}`}>Open test form</a></div>
                    </li>)}
                </ol>
                <div className="button-row">
                    {!approvalEnabled && <button type="button" className="secondary" disabled={Boolean(busy) || settingApproval || reviewed}
                        onClick={() => void perform('review', async () => {
                            const session = await client.checkReviews();
                            setState(current => current && { ...current, session });
                        })}>Check reviews</button>}
                    {canReviewBatch && <button type="button" className={preview ? 'secondary' : 'primary'} disabled={Boolean(busy) || settingApproval}
                        onClick={() => void perform('preview', async () => {
                            const session = await client.checkReviews();
                            setState(current => current && { ...current, session });
                            if (session.runs.some(run => !run.reviewed)) {
                                throw new Error('Reach Review on each test form, then review the batch.');
                            }
                            const next = await client.preview();
                            setPreview(next);
                            setState(current => current && { ...current, report: null });
                        })}>{preview ? 'Refresh preview' : 'Review batch'}</button>}
                </div>
            </section>
            {preview && <section className="workspace-panel lab-panel" aria-labelledby="lab-preview">
                <h2 id="lab-preview">Approval preview</h2>
                <Preview preview={preview} />
                {canApprove && <><p>Companion sends these exact test applications in the order shown.</p>
                    <button className="primary" type="button" disabled={Boolean(busy) || settingApproval} onClick={() => void perform('submit', async () => {
                        await client.approve(preview);
                        await executeApproved(preview.batchId);
                    })}>Approve and submit</button></>}
            </section>}
            {report && report.status !== 'awaiting_approval' && <Outcomes report={report} />}
            <div className="button-row lab-actions">
                {approvalEnabled && report?.status === 'approved' && !submittingBatchId && <button className="primary" type="button" disabled={Boolean(busy) || stopping || settingApproval}
                    onClick={() => void perform('submit', () => executeApproved(report.batchId))}>Resume approved submission</button>}
                {stoppableBatchId && <button className="secondary" type="button" disabled={stopping || settingApproval || Boolean(busy && !submittingBatchId)}
                    onClick={() => void stop(stoppableBatchId)}>Stop remaining jobs</button>}
                <button className="secondary" type="button" disabled={Boolean(busy) || stopping || settingApproval}
                    onClick={() => void perform('end', async () => {
                        await client.end();
                        setSelected([]);
                        await refresh();
                    })}>End lab session</button>
            </div>
        </>}
    </section>;
}
