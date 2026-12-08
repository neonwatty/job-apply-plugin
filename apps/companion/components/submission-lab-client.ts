export type LabJob = { jobId: string; employer: string; role: string };
export type LabRun = LabJob & { runId: string; url: string; reviewed: boolean };
export type LabSession = { runs: LabRun[]; trackAuto?: true };
export type TrackAutoSettingsState = {
    enabled: boolean; trackIds: string[]; generation: number;
    tracks: { id: string; name: string }[];
};
export type TrackAutoState = TrackAutoSettingsState & {
    jobs: { jobId: string; runId: string; trackId: string | null; status: string; reason?: string; receiptId?: string }[];
};
export type LabPreview = {
    batchId: string; batchRevision: string;
    jobs: (LabJob & { runId: string; destination: string; resume: string; fields: { id: string; label: string; value: string }[] })[];
};
export type LabReport = {
    batchId: string;
    status: 'awaiting_approval' | 'approved' | 'finished' | 'stopped' | 'expired';
    jobs: (LabJob & { runId: string; status: string; reason?: string; receiptId?: string })[];
};
export type LabState = { approvalEnabled: boolean; jobs: LabJob[]; manualSession: LabSession | null; trackSession: LabSession | null; report: LabReport | null; trackAuto: TrackAutoState };

export function createSubmissionLabClient(token: string) {
    async function request<T>(action?: string, body?: object, signal?: AbortSignal): Promise<T> {
        const deadline = AbortSignal.timeout(28_000);
        const response = await fetch(`/api/submission-lab${action ? `/${action}` : ''}`, {
            method: body ? 'POST' : 'GET', cache: 'no-store',
            signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
            headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(typeof payload.error?.message === 'string'
            ? payload.error.message : 'The submission lab is unavailable.');
        return payload as T;
    }
    return {
        load: (signal?: AbortSignal) => request<LabState>(undefined, undefined, signal),
        readTrackAuto: (signal?: AbortSignal) => request<TrackAutoSettingsState>('track-settings', undefined, signal),
        setApproval: (enabled: boolean) => request<Pick<LabState, 'approvalEnabled' | 'report'>>('set-approval', { enabled }),
        setTrackAuto: (enabled: boolean, trackIds: string[], expectedGeneration: number) =>
            request<TrackAutoSettingsState>('set-track-auto', { enabled, trackIds, expectedGeneration }),
        startTrackAuto: (jobIds: string[]) => request<LabSession>('start-track-auto', { jobIds }),
        start: (jobIds: string[]) => request<LabSession>('start', { jobIds }),
        checkReviews: () => request<LabSession>('check-reviews', {}),
        preview: () => request<LabPreview>('preview', {}),
        approve: ({ batchId, batchRevision }: LabPreview) => request('approve', { batchId, batchRevision, ownerConfirmed: true }),
        execute: (batchId: string) => request<LabReport>('execute', { batchId }),
        stop: (batchId: string) => request<LabReport>('stop', { batchId }),
        end: (mode: 'manual' | 'track') => request('end', { mode }),
    };
}
