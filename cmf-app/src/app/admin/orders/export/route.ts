import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { buildWhere, parseFilters } from "../filters";

export const dynamic = "force-dynamic";

// CSV cell: quote everything and neutralise spreadsheet formula injection (= + - @).
const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role === "member") return new Response("Forbidden", { status: 403 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const orders = await db.order.findMany({
    where: buildWhere(parseFilters(sp)),
    orderBy: { createdAt: "desc" },
    take: 20000,
    include: { award: { select: { name: true } }, event: { select: { title: true } }, tier: { select: { name: true } } },
  });

  const head = [
    "Ref", "Created", "Paid at", "Type", "Status", "Method", "Currency", "Subtotal", "Admin tax", "Total",
    "Buyer", "Chinese name", "Email", "Phone", "Company", "Billing country", "Item", "Tier", "Quantity", "Renewal", "Note",
  ];
  const lines = [head.map(cell).join(",")];
  for (const o of orders) {
    lines.push(
      [
        o.refNo, o.createdAt.toISOString(), o.paidAt?.toISOString() ?? "", o.type, o.status, o.paymentMethod, o.currency,
        o.subtotal, o.adminTax, o.total, `${o.buyerFirstName} ${o.buyerLastName}`, o.buyerChineseName, o.buyerEmail,
        o.buyerPhone, o.buyerCompany, o.billingCountry, o.type === "ticket" ? o.event?.title : o.award?.name,
        o.tier?.name, o.quantity, o.isRenewal ? "Yes" : "No", o.adminNote,
      ]
        .map(cell)
        .join(","),
    );
  }
  // BOM so Excel opens Chinese names correctly
  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="orders-' + date + '.csv"',
    },
  });
}
