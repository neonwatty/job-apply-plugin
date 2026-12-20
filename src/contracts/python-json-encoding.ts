type PythonJsonEncoding = "utf-8" | "utf-8-sig" | "utf-16" | "utf-16-le" | "utf-16-be"
  | "utf-32" | "utf-32-le" | "utf-32-be";

export function requireBuffer(bytes: Buffer): void {
  if (!Buffer.isBuffer(bytes) || !ArrayBuffer.isView(bytes)) throw new TypeError("Expected a Buffer");
}

export function detectPythonJsonEncoding(bytes: Buffer): PythonJsonEncoding {
  requireBuffer(bytes);
  if (bytes.length >= 4 && ((bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 0xfe && bytes[3] === 0xff)
    || (bytes[0] === 0xff && bytes[1] === 0xfe && bytes[2] === 0 && bytes[3] === 0))) return "utf-32";
  if (bytes.length >= 2 && ((bytes[0] === 0xfe && bytes[1] === 0xff)
    || (bytes[0] === 0xff && bytes[1] === 0xfe))) return "utf-16";
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8-sig";
  if (bytes.length >= 4) {
    if (bytes[0] === 0) return bytes[1] ? "utf-16-be" : "utf-32-be";
    if (bytes[1] === 0) return bytes[2] || bytes[3] ? "utf-16-le" : "utf-32-le";
  } else if (bytes.length === 2) {
    if (bytes[0] === 0) return "utf-16-be";
    if (bytes[1] === 0) return "utf-16-le";
  }
  return "utf-8";
}
