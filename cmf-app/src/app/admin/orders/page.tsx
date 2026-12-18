import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PAGE_SIZE, buildWhere, money, parseFilters } from "./filters";

export const dynamic = "force-dynamic";

const badge: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800",
  paid: "bg-emerald-50 text-emerald-800",
  cancelled: "bg-neutral-100 text-neutral-600",
  refunded: "bg-purple-50 text-purple-800",
};

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const f = parseFilters(await searchParams);
  const where = buildWhere(f);
  const [total, orders, counts] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { award: { select: { name: true } }, event: { select: { title: true } } },
    }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (over: Record<string, string | number>) => {
    const p = new URLSearchParams();
    const merged = { q: f.q, status: f.status, type: f.type, method: f.method, from: f.from, to: f.to, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    return p.toString();
  };
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const input = "rounded-lg border border-neutral-300 px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Orders</h1>
          <p className="text-sm text-neutral-500">
            {total} order{total === 1 ? "" : "s"} match · {countOf("pending")} pending · {countOf("paid")} paid
          </p>
        </div>
        <a
          href={`/admin/orders/export?${qs({})}`}
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50"
        >
          Export CSV
        </a>
      </div>

      <form className="flex flex-wrap items-end gap-2 rounded-xl border border-neutral-200 bg-white p-3">
        <input name="q" defaultValue={f.q} placeholder="Search ref, name, email, ticket code" className={`${input} w-64`} />
        <select name="status" defaultValue={f.status} className={input}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>
        <select name="type" defaultValue={f.type} className={input}>
          <option value="">Memberships &amp; tickets</option>
          <option value="membership">Memberships</option>
          <option value="ticket">Tickets</option>
        </select>
        <select name="method" defaultValue={f.method} className={input}>
          <option value="">Any method</option>
          <option value="hitpay">Online (HitPay)</option>
          <option value="offline">Offline</option>
        </select>
        <label className="text-xs text-neutral-500">
          From <input type="date" name="from" defaultValue={f.from} className={input} />
        </label>
        <label className="text-xs text-neutral-500">
          To <input type="date" name="to" defaultValue={f.to} className={input} />
        </label>
        <button className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-[#E63946]">Filter</button>
        <Link href="/admin/orders" className="px-2 py-2 text-sm text-neutral-500 underline">
          Reset
        </Link>
      </form>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Buyer</th>
              <th className="p-3">Item</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3">Method</th>
              <th className="p-3">Status</th>
              <th className="p-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {orders.length === 0 && (
              <tr>
                <td colSpan={7} className="p-10 text-center text-neutral-500">
                  No orders match these filters.
                </td>
              </tr>
            )}
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-neutral-50">
                <td className="p-3">
                  <Link href={`/admin/orders/${o.id}`} className="font-mono text-xs font-semibold text-[#E63946] hover:underline">
                    {o.refNo}
                  </Link>
                </td>
                <td className="p-3">
                  <div className="font-medium">
                    {o.buyerFirstName} {o.buyerLastName}
                  </div>
                  <div className="text-xs text-neutral-400">{o.buyerEmail}</div>
                </td>
                <td className="p-3">
                  {o.type === "ticket" ? (
                    <>
                      {o.event?.title ?? "—"}
                      <div className="text-xs text-neutral-400">
                        {o.quantity} ticket{o.quantity === 1 ? "" : "s"}
                      </div>
                    </>
                  ) : (
                    <>
                      {o.award?.name ?? "—"}
                      {o.isRenewal && <span className="ml-1 rounded bg-blue-50 px-1.5 text-xs text-blue-700">Renewal</span>}
                    </>
                  )}
                </td>
                <td className="p-3 text-right font-medium tabular-nums">{money(o.total, o.currency)}</td>
                <td className="p-3 capitalize">{o.paymentMethod}</td>
                <td className="p-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[o.status]}`}>{o.status}</span>
                </td>
                <td className="p-3 text-neutral-500">{o.createdAt.toLocaleDateString("en-GB")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-neutral-500">
            Page {f.page} of {pages}
          </span>
          <div className="flex gap-2">
            {f.page > 1 && (
              <Link href={`/admin/orders?${qs({ page: f.page - 1 })}`} className="rounded-lg border px-3 py-1.5 hover:bg-neutral-50">
                ← Prev
              </Link>
            )}
            {f.page < pages && (
              <Link href={`/admin/orders?${qs({ page: f.page + 1 })}`} className="rounded-lg border px-3 py-1.5 hover:bg-neutral-50">
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
