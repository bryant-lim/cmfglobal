import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { invoicePdf } from "@/lib/pdf";
import { pdfResponse } from "@/lib/pdf-response";

/** Staff: any invoice. Members: their own orders only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
  const order = await db.order.findUnique({ where: { id }, select: { userId: true, buyerEmail: true, refNo: true } });
  // Same answer for "doesn't exist" and "not yours".
  if (!order || (user.role === "member" && order.userId !== user.id && !(order.userId === null && order.buyerEmail === user.email))) return new Response("Not found", { status: 404 });
  const pdf = await invoicePdf(id);
  return pdf ? pdfResponse(pdf, `Invoice-${order.refNo}.pdf`) : new Response("Invoices are only available for paid orders.", { status: 409 });
}
