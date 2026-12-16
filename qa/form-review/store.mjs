import { execFile } from 'node:child_process';
import { cp, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { packageNativeLock } from '../../scripts/smoke/package_native_lock.mjs';

const execute = promisify(execFile);

// Use the installed command surface against a fresh, fixture-only HOME.
export async function startStore(home, platform, resume, name) {
  const plugin = join(home, 'plugin');
  await mkdir(plugin);
  for (const path of ['apps/companion', 'runtime', 'native', 'package.json']) {
    await cp(new URL('../../' + path, import.meta.url), join(plugin, path), {
      recursive: true, filter: source => !/\/(node_modules|\.next)$/.test(source)
    });
  }
  await packageNativeLock(plugin);
  const command = join(plugin, 'apps/companion/command.mjs');
  const root = join(home, '.job-apply');
  async function cli(surface, action, args = [], input) {
    const file = join(home, 'input.json');
    if (input) {
      await writeFile(file, JSON.stringify(input), { mode: 0o600, flag: 'wx' });
      args = [...args, '--input', file];
    }
    try {
      const { stdout } = await execute(process.execPath, [command, surface, '--root', root, action, ...args],
        { env: { HOME: home, PATH: '' }, cwd: home, timeout: 20000 });
      return JSON.parse(stdout);
    } catch {
      throw Error('Fixture Store rejected ' + action);
    } finally {
      if (input) await unlink(file);
    }
  }
  await cli('store', 'init');
  const path = join(home, 'resume.txt');
  await writeFile(path, resume, { mode: 0o600 });
  const selected = await cli('store', 'resume-import', ['--path', path], { id: 'review', label: 'Fictional' });
  const version = ['--resume-id', selected.id, '--expected-resume-revision', String(selected.revision)];
  const facts = await cli('store', 'resume-facts-draft', version, { name });
  const confirmed = await cli('store', 'resume-facts-confirm', ['--resume-id', selected.id, '--expected-fact-revision',
    String(facts.revision), '--expected-content-revision', facts.contentRevision]);
  const job = { id: 'sample', url: 'https://127.0.0.1/jobs/sample', company: 'Studio', role: 'Artist', ats: platform };
  await cli('store', 'job-create', [], job);
  await cli('store', 'application-run-start', [...version, '--expected-fact-revision', String(confirmed.revision),
    '--owner-confirmed'], { jobIds: [job.id] });
  const { id, ...intake } = job;
  const initial = await cli('task', 'intake', [], intake);
  const result = await cli('task', 'select', ['--id', id, '--expected-revision', String(initial.job.revision),
    '--owner-confirmed']);
  const { attempt } = await cli('attempt', 'start', ['--id', id, '--owner', 'Review QA',
    '--expected-revision', String(result.job.revision)]);
  let active = true;
  async function handoff(status, input) {
    const response = await cli('attempt', 'handoff', ['--status', status], input);
    if (response.event !== 'handed_off') throw Error('Handoff failed');
    active = false;
    const saved = await cli('store', 'job-get', ['--id', id]);
    if (saved.status !== status) throw Error('Unconfirmed handoff');
    return status;
  }
  const close = async () => {
    if (active) await handoff('needs_info', { status: 'active' });
  };
  try {
    if (!resume.equals(await readFile(attempt.resume.path))) throw Error('Unexpected managed document');
    return { attemptRevision: attempt.job.revision, handoff, close,
      async session() {
        const { activity } = await cli('task', 'activity', ['--id', id]);
        return activity.session ? cli('store', 'session-load', ['--id', id]) : null;
      },
      async progress(input) {
        return cli('attempt', 'progress', [], input);
      },
      async screening() {
        return cli('task', 'screening-sources-update', ['--owner-confirmed'],
          { expectedRevision: 0, sources: { github: { content: 'Fictional portfolio work' } } });
      },
      async check() {
        if (!active || (await cli('attempt', 'heartbeat')).event !== 'heartbeat') throw Error('Lost attempt');
        const current = await cli('store', 'resume-facts-get', ['--resume-id', selected.id]);
        if (!current.current || current.state !== 'confirmed' || current.facts.name !== name) throw Error('Lost facts');
      } };
  } catch (error) {
    await close();
    throw error;
  }
}
