import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { resolveUploadPath } from "@/lib/files";

const TYPES = [
  { mime: "image/jpeg", ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "application/pdf", ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46] },
];

export type CheckedUpload = { bytes: Buffer; mime: string; ext: string; name: string };

/** The type comes from the file's first bytes, never from what the browser claims. */
export async function checkUpload(value: FormDataEntryValue | null, maxMb: number, allowPdf: boolean): Promise<CheckedUpload | null | "invalid"> {
  if (!(value instanceof File) || value.size === 0) return null;
  if (value.size > maxMb * 1024 * 1024) return "invalid";
  const bytes = Buffer.from(await value.arrayBuffer());
  const type = TYPES.find((t) => t.magic.every((b, i) => bytes[i] === b));
  if (!type || (!allowPdf && type.ext === "pdf")) return "invalid";
  return { bytes, mime: type.mime, ext: type.ext, name: value.name.slice(0, 150) || `upload.${type.ext}` };
}

export async function storePrivateFile(upload: CheckedUpload) {
  const relative = path.posix.join("applications", `${randomBytes(16).toString("hex")}.${upload.ext}`);
  const full = resolveUploadPath(relative);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, upload.bytes, { mode: 0o600 });
  const row = await db.file.create({
    data: { path: relative, originalName: upload.name, mime: upload.mime, size: upload.bytes.length, isPrivate: true },
  });
  return row.id;
}
