import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { money } from "../filters";
import OrderActions from "./order-actions";

export const dynamic = "force-dynamic";

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-neutral-500">{k}</dt>
      <dd className="text-right font-medium text-neutral-900">{v || "—"}</dd>
    </div>
  );
}

const fmt = (d: Date | null | undefined) => (d ? d.toLocaleString("en-GB") : null);

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const oid = Number(id);
  if (!Number.isInteger(oid) || oid <= 0) notFound();

  const order = await db.order.findUnique({
    where: { id: oid },
    include: {
      award: true,
      event: true,
      tier: true,
      user: { select: { email: true, member: { select: { id: true, memberNo: true } } } },
      membership: true,
      attendees: { orderBy: { id: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();

  const history = await db.auditLog.findMany({
    where: { entity: "Order", entityId: String(oid) },
    orderBy: { createdAt: "desc" },
    include: { actor: { select: { email: true } } },
  });
  const emails = await db.emailLog.findMany({ where: { orderId: oid }, orderBy: { createdAt: "desc" } });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/orders" className="text-sm text-neutral-500 hover:underline">
          ← Orders
        </Link>
        <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-bold">
          <span className="font-mono">{order.refNo}</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-sm font-semibold capitalize">{order.status}</span>
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Payment</h2>
            <dl className="divide-y divide-neutral-100">
              <Row k="Method" v={order.paymentMethod === "offline" ? "Offline (Alipay / WeChat Pay)" : "Online (HitPay)"} />
              <Row k="Subtotal" v={money(order.subtotal, order.currency)} />
              <Row k="Admin tax" v={money(order.adminTax, order.currency)} />
              <Row k="Total" v={<span className="text-base">{money(order.total, order.currency)}</span>} />
              <Row k="Created" v={fmt(order.createdAt)} />
              <Row k="Paid at" v={fmt(order.paidAt)} />
              <Row k="Fulfilled at" v={fmt(order.fulfilledAt)} />
              <Row k="HitPay request" v={order.hitpayRequestId && <span className="font-mono text-xs">{order.hitpayRequestId}</span>} />
              {order.status === "paid" && (
                <Row k="Invoice" v={<a href={`/orders/${order.id}/invoice`} target="_blank" className="text-[#E63946] underline">Open PDF</a>} />
              )}
            </dl>
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">{order.type === "ticket" ? "Tickets" : "Membership"}</h2>
            {order.type === "ticket" ? (
              <>
                <dl className="divide-y divide-neutral-100">
                  <Row k="Event" v={order.event?.title} />
                  <Row k="Tier" v={order.tier?.name} />
                  <Row k="Quantity" v={order.quantity} />
                </dl>
                {order.attendees.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase text-neutral-500">
                        <tr><th className="py-2 pr-3">Code</th><th className="pr-3">Attendee</th><th className="pr-3">Email</th><th className="pr-3">Passport</th><th>Ticket</th></tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {order.attendees.map((a) => (
                          <tr key={a.id}>
                            <td className="py-2 pr-3 font-mono text-xs">{a.referenceCode}</td>
                            <td className="pr-3">{a.salutation} {a.firstName} {a.lastName}</td>
                            <td className="pr-3 text-neutral-500">{a.email}</td>
                            <td className="pr-3">{a.passportNo ?? "—"}</td>
                            <td><a href={`/tickets/${a.referenceCode}`} target="_blank" className="text-[#E63946] underline">PDF</a></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-neutral-500">
                    No tickets issued yet.{" "}
                    {order.status === "pending" && "They are created when the order is marked paid."}
                  </p>
                )}
              </>
            ) : (
              <dl className="divide-y divide-neutral-100">
                <Row k="Award" v={order.award?.name} />
                <Row k="Renewal" v={order.isRenewal ? "Yes" : "No"} />
                <Row k="Member no." v={order.user?.member?.memberNo} />
                <Row k="Membership status" v={order.membership ? order.membership.status.replace("_", " ") : "Not created yet (created when paid)"} />
                <Row k="Valid" v={order.membership?.validFrom ? `${order.membership.validFrom.toLocaleDateString("en-GB")} – ${order.membership.validUntil?.toLocaleDateString("en-GB")}` : null} />
              </dl>
            )}
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Buyer &amp; billing</h2>
            <dl className="divide-y divide-neutral-100">
              <Row k="Name" v={`${order.buyerFirstName} ${order.buyerLastName}${order.buyerChineseName ? ` (${order.buyerChineseName})` : ""}`} />
              <Row k="Email" v={order.buyerEmail} />
              <Row k="Phone" v={order.buyerPhone} />
              <Row k="Company" v={order.buyerCompany} />
              <Row k="Billing country" v={order.billingCountry} />
              <Row k="Billing address" v={order.billingAddress} />
            </dl>
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Activity</h2>
            {history.length === 0 && emails.length === 0 && order.payments.length === 0 && <p className="text-sm text-neutral-500">Nothing recorded yet.</p>}
            <ul className="space-y-2 text-sm">
              {history.map((h) => (
                <li key={`a${h.id}`} className="flex justify-between gap-4">
                  <span>
                    <b className="capitalize">{h.action.replace("_", " ")}</b>
                    {h.field && <> · {h.field}: {h.oldValue ?? "—"} → {h.newValue ?? "—"}</>}
                    <span className="text-neutral-400"> by {h.actor?.email ?? "system"}</span>
                  </span>
                  <span className="shrink-0 text-neutral-400">{fmt(h.createdAt)}</span>
                </li>
              ))}
              {emails.map((e) => (
                <li key={`e${e.id}`} className="flex justify-between gap-4">
                  <span>
                    Email <span className="font-mono text-xs">{e.template}</span> to {e.to} · <span className={e.status === "failed" ? "text-red-600" : ""}>{e.status}</span>
                  </span>
                  <span className="shrink-0 text-neutral-400">{fmt(e.createdAt)}</span>
                </li>
              ))}
              {order.payments.map((p) => (
                <li key={`p${p.id}`} className="flex justify-between gap-4">
                  <span>
                    {p.provider} callback · {p.status} · signature {p.signatureOk ? "valid" : <b className="text-red-600">INVALID</b>}
                  </span>
                  <span className="shrink-0 text-neutral-400">{fmt(p.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div>
          <OrderActions orderId={order.id} status={order.status} method={order.paymentMethod} note={order.adminNote ?? ""} />
        </div>
      </div>
    </div>
  );
}
