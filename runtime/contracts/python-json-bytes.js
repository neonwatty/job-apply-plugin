import { detectPythonJsonEncoding, requireBuffer } from './python-json-encoding.js';
import { PythonText } from "./python-text.js";
import { decodePythonUtf8 } from "./python-utf8-decode.js";
import { decodePythonUtf16 } from "./python-utf16-decode.js";
import { decodePythonUtf32 } from "./python-utf32-decode.js";
export function decodePythonJsonBytes(input) {
    requireBuffer(input);
    const bytes = Buffer.from(input);
    const encoding = detectPythonJsonEncoding(bytes);
    let points;
    switch (encoding) {
        case "utf-8":
            points = decodePythonUtf8(bytes);
            break;
        case "utf-8-sig":
            points = decodePythonUtf8(bytes.subarray(3));
            break;
        case "utf-16":
            points = decodePythonUtf16(bytes, 2, bytes[0] === 0xff);
            break;
        case "utf-16-le":
            points = decodePythonUtf16(bytes, 0, true);
            break;
        case "utf-16-be":
            points = decodePythonUtf16(bytes, 0, false);
            break;
        case "utf-32":
            points = decodePythonUtf32(bytes, 4, bytes[0] === 0xff);
            break;
        case "utf-32-le":
            points = decodePythonUtf32(bytes, 0, true);
            break;
        case "utf-32-be":
            points = decodePythonUtf32(bytes, 0, false);
            break;
    }
    return PythonText.fromCodePoints(points);
}
