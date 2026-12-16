import { createServer, createConnection } from 'node:net';
import { mkdtemp, rm, realpath } from 'node:fs/promises';
import { openDraft, documents } from './draft.mjs';

const [action, socket, ...args] = process.argv.slice(2);
if (action === 'documents') {
  console.log(JSON.stringify(documents));
} else if (action === 'serve') {
  process.umask(0o077);
  const writer = await mkdtemp('/tmp/fv-');
  const reader = await mkdtemp('/tmp/fv-');
  const draft = await openDraft(socket, await realpath(writer));
  let queue = Promise.resolve();
  function listen(folder, allowed) {
    const server = createServer({ allowHalfOpen: true }, client => {
      let data = '';
      client.on('error', () => client.destroy());
      client.setTimeout(30000, () => client.destroy());
      client.setEncoding('utf8').on('data', chunk => {
        data += chunk;
        if (data.length > 65536) client.destroy();
      });
      client.on('end', () => {
        queue = queue.then(async () => {
          if (client.destroyed) return;
          try {
            const input = JSON.parse(data);
            if (!Array.isArray(input) || !allowed.includes(input[0])) throw Error('Unsupported action');
            client.end(JSON.stringify(await draft.request(input)));
          } catch {
            client.end('rejected');
          }
        });
      });
    });
    return server.listen(folder + '/local');
  }
  const servers = [
    listen(writer, ['authorize', 'view', 'next', 'set', 'freeze', 'verify', 'correct', 'handoff']),
    listen(reader, ['observe', 'verify', 'audit'])
  ];
  console.log(JSON.stringify({ writer: writer + '/local', reader: reader + '/local', chromium: draft.version }));
  async function close() {
    clearTimeout(expiry);
    for (const server of servers) server.close();
    await queue;
    await draft.close();
    for (const folder of [reader, writer]) await rm(folder, { recursive: true, force: true });
    console.log('Closed isolated browser and removed disposable Store and private sockets');
  }
  const expiry = setTimeout(close, 60 * 60 * 1000);
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
} else {
  if (!/^\/tmp\/fv-[a-zA-Z0-9]{6}\/local$/.test(socket)) throw Error('Expected private QA socket');
  if (action === 'authorize') args.push((await import('node:fs')).readFileSync(0, 'utf8'));
  const client = createConnection(socket);
  let output = '';
  client.setEncoding('utf8').on('data', chunk => { output += chunk; });
  client.on('end', () => {
    if (!output || output === 'rejected') process.exitCode = 1;
    console.log(output || 'rejected');
  });
  client.end(JSON.stringify([action, ...args]));
}
