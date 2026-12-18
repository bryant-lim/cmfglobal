import fs from "node:fs";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveUploadPath } from "@/lib/files";

export const dynamic = "force-dynamic";

/**
 * Authenticated file delivery. Uploads live outside the web root and are never served statically.
 *  - staff/admin: any file
 *  - member: only their own portrait / income slip
 *  - files flagged isPrivate=false (e.g. award photos): anyone
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fileId = Number(id);
  if (!Number.isInteger(fileId) || fileId <= 0) return new Response("Not found", { status: 404 });

  const file = await db.file.findUnique({ where: { id: fileId } });
  if (!file) return new Response("Not found", { status: 404 });

  if (file.isPrivate) {
    const user = await getCurrentUser();
    if (!user) return new Response("Unauthorized", { status: 401 });
    if (user.role === "member") {
      const own = await db.member.findFirst({
        where: { userId: user.id, OR: [{ portraitFileId: fileId }, { incomeSlipFileId: fileId }] },
        select: { id: true },
      });
      if (!own) return new Response("Forbidden", { status: 403 });
    }
  }

  let full: string;
  try {
    full = resolveUploadPath(file.path);
    const stat = await fs.promises.stat(full);
    return new Response(Readable.toWeb(fs.createReadStream(full)) as ReadableStream, {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(stat.size),
        "Content-Disposition": `inline; filename="${encodeURIComponent(file.originalName)}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": file.isPrivate ? "private, max-age=600" : "public, max-age=86400",
      },
    });
  } catch {
    return new Response("File missing", { status: 404 });
  }
}
