import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveUploadPath, safeName } from "@/lib/files";
import { buildWhere, parseFilters } from "../filters";

export const dynamic = "force-dynamic";

/** Streams a ZIP of the portraits of all members matching the current filters (for the achiever poster team). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role === "member") return new Response("Forbidden", { status: 403 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const where = { AND: [buildWhere(parseFilters(sp)), { portraitFileId: { not: null } }] };
  const members = await db.member.findMany({
    where,
    orderBy: [{ memberNo: "asc" }, { id: "asc" }],
    take: 5000,
    select: { id: true, memberNo: true, firstName: true, lastName: true, portrait: { select: { path: true, originalName: true } } },
  });
  if (members.length === 0) return new Response("No members with portraits match these filters.", { status: 404 });

  // JPEG/PNG are already compressed → store without deflate: faster, less CPU on the VPS.
  const archive = new ZipArchive({ store: true });
  const used = new Set<string>();
  let missing = 0;
  for (const m of members) {
    if (!m.portrait) continue;
    try {
      const full = resolveUploadPath(m.portrait.path);
      await fs.promises.access(full);
      const ext = path.extname(m.portrait.originalName || m.portrait.path).toLowerCase() || ".jpg";
      let name = safeName(`${m.memberNo ?? "NO-ID"}_${m.lastName}_${m.firstName}`) + ext;
      for (let i = 2; used.has(name); i++) name = safeName(`${m.memberNo ?? "NO-ID"}_${m.lastName}_${m.firstName}`) + `_${i}` + ext;
      used.add(name);
      archive.file(full, { name });
    } catch {
      missing++;
    }
  }
  if (missing) archive.append(`${missing} portrait file(s) were listed in the database but missing on disk.\n`, { name: "_MISSING.txt" });
  void archive.finalize();

  const date = new Date().toISOString().slice(0, 10);
  return new Response(Readable.toWeb(archive) as ReadableStream, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="member-portraits-' + date + '.zip"' },
  });
}
