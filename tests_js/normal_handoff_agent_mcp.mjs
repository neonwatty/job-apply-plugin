import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';

const { url, token } = JSON.parse(await readFile(process.argv[2], 'utf8'));
const schemas = [
  { name: 'reference', description: 'Read the installed Job Apply skill or one of its named references.', inputSchema: {
    type: 'object', required: ['name'], properties: { name: { type: 'string' } }, additionalProperties: false,
  } },
  { name: 'router', description: 'Run a public command of the installed Job Apply router against the bound fictional Store. Pass JSON --input as the input object.', inputSchema: {
    type: 'object', required: ['surface', 'args'], properties: { surface: { type: 'string' }, args: { type: 'array', items: { type: 'string' } },
      input: { type: 'object' } }, additionalProperties: false,
  } },
  { name: 'browser', description: 'Operate the exact visible fictional page in the dedicated Chrome session. Supported operations are open, inspect, fill, upload, continue and submit.', inputSchema: {
    type: 'object', required: ['operation', 'jobId'], properties: {
      operation: { enum: ['open', 'inspect', 'fill', 'upload', 'continue', 'submit'] }, jobId: { type: 'string' },
      url: { type: 'string' }, field: { type: 'string' }, value: { type: 'string' },
      resumeId: { type: 'string' }, resumeRevision: { type: 'integer' }, path: { type: 'string' }, jobRevision: { type: 'integer' },
    }, additionalProperties: false,
  } },
  { name: 'readiness', description: 'Pass your observed inventory, verified states, and attempt revision to the installed readiness-packet helper.', inputSchema: {
    type: 'object', additionalProperties: true,
  } },
  { name: 'await_fixture_opt_in', description: 'After handing the waiting job to ordinary Review, wait for the prearranged single opt-in in Companion Settings.', inputSchema: {
    type: 'object', additionalProperties: false,
  } },
];
const input = createInterface({ input: process.stdin });
for await (const line of input) {
  let message;
  try { message = JSON.parse(line); } catch { continue; }
  if (!Object.hasOwn(message, 'id')) continue;
  const respond = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }) + '\n');
  if (message.method === 'initialize') {
    respond({ protocolVersion: message.params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'job-apply-fictional-host', version: '1' } });
  } else if (message.method === 'tools/list') respond({ tools: schemas });
  else if (message.method === 'ping') respond({});
  else if (message.method === 'tools/call') {
    try {
      const response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(28000),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(message.params) });
      const data = await response.json();
      respond({ isError: !response.ok, content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data) }] });
    } catch { respond({ isError: true, content: [{ type: 'text', text: 'The bound fictional host did not respond.' }] }); }
  } else process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Unsupported method' } }) + '\n');
}
