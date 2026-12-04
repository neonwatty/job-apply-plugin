#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const declines = new Set([
  'decline to answer',
  "i don't want to answer",
  'i do not want to answer',
  'i do not wish to answer',
  'i do not wish to self-identify',
  'i prefer not to answer',
  'i prefer not to say',
  'prefer not to answer',
  'prefer not to say',
]);

function isDecline(label) {
  const normalized = label.normalize('NFKC').toLowerCase().replaceAll('’', "'")
    .trim().replace(/\s+/gu, ' ').replace(/\.$/u, '');
  return declines.has(normalized);
}

function declineOption(input) {
  const fields = ['fieldClass', 'savedValue', 'optionLabels'];
  if (!input || typeof input !== 'object' || Object.keys(input).length !== fields.length
    || fields.some(field => !Object.hasOwn(input, field))
    || typeof input.fieldClass !== 'string' || typeof input.savedValue !== 'string'
    || !Array.isArray(input.optionLabels) || input.optionLabels.some(label => typeof label !== 'string')) {
    throw new Error('invalid Workday decline lookup');
  }
  if (input.fieldClass !== 'disability_status' || !isDecline(input.savedValue)) return null;
  const matches = input.optionLabels.map((label, index) => isDecline(label) ? index : null)
    .filter(index => index !== null);
  return matches.length === 1 ? matches[0] : null;
}

try {
  if (process.argv.length !== 4 || process.argv[2] !== '--input' || process.argv[3] === '-') {
    throw new Error('invalid Workday decline lookup');
  }
  const input = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  process.stdout.write(JSON.stringify({ optionIndex: declineOption(input) }) + '\n');
} catch {
  process.stdout.write('{"error":"invalid Workday decline lookup"}\n');
  process.exitCode = 2;
}
