import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { money } from "../../orders/filters";
import { todayUtc } from "../filters";
import MemberForm, { type MemberFormValues } from "./member-form";
import PasswordLinkButton from "./password-link-button";
import MembershipPanel, { type MembershipRow } from "./membership-panel";

export const dynamic = "force-dynamic";

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const s = (v: unknown) => (v == null ? "" : String(v));

export default async function MemberDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const mid = Number(id);
  if (!Number.isInteger(mid) || mid <= 0) notFound();

  const member = await db.member.findUnique({
    where: { id: mid },
    include: {
      user: { select: { email: true, lastLoginAt: true, blocked: true, mustChangePassword: true } },
      portrait: true,
      incomeSlip: true,
      memberships: { orderBy: [{ year: "desc" }, { id: "desc" }], include: { award: { select: { name: true } }, order: { select: { refNo: true } } } },
    },
  });
  if (!member) notFound();

  const [orders, audit, awards, sizesSetting] = await Promise.all([
    db.order.findMany({ where: { userId: member.userId }, orderBy: { createdAt: "desc" }, take: 20, include: { event: { select: { title: true } }, award: { select: { name: true } } } }),
    db.auditLog.findMany({ where: { memberId: mid }, orderBy: { createdAt: "desc" }, take: 100, include: { actor: { select: { email: true } } } }),
    db.award.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.setting.findUnique({ where: { key: "tShirtSizes" } }),
  ]);

  const today = todayUtc();
  const rows: MembershipRow[] = member.memberships.map((m) => ({
    id: m.id, title: m.title, awardName: m.award.name, status: m.status,
    effective: m.status === "active" && m.validUntil && m.validUntil < today ? "expired" : m.status,
    validFrom: day(m.validFrom), validUntil: day(m.validUntil), orderRef: m.order?.refNo ?? null,
  }));

  const initial: MemberFormValues = {
    firstName: member.firstName, lastName: member.lastName, chineseName: s(member.chineseName), email: member.email, phone: s(member.phone),
    gender: s(member.gender), tShirtSize: s(member.tShirtSize), companyName: s(member.companyName), designation: s(member.designation),
    passportNo: s(member.passportNo), country: s(member.country), pastYearIncome: member.pastYearIncome ? member.pastYearIncome.toString() : "",
    billingName: s(member.billingName), billingEmail: s(member.billingEmail), billingPhone: s(member.billingPhone), billingCompany: s(member.billingCompany),
    billingCountry: s(member.billingCountry), billingAddress: s(member.billingAddress), hideFromDirectory: member.hideFromDirectory,
  };
  const sizes = Array.isArray(sizesSetting?.value) ? (sizesSetting.value as string[]) : [];
  const fmt = (d: Date | null) => (d ? d.toLocaleString("en-GB") : "never");

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/members" className="text-sm text-neutral-500 hover:underline">← Members</Link>
        <div className="mt-2 flex items-center gap-4">
          {member.portraitFileId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/files/${member.portraitFileId}`} alt="Portrait" className="h-24 w-[72px] rounded-lg object-cover bg-neutral-100" />
          ) : (
            <div className="flex h-24 w-[72px] items-center justify-center rounded-lg bg-neutral-100 text-xs text-neutral-400">No photo</div>
          )}
          <div>
            <h1 className="text-2xl font-bold">{member.firstName} {member.lastName} {member.chineseName && <span className="font-normal text-neutral-500">{member.chineseName}</span>}</h1>
            <div className="font-mono text-sm text-neutral-500">{member.memberNo ?? "no member number yet"}</div>
            <div className="mt-1 text-xs text-neutral-500">
              Last login: {fmt(member.user.lastLoginAt)}
              {member.user.mustChangePassword && <span className="ml-2 rounded bg-amber-50 px-1.5 text-amber-800">has not set own password</span>}
              {member.user.blocked && <span className="ml-2 rounded bg-red-50 px-1.5 text-red-700">blocked</span>}
            </div>
            {!member.user.blocked && <PasswordLinkButton memberId={member.id} />}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <MembershipPanel memberId={member.id} rows={rows} awards={awards} />
          <MemberForm memberId={member.id} initial={initial} tShirtSizes={sizes} />
        </div>

        <div className="space-y-6">
          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Documents</h2>
            <ul className="space-y-1 text-sm">
              <li>Portrait: {member.portrait ? <a className="text-[#E63946] underline" target="_blank" href={`/files/${member.portrait.id}`}>view</a> : <span className="text-red-600">missing</span>}</li>
              <li>Income slip: {member.incomeSlip ? <a className="text-[#E63946] underline" target="_blank" href={`/files/${member.incomeSlip.id}`}>view ({member.incomeSlip.mime.split("/")[1]})</a> : <span className="text-neutral-500">none on file</span>}</li>
            </ul>
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Orders</h2>
            {orders.length === 0 ? <p className="text-sm text-neutral-500">No orders.</p> : (
              <ul className="divide-y divide-neutral-100 text-sm">
                {orders.map((o) => (
                  <li key={o.id} className="py-2">
                    <div className="flex justify-between gap-2">
                      <Link href={`/admin/orders/${o.id}`} className="font-mono text-xs font-semibold text-[#E63946] hover:underline">{o.refNo}</Link>
                      <span className="text-xs capitalize text-neutral-500">{o.status}</span>
                    </div>
                    <div className="text-neutral-600">{o.type === "ticket" ? o.event?.title : o.award?.name} · {money(o.total, o.currency)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Change history</h2>
            {audit.length === 0 ? <p className="text-sm text-neutral-500">No changes recorded.</p> : (
              <ul className="space-y-2 text-xs">
                {audit.map((a) => (
                  <li key={a.id} className="border-l-2 border-neutral-200 pl-3">
                    <div className="text-neutral-400">{a.createdAt.toLocaleString("en-GB")} · {a.actor?.email ?? "system"}</div>
                    <div><b className="capitalize">{a.action}</b> {a.field}: <span className="text-neutral-500">{a.oldValue || "—"}</span> → {a.newValue || "—"}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
