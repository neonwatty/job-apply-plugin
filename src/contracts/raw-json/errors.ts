import type { PythonText } from "../python-text.js";
import { pointContents } from "./point-text-codec.js";

export class PythonJsonError extends Error {
  readonly reason = "syntax" as const;

  constructor(readonly offset: number) {
    super(`Invalid JSON at code-point offset ${offset}`);
    this.name = "PythonJsonError";
  }
}

export class PythonPointJsonDecodeError extends Error {
  readonly lineno: number;
  readonly colno: number;
  constructor(readonly msg: string, readonly doc: PythonText, readonly pos: number) {
    let line = 1, lastLine = -1;
    for (let index = 0; index < pos; index++) {
      if (pointContents(doc)[index] === 10) { line++; lastLine = index; }
    }
    const column = pos - lastLine;
    super(`${msg}: line ${line} column ${column} (char ${pos})`);
    this.name = "JSONDecodeError";
    this.lineno = line;
    this.colno = column;
  }
}

export class PythonPointJsonValueError extends Error {
  constructor(message: string) { super(message); this.name = "ValueError"; }
}

export class PythonPointJsonCircularError extends Error {
  constructor() { super("Circular reference detected"); this.name = "ValueError"; }
}
