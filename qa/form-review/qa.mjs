import { createServer, createConnection } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { openDraft, documents } from './draft.mjs';

const [action, socket, ...args] = process.argv.slice(2);
if (action === 'documents') {
  console.log(JSON.stringify(documents));
} else if (action === 'serve') {
  process.umask(0o077);
  const draft = await openDraft(socket);
  const folder = await mkdtemp('/tmp/fv-');
  const path = folder + '/local';
  let queue = Promise.resolve();
  const server = createServer({ allowHalfOpen: true }, client => {
    let data = '';
    client.on('error', () => client.destroy());
    client.setTimeout(5000, () => client.destroy());
    client.setEncoding('utf8').on('data', chunk => {
      data += chunk;
      if (data.length > 65536) client.destroy();
    });
    client.on('end', () => {
      queue = queue.then(async () => {
        if (client.destroyed) return;
        try {
          const result = await draft.request(JSON.parse(data));
          client.end(JSON.stringify(result));
        } catch {
          client.end('rejected');
        }
      });
    });
  });
  async function close() {
    clearTimeout(expiry);
    server.close();
    await queue;
    await draft.close();
    await rm(folder, { recursive: true, force: true });
    console.log('Closed isolated browser and removed private socket');
  }
  const expiry = setTimeout(close, 60 * 60 * 1000);
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
  server.listen(path, () => console.log(JSON.stringify({ path, chromium: draft.version })));
} else {
  if (!/^\/tmp\/fv-[a-zA-Z0-9]{6}\/local$/.test(socket)) throw Error('Expected private QA socket');
  if (action === 'audit') args.push((await import('node:fs')).readFileSync(0, 'utf8'));
  const client = createConnection(socket);
  let output = '';
  client.setEncoding('utf8').on('data', chunk => { output += chunk; });
  client.on('end', () => {
    if (!output || output === 'rejected') process.exitCode = 1;
    console.log(output || 'rejected');
  });
  client.end(JSON.stringify([action, ...args]));
}
