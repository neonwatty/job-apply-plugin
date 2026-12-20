export class PathLoopError extends Error {
  constructor() {
    super("Symlink loop during path resolution");
    this.name = "RuntimeError";
  }
}

/** Python PurePosixPath construction, retaining parent components and // anchor. */
export function constructPosixPath(base: string, child: string): string {
  const raw = child.startsWith("/") || !base ? child : `${base}${base.endsWith("/") ? "" : "/"}${child}`;
  const anchor = raw.startsWith("//") && !raw.startsWith("///") ? "//" : raw.startsWith("/") ? "/" : "";
  const parts = raw.split("/").filter((part) => part !== "" && part !== ".");
  return anchor + parts.join("/") || ".";
}
