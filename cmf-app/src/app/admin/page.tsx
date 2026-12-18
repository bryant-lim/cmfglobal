import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireStaff();
  const [pendingApprovals, pendingOrders, activeMembers, paidOrders] = await Promise.all([
    db.membership.count({ where: { status: "pending_approval" } }),
    db.order.count({ where: { status: "pending" } }),
    db.membership.count({ where: { status: "active" } }),
    db.order.count({ where: { status: "paid" } }),
  ]);
  const cards = [
    { label: "Awaiting approval", value: pendingApprovals, href: "/admin/approvals" },
    { label: "Pending orders", value: pendingOrders },
    { label: "Active memberships", value: activeMembers },
    { label: "Paid orders", value: paidOrders },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Overview</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => {
          const inner = (
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <div className="text-3xl font-bold">{c.value}</div>
              <div className="text-sm text-neutral-500">{c.label}</div>
            </div>
          );
          return c.href ? <Link key={c.label} href={c.href}>{inner}</Link> : <div key={c.label}>{inner}</div>;
        })}
      </div>
    </div>
  );
}
