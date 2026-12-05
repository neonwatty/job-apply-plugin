import { useCallback, useEffect, useState } from 'react';
import { screeningSourceLabels, type ScreeningSource } from '../../../src/contracts/workspace/screening-sources';
import { ApiError, type Client } from './client';
import './screening-sources-settings.css';

type SourceStatus = { source: ScreeningSource; enabled: boolean };
type SourcesStatus = { revision: number; sources: SourceStatus[] };

function isSourceStatus(value: unknown): value is SourceStatus {
  return typeof value === 'object' && value !== null && 'source' in value
    && typeof value.source === 'string' && Object.hasOwn(screeningSourceLabels, value.source)
    && 'enabled' in value && typeof value.enabled === 'boolean';
}

function parseStatus(value: unknown): SourcesStatus {
  if (typeof value === 'object' && value !== null && 'revision' in value
    && typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision >= 0
    && 'sources' in value && Array.isArray(value.sources) && value.sources.every(isSourceStatus)) {
    return { revision: value.revision, sources: value.sources };
  }
  throw new Error('Screening sources status is unavailable.');
}

function latestStatus(current: SourcesStatus | null, incoming: SourcesStatus): SourcesStatus {
  return current && current.revision > incoming.revision ? current : incoming;
}

export function ScreeningSourcesSettings({ client, refreshKey }: { client: Client; refreshKey: number }) {
  const [saved, setSaved] = useState<SourcesStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rejectedRevision, setRejectedRevision] = useState<number | null>(null);
  const conflict = saved !== null && rejectedRevision !== null && saved.revision <= rejectedRevision;

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const status = parseStatus(await client.screeningSources(signal));
      if (signal?.aborted) return;
      setSaved(current => latestStatus(current, status));
    } catch {
      if (!signal?.aborted) setError('Could not load your screening sources.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [client]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, refreshKey]);

  async function save(source: ScreeningSource, change: { content: null } | { enabled: boolean }) {
    if (!saved || busy || loading || conflict) return;
    setBusy(true);
    setRejectedRevision(null);
    setNotice('');
    setError('');
    try {
      const status = parseStatus(await client.updateScreeningSource(saved.revision, source, change));
      setSaved(current => latestStatus(current, status));
      const label = screeningSourceLabels[source];
      setNotice('content' in change ? `${label} removed.` : `${label} ${change.enabled ? 'enabled' : 'turned off'}.`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setRejectedRevision(saved.revision);
      } else setError('Could not save your screening source setting.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="workspace-panel screening-sources-settings" aria-labelledby="screening-sources-title">
    <h2 id="screening-sources-title">Screening sources</h2>
    <p>Ask Job Apply to set up screening sources. It reads your LinkedIn profile in your browser after you choose it.
      Your résumé and LinkedIn come first for career history. You can also choose a portfolio, blog, GitHub profile, or career document for project details.</p>
    <button className="secondary" type="button" disabled={loading || busy} onClick={() => void load()}>Refresh sources</button>
    {loading ? <p role="status">Loading screening sources…</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    {rejectedRevision !== null ? <p role="alert" className="error">
      {conflict
        ? 'Screening sources changed elsewhere. Refresh to load the latest choices.'
        : 'Your change was not saved. Review the latest choices and try again.'}
    </p> : null}
    {error ? <p role="alert" className="error">{error}</p> : null}
    {saved?.sources.length === 0 && !loading ? <p>No additional sources saved.</p> : null}
    {saved && saved.sources.length > 0 ? <ul className="screening-sources-list">
      {saved.sources.map(({ source, enabled }) => {
        const label = screeningSourceLabels[source];
        return <li key={source}>
          <label className="lab-toggle"><span>{label}</span>
            <input type="checkbox" role="switch" aria-label={`Use ${label} for screening questions`}
              checked={enabled} disabled={loading || busy || conflict}
              onChange={event => void save(source, { enabled: event.target.checked })} />
          </label>
          <button className="secondary" type="button" disabled={loading || busy || conflict}
            onClick={() => void save(source, { content: null })}>Remove {label}</button>
        </li>;
      })}
    </ul> : null}
  </section>;
}
