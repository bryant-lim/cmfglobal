import type { Prisma } from "@/generated/prisma/client";

export const PAGE_SIZE = 25;
const STATUSES = ["pending", "paid", "cancelled", "refunded"] as const;
const TYPES = ["membership", "ticket"] as const;
const METHODS = ["hitpay", "offline"] as const;

export type OrderFilters = {
  q: string; status: string; type: string; method: string; from: string; to: string; page: number;
};
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilters(sp: SP): OrderFilters {
  return {
    q: one(sp.q).trim().slice(0, 100),
    status: one(sp.status), type: one(sp.type), method: one(sp.method),
    from: one(sp.from), to: one(sp.to),
    page: Math.max(1, parseInt(one(sp.page)) || 1),
  };
}

export function buildWhere(f: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  if ((STATUSES as readonly string[]).includes(f.status)) where.status = f.status as (typeof STATUSES)[number];
  if ((TYPES as readonly string[]).includes(f.type)) where.type = f.type as (typeof TYPES)[number];
  if ((METHODS as readonly string[]).includes(f.method)) where.paymentMethod = f.method as (typeof METHODS)[number];
  const created: Prisma.DateTimeFilter = {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.from)) created.gte = new Date(`${f.from}T00:00:00.000Z`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.to)) created.lte = new Date(`${f.to}T23:59:59.999Z`);
  if (created.gte || created.lte) where.createdAt = created;
  if (f.q) {
    where.OR = [
      { refNo: { contains: f.q } }, { buyerEmail: { contains: f.q } },
      { buyerFirstName: { contains: f.q } }, { buyerLastName: { contains: f.q } }, { buyerChineseName: { contains: f.q } },
      { attendees: { some: { OR: [{ referenceCode: { contains: f.q } }, { email: { contains: f.q } }] } } },
    ];
  }
  return where;
}

export const money = (v: { toString(): string } | number, cur: string) =>
  `${cur} ${Number(v.toString()).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
