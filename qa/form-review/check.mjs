import assert from 'node:assert/strict';
import { documents, openDraft } from './draft.mjs';

const draft = await openDraft();
try {
  const before = await draft.request(['view']);
  assert.equal(before.controls.length, 8);
  await assert.rejects(draft.request(['set', 'all.url', '']));
  await assert.rejects(draft.request(['set', 'all.letter', '/tmp/unavailable']));
  await draft.request(['set', 'all.portfolio', 'Yes']);
  await draft.request(['set', 'all.letter', 'letter']);
  const start = await draft.request(['freeze']);
  assert.equal(start.id, before.id);
  await assert.rejects(draft.request(['observe', start.frozen + '0']));
  await assert.rejects(draft.request(['set', 'all.portfolio', 'No']));
  await assert.rejects(draft.request(['view']));
  const { controls, ...proof } = await draft.request(['observe', start.frozen]);
  assert.equal(controls.length, 9);
  assert.equal(controls.find(item => item.id === 'all.url').valid, false);
  assert.equal(controls.find(item => item.id === 'all.letter').files[0].sha256, documents.letter);
  assert.notEqual(documents.resume, documents.letter);
  assert.deepEqual(proof, { ...start, reads: 1 });
  const end = await draft.request(['verify', start.frozen]);
  assert.deepEqual(end, { ...proof, controls: undefined });
  console.log('PASS Chromium', draft.version);
} finally {
  await draft.close();
}
