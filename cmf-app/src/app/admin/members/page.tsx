import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PAGE_SIZE, buildWhere, parseFilters, summarise } from "./filters";

export const dynamic = "force-dynamic";

const tone: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-800",
  pending: "bg-amber-50 text-amber-800",
  expired: "bg-neutral-100 text-neutral-600",
  none: "bg-neutral-50 text-neutral-400",
};

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const f = parseFilters(await searchParams);
  const where = buildWhere(f);

  const [total, members, awards, countries, years] = await Promise.all([
    db.member.count({ where }),
    db.member.findMany({
      where,
      orderBy: [{ memberNo: "asc" }, { id: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { memberships: { select: { status: true, validUntil: true, year: true, award: { select: { name: true } } } } },
    }),
    db.award.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.member.groupBy({ by: ["country"], where: { country: { not: null } }, orderBy: { country: "asc" } }),
    db.membership.groupBy({ by: ["year"], where: { year: { not: null } }, orderBy: { year: "desc" } }),
  ]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (over: Record<string, string | number> = {}) => {
    const p = new URLSearchParams();
    const merged = { q: f.q, awardId: f.awardId, status: f.status, year: f.year, country: f.country, portrait: f.portrait, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    return p.toString();
  };
  const input = "rounded-lg border border-neutral-300 px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Members</h1>
          <p className="text-sm text-neutral-500">
            {total} member{total === 1 ? "" : "s"} match
          </p>
        </div>
        <div className="flex gap-2">
          <a href={`/admin/members/photos?${qs()}`} className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
            Download portraits (ZIP)
          </a>
          <a href={`/admin/members/export?${qs()}`} className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
            Export CSV
          </a>
        </div>
      </div>

      <form className="flex flex-wrap items-end gap-2 rounded-xl border border-neutral-200 bg-white p-3">
        <input name="q" defaultValue={f.q} placeholder="Name, member no., email, company, passport" className={`${input} w-72`} />
        <select name="status" defaultValue={f.status} className={input}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="pending">Pending approval</option>
          <option value="expired">Expired (not renewed)</option>
          <option value="none">No membership</option>
        </select>
        <select name="awardId" defaultValue={f.awardId} className={input}>
          <option value="">Any award</option>
          {awards.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <select name="year" defaultValue={f.year} className={input}>
          <option value="">Any year</option>
          {years.map((y) => (
            <option key={y.year} value={y.year!}>{y.year}</option>
          ))}
        </select>
        <select name="country" defaultValue={f.country} className={input}>
          <option value="">Any country</option>
          {countries.map((c) => (
            <option key={c.country} value={c.country!}>{c.country}</option>
          ))}
        </select>
        <select name="portrait" defaultValue={f.portrait} className={input}>
          <option value="">Portrait: any</option>
          <option value="yes">Has portrait</option>
          <option value="no">Missing portrait</option>
        </select>
        <button className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-[#E63946]">Filter</button>
        <Link href="/admin/members" className="px-2 py-2 text-sm text-neutral-500 underline">Reset</Link>
      </form>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="p-3 w-14"></th>
              <th className="p-3">Member</th>
              <th className="p-3">Company / Country</th>
              <th className="p-3">Membership</th>
              <th className="p-3">Contact</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {members.length === 0 && (
              <tr><td colSpan={5} className="p-10 text-center text-neutral-500">No members match these filters.</td></tr>
            )}
            {members.map((m) => {
              const s = summarise(m.memberships);
              return (
                <tr key={m.id} className="hover:bg-neutral-50">
                  <td className="p-3">
                    {m.portraitFileId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/files/${m.portraitFileId}`} alt="" loading="lazy" className="h-12 w-9 rounded object-cover bg-neutral-100" />
                    ) : (
                      <div className="h-12 w-9 rounded bg-neutral-100" />
                    )}
                  </td>
                  <td className="p-3">
                    <Link href={`/admin/members/${m.id}`} className="font-semibold text-neutral-900 hover:text-[#E63946]">
                      {m.firstName} {m.lastName}
                    </Link>
                    {m.chineseName && <div className="text-neutral-500">{m.chineseName}</div>}
                    <div className="font-mono text-xs text-neutral-400">{m.memberNo ?? "no member no."}</div>
                  </td>
                  <td className="p-3">
                    <div>{m.companyName ?? "—"}</div>
                    <div className="text-xs text-neutral-400">{m.country ?? "—"}</div>
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${tone[s.status]}`}>{s.status === "none" ? "no membership" : s.status}</span>
                    <div className="mt-1 space-y-0.5 text-xs text-neutral-600">
                      {s.active.map((a, i) => <div key={i}>{a.year} · {a.award.name}</div>)}
                      {!s.active.length && s.latestPast && <div className="text-neutral-400">last: {s.latestPast.year ?? "—"} · {s.latestPast.award.name}</div>}
                      {s.pending.map((a, i) => <div key={`p${i}`} className="text-amber-700">awaiting: {a.award.name}</div>)}
                    </div>
                  </td>
                  <td className="p-3 text-xs text-neutral-500">
                    <div>{m.email}</div>
                    <div>{m.phone ?? ""}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-neutral-500">Page {f.page} of {pages}</span>
          <div className="flex gap-2">
            {f.page > 1 && <Link href={`/admin/members?${qs({ page: f.page - 1 })}`} className="rounded-lg border px-3 py-1.5 hover:bg-neutral-50">← Prev</Link>}
            {f.page < pages && <Link href={`/admin/members?${qs({ page: f.page + 1 })}`} className="rounded-lg border px-3 py-1.5 hover:bg-neutral-50">Next →</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
