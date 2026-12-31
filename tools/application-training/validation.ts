import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parsePointDocument, type PointBuilder } from '../../src/contracts/raw-json/point-parser-core.js';
import { accepted, blocked, evidenceKey, repair } from './contracts.js';
import type { Decisions, Evidence, ExtractionRequest, ExtractionReturn, Form, Issue, Profile, Result } from './contracts.js';

export const directory = 'docs/goal-contracts/application-training/implementation-contracts/';
const ajv = new Ajv2020({ strict: true, strictRequired: false });
function compile<T>(file: string) {
  return ajv.compile<T>(JSON.parse(readFileSync(directory + file, 'utf8')));
}
const checks = {
  application: compile<Form>('application.schema.json'),
  candidate: compile<Profile>('../application-collection/schema-01/candidate.schema.json'),
  decisions: compile<Decisions>('decisions.schema.json'),
};
type Bodies = { application: Form; candidate: Profile; decisions: Decisions };
function asText(points: readonly number[]) {
  return points.map(point => String.fromCodePoint(point)).join('');
}
const reader: PointBuilder<unknown, string> = {
  key: asText, text: asText, literal: value => value,
  number(token) {
    const value = Number(token);
    if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) {
      throw new Error('unsupported number');
    }
    return value;
  },
  array() {
    const value: unknown[] = [];
    return { value, append(item) { value.push(item); } };
  },
  object() {
    const value: Record<string, unknown> = {};
    return { value, set(key, item) {
      if (Object.hasOwn(value, key)) throw new Error('duplicate key');
      Object.defineProperty(value, key, { value: item, enumerable: true, writable: true, configurable: true });
    } };
  },
};

export function parseBody(body: string): unknown {
  return parsePointDocument(Array.from(body, ch => ch.codePointAt(0)!), reader);
}

export function validateShape<K extends keyof Bodies>(kind: K, value: unknown): Result<Bodies[K]> {
  const check = checks[kind];
  if (!check(value)) {
    const error = check.errors?.[0];
    return repair(error?.instancePath ?? '', error?.message ?? 'invalid object', [], 'schema');
  }
  return accepted(value as Bodies[K]);
}

export function parseBodyAs<K extends keyof Bodies>(kind: K, body: string): Result<Bodies[K]> {
  let value: unknown;
  try { value = parseBody(body); }
  catch { return repair('', 'one JSON object with unique keys and finite numbers', [], 'syntax'); }
  return validateShape(kind, value);
}

export function calendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = Date.parse(date);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === date;
}

export type Pins = {
  recipient: string;
  task: string;
  instructions: string;
  revision: number;
  allowed: boolean;
  target: ExtractionRequest['target'];
  sources: readonly Evidence[];
};
export type Attempt = {
  id: string;
  path?: string;
  rule?: Issue['rule'];
  expected?: string;
  outcome: Result<unknown>['status'];
};
function validPins(pins: Pins): boolean {
  const target = pins.target;
  const texts = [pins.recipient, pins.task, pins.instructions,
    target.kind === 'application' ? target.form_id : target.profile_id];
  const revisions = [pins.revision, target.revision];
  if (target.kind === 'candidate' && target.base_revision !== null) revisions.push(target.base_revision);
  for (const src of pins.sources) {
    texts.push(src.source, src.locator);
    revisions.push(src.revision);
  }
  return pins.allowed && texts.every(s => typeof s === 'string' && s.trim()) &&
    revisions.every(n => Number.isSafeInteger(n) && n > 0) && pins.sources.length > 0 &&
    new Set(pins.sources.map(evidenceKey)).size === pins.sources.length;
}

// A single logical input. The private host owns this history and the referenced prior bodies.
export class Extraction {
  readonly #pins: Pins;
  readonly #attempts: Attempt[] = [];
  #pending: ExtractionRequest | undefined;
  #previous: ExtractionRequest['repair'];
  #closed = false;

  constructor(pins: Pins) {
    if (!validPins(pins)) throw new Error('invalid dispatch bindings');
    this.#pins = structuredClone(pins);
  }
  get history(): readonly Attempt[] { return structuredClone(this.#attempts); }

  issue(id: string): ExtractionRequest {
    if (this.#closed || this.#pending || !id.trim() || this.#attempts.some(a => a.id === id)) {
      throw new Error('operation unavailable');
    }
    this.#pending = {
      version: '0.1', operation_id: id, target: this.#pins.target, sources: this.#pins.sources,
      ...(this.#previous ? { repair: this.#previous } : {}),
    };
    return structuredClone(this.#pending);
  }

  consume<T>(reply: ExtractionReturn, current: Pins,
    validate: (request: ExtractionRequest, body: string) => Result<T>): Result<T> {
    const req = this.#pending;
    if (this.#closed || !req || req.operation_id !== reply.operation_id) return blocked('unexpected_operation');
    this.#pending = undefined;
    this.#closed = true;
    const id = req.operation_id;
    if (!current.allowed || !isDeepStrictEqual(current, this.#pins)) {
      this.#attempts.push({ id, outcome: 'blocked' });
      return blocked('stale_input');
    }
    const result = validate(structuredClone(req), reply.body);
    if (result.status !== 'repair') {
      this.#attempts.push({ id, outcome: result.status });
      return result;
    }
    const { rule, path, expected } = result.issue;
    const repeated = this.#attempts.some(a => a.rule === rule && a.path === path && a.expected === expected);
    const exhausted = this.#attempts.length >= 2;
    this.#attempts.push({ id, rule, path, expected, outcome: repeated || exhausted ? 'blocked' : 'repair' });
    if (repeated || exhausted) return blocked(repeated ? 'repeated_error' : 'repairs_exhausted');
    this.#previous = { previous_output_ref: id, issue: structuredClone(result.issue) };
    this.#closed = false;
    return result;
  }
}
