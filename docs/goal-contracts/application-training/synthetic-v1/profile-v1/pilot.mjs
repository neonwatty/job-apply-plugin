// Offline helper. It never queries a model or reads a user's Store.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
import Ajv2020 from 'ajv/dist/2020.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const ids = ['s01', 's02', 's25'];
const read = (name) => readFileSync(join(root, name), 'utf8');
const json = (name) => JSON.parse(read(name));
const [mode, id, file] = process.argv.slice(2);
const source = (key) => json('sources/' + key + '.json');

function packet(key) {
  assert(ids.includes(key), 'Expected one of ' + ids.join(', '));
  return ['extraction.md', 'profile.schema.json', 'sources/' + key + '.json']
    .map((name) => read(name).trimEnd()).join('\n\n');
}

function validator() {
  const ajv = new Ajv2020({ strictTypes: false, strictRequired: false, allErrors: true });
  const validate = ajv.compile(json('profile.schema.json'));
  return (key, data) => {
    assert(ids.includes(key), 'Unknown case');
    const input = source(key);
    assert.equal(input.id, key);
    assert.equal(input.synthetic, true);
    assert.deepEqual(input.sources.map((s) => [s.id, s.kind]), [['resume', 'resume']]);
    assert(validate(data), ajv.errorsText(validate.errors));
    assert.equal(data.candidate, key);
    const groups = new Map();
    for (const fact of data.facts) {
      for (const ref of fact.evidence) {
        const [src, span] = ref.split(':');
        const [first, last = first] = span.split('-').map(Number);
        const lines = input.sources.find((s) => s.id === src)?.lines;
        assert(lines && first >= 1 && first <= last && last <= lines.length, 'Bad citation ' + ref);
      }
      const family = fact.field.split('.')[0];
      if (['experience', 'education', 'credential'].includes(family)) {
        if (groups.has(fact.group)) assert.equal(groups.get(fact.group), family, 'Unrelated records share a group');
        groups.set(fact.group, family);
      }
    }
    for (const fact of data.facts) {
      if (fact.group) assert(groups.has(fact.group), 'Unattached group ' + fact.group);
    }
    return data.facts.length;
  };
}

if (mode === 'prompt') {
  process.stdout.write(packet(id));
} else if (mode === 'check' && file) {
  const count = validator()(id, JSON.parse(readFileSync(file, 'utf8')));
  console.log(id, count, 'output rows. Structure and citation bounds passed. Semantic review required.');
} else if (mode === 'references') {
  const check = validator();
  for (const key of ids) {
    const count = check(key, json('reference/' + key + '.json'));
    console.log(key, count, 'reference rows. Structure and citation bounds passed.');
  }
} else {
  throw new Error('Use prompt <id>, check <id> <file>, or references');
}
