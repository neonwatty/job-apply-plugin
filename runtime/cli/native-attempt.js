import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
async function attemptStoreRoot(path) {
    if (process.platform !== 'win32')
        return path;
    const { canonicalWindowsRoot } = await import('../store/windows-activation.js');
    return canonicalWindowsRoot(path);
}
/** Keep addon/module bootstrap failures inside the same value-free envelope. */
export async function runAttemptCli(args) {
    let invalid = false;
    try {
        const protocol = await import('./attempt-protocol.js');
        const { canonicalJson } = await import('../contracts/workspace/canonical-json.js');
        const { get } = await import('../contracts/workspace/values.js');
        const executable = fileURLToPath(import.meta.url);
        if (args.includes('--broker')) {
            if (args.length !== 3 || args[0] !== '--broker' || args[1] !== '--root') {
                invalid = true;
                throw new Error('invalid invocation');
            }
            const root = await attemptStoreRoot(protocol.resolveAttemptRoot(args[2], process.env, homedir()));
            const pluginRoot = realpathSync(resolve(dirname(executable), '../..'));
            const { resolvePackagedNativeLock } = await import('../package/native-lock-artifact.js');
            const { withNativeStore } = await import('../store/native-store-provider.js');
            const { NativeJobsRepository } = await import('../store/native-jobs.js');
            const { ClaimsService } = await import('../workspace-core/claims.js');
            const { ApplicationAuthorityService } = await import('../workspace-core/application-authority.js');
            const { loadNormalHandoffFixture } = await import('../workspace-core/normal-handoff-fixture.js');
            const { NormalHandoffReview } = await import('../workspace-core/normal-handoff-review.js');
            const { NativeLiveSubmissionLedger } = await import('../store/native-live-submission-ledger.js');
            const { runAttemptBroker } = await import('./attempt-broker.js');
            await withNativeStore(root, await resolvePackagedNativeLock(pluginRoot), async (provider) => {
                const repository = new NativeJobsRepository(root, provider);
                const fixture = await loadNormalHandoffFixture(root);
                const normal = fixture ? { fixture, ledger: new NativeLiveSubmissionLedger(root) } : undefined;
                const normalReview = normal?.fixture.browser === 'retained'
                    ? new NormalHandoffReview(normal.fixture, repository, normal.ledger) : undefined;
                const broker = normalReview ? { normalReview } : {};
                await runAttemptBroker(root, new ClaimsService(repository), provider, broker, new ApplicationAuthorityService(repository, undefined, normal));
            });
            return { output: '', exitCode: 0 };
        }
        let invocation;
        try {
            invocation = protocol.parseAttemptArgs(args, process.env, homedir());
        }
        catch (error) {
            if (error instanceof protocol.AttemptHelp) {
                return { output: 'Detached, Store-scoped broker for one canonical application attempt.\n'
                        + 'Usage: job-apply-attempt [--root ROOT] {start,restart-review,heartbeat,screening-sources,progress,authority-evaluate,handoff}\n'
                        + 'start / restart-review: --id ID --owner OWNER --expected-revision INTEGER\n'
                        + 'scheduled start: --track-run RUN (requires a current Job Track preparation slot)\n'
                        + 'restart-review: --owner-confirmed-not-submitted\n'
                        + 'screening-sources: --id ID --expected-revision INTEGER --expected-source-revision INTEGER --sources KEY[,KEY]\n'
                        + 'progress / authority-evaluate: --input FILE; handoff: --status {needs_info,awaiting_review} --input FILE\n', exitCode: 0 };
            }
            invalid = error instanceof protocol.AttemptInvocationError;
            throw error;
        }
        const request = await protocol.attemptRequest(invocation);
        const { requestAttempt } = await import('./attempt-broker.js');
        const root = await attemptStoreRoot(invocation.root);
        const ask = () => requestAttempt(root, request, {
            start: invocation.kind === 'start' || invocation.kind === 'restart-review', executable,
        });
        // Windows clients read the pipe key from the private Store, which needs the addon scope.
        let response;
        if (process.platform === 'win32') {
            const { withNativeStore } = await import('../store/native-store-provider.js');
            const { resolvePackagedNativeLock } = await import('../package/native-lock-artifact.js');
            const pluginRoot = realpathSync(resolve(dirname(executable), '../..'));
            response = await withNativeStore(root, await resolvePackagedNativeLock(pluginRoot), ask);
        }
        else
            response = await ask();
        return { output: canonicalJson(response) + '\n', exitCode: get(response, 'ok') === true ? 0 : 2 };
    }
    catch {
        return { output: `{"error":{"code":"${invalid ? 'invalid_invocation' : 'attempt_unavailable'}"},"ok":false}\n`, exitCode: 2 };
    }
}
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
    const result = await runAttemptCli(process.argv.slice(2));
    process.stdout.write(result.output);
    process.exitCode = result.exitCode;
}
