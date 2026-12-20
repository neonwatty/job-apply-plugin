import { pointContents } from "./point-text-codec.js";
export class PythonJsonError extends Error {
    offset;
    reason = "syntax";
    constructor(offset) {
        super(`Invalid JSON at code-point offset ${offset}`);
        this.offset = offset;
        this.name = "PythonJsonError";
    }
}
export class PythonPointJsonDecodeError extends Error {
    msg;
    doc;
    pos;
    lineno;
    colno;
    constructor(msg, doc, pos) {
        let line = 1, lastLine = -1;
        for (let index = 0; index < pos; index++) {
            if (pointContents(doc)[index] === 10) {
                line++;
                lastLine = index;
            }
        }
        const column = pos - lastLine;
        super(`${msg}: line ${line} column ${column} (char ${pos})`);
        this.msg = msg;
        this.doc = doc;
        this.pos = pos;
        this.name = "JSONDecodeError";
        this.lineno = line;
        this.colno = column;
    }
}
export class PythonPointJsonValueError extends Error {
    constructor(message) { super(message); this.name = "ValueError"; }
}
export class PythonPointJsonCircularError extends Error {
    constructor() { super("Circular reference detected"); this.name = "ValueError"; }
}
