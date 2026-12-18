import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { buildWhere, parseFilters, summarise } from "../filters";

export const dynamic = "force-dynamic";

// Quote every cell and neutralise spreadsheet formula injection (= + - @).
const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role === "member") return new Response("Forbidden", { status: 403 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const members = await db.member.findMany({
    where: buildWhere(parseFilters(sp)),
    orderBy: [{ memberNo: "asc" }, { id: "asc" }],
    take: 20000,
    include: { memberships: { select: { status: true, validFrom: true, validUntil: true, year: true, award: { select: { name: true } } } } },
  });

  const head = [
    "Member no.", "First name", "Last name", "Chinese name", "Email", "Phone", "Gender", "T-shirt", "Company", "Designation",
    "Passport", "Country", "Past year income", "Billing country", "Status", "Current awards", "Latest award", "Latest year", "Valid until",
    "Portrait on file", "Hidden from directory", "Joined",
  ];
  const lines = [head.map(cell).join(",")];
  for (const m of members) {
    const s = summarise(m.memberships);
    const latest = s.active[0] ?? s.latestPast ?? s.pending[0] ?? null;
    const latestFull = [...m.memberships].sort((a, b) => (b.year ?? 0) - (a.year ?? 0))[0];
    lines.push(
      [
        m.memberNo, m.firstName, m.lastName, m.chineseName, m.email, m.phone, m.gender, m.tShirtSize, m.companyName, m.designation,
        m.passportNo, m.country, m.pastYearIncome, m.billingCountry, s.status,
        s.active.map((a) => `${a.year} ${a.award.name}`).join("; "), latest?.award.name, latest?.year, day(latestFull?.validUntil),
        m.portraitFileId ? "Yes" : "No", m.hideFromDirectory ? "Yes" : "No", day(m.createdAt),
      ]
        .map(cell)
        .join(","),
    );
  }
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="members-' + date + '.csv"',
    },
  });
}
