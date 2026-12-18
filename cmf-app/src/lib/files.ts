import path from "node:path";

export const uploadDir = () => path.resolve(process.env.UPLOAD_DIR ?? "./uploads");

/** Resolve a DB-stored relative path inside UPLOAD_DIR. Throws if it would escape the folder. */
export function resolveUploadPath(relative: string) {
  const base = uploadDir();
  const full = path.resolve(base, relative);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("Invalid file path");
  return full;
}

/** Safe-ish filename fragment for ZIP entries / downloads. */
export const safeName = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\w\-.]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "file";
