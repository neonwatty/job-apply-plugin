export function ashbyJobPath(value: string | null): string | null {
  try {
    const url = new URL(value ?? '');
    if (url.origin !== 'https://jobs.ashbyhq.com' || url.username || url.password) return null;
    const posting = /^(\/[a-z0-9][a-z0-9._-]*\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/application)?\/?$/iu.exec(url.pathname);
    return posting?.[1] ?? null;
  } catch { return null; }
}

export function isScheduledAshbyJobUrl(url: string | null): boolean {
  return url !== null && !url.includes('#') && ashbyJobPath(url) !== null;
}
