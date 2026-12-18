import type { Prisma } from "@/generated/prisma/client";

export const PAGE_SIZE = 25;
const STATUSES = ["active", "expired", "pending", "none"] as const;

export type MemberFilters = {
  q: string; awardId: string; status: string; year: string; country: string; portrait: string; page: number;
};
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilters(sp: SP): MemberFilters {
  return {
    q: one(sp.q).trim().slice(0, 100),
    awardId: one(sp.awardId), status: one(sp.status), year: one(sp.year), country: one(sp.country).slice(0, 100),
    portrait: one(sp.portrait),
    page: Math.max(1, parseInt(one(sp.page)) || 1),
  };
}

export const todayUtc = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
};

/** A membership counts as currently active when status=active and it has not run past validUntil. */
export const currentlyActive = (today = todayUtc()): Prisma.MembershipWhereInput => ({
  status: "active",
  OR: [{ validUntil: null }, { validUntil: { gte: today } }],
});

export function buildWhere(f: MemberFilters): Prisma.MemberWhereInput {
  const and: Prisma.MemberWhereInput[] = [];
  const today = todayUtc();

  if (f.q) {
    and.push({
      OR: [
        { firstName: { contains: f.q } }, { lastName: { contains: f.q } }, { chineseName: { contains: f.q } },
        { email: { contains: f.q } }, { memberNo: { contains: f.q } }, { companyName: { contains: f.q } },
        { passportNo: { contains: f.q } }, { phone: { contains: f.q } },
      ],
    });
  }
  const awardId = parseInt(f.awardId);
  if (awardId) and.push({ memberships: { some: { awardId } } });
  const year = parseInt(f.year);
  if (year) and.push({ memberships: { some: { year } } });
  if (f.country) and.push({ country: f.country });
  if (f.portrait === "yes") and.push({ portraitFileId: { not: null } });
  if (f.portrait === "no") and.push({ portraitFileId: null });

  if ((STATUSES as readonly string[]).includes(f.status)) {
    if (f.status === "active") and.push({ memberships: { some: currentlyActive(today) } });
    if (f.status === "pending") and.push({ memberships: { some: { status: "pending_approval" } } });
    if (f.status === "none") and.push({ memberships: { none: {} } });
    if (f.status === "expired")
      and.push(
        { memberships: { some: { OR: [{ status: "expired" }, { status: "active", validUntil: { lt: today } }] } } },
        { memberships: { none: currentlyActive(today) } },
      );
  }
  return and.length ? { AND: and } : {};
}

type M = { status: string; validUntil: Date | null; year: number | null; award: { name: string } };

/** Collapse a member's memberships into what the admin wants to see at a glance. */
export function summarise(memberships: M[], today = todayUtc()) {
  const active = memberships.filter((m) => m.status === "active" && (!m.validUntil || m.validUntil >= today));
  const pending = memberships.filter((m) => m.status === "pending_approval");
  const past = memberships
    .filter((m) => !active.includes(m) && (m.status === "expired" || m.status === "active"))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const status = active.length ? "active" : pending.length ? "pending" : past.length ? "expired" : "none";
  return { status, active, pending, latestPast: past[0] ?? null };
}
