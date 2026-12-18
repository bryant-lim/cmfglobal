import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ticketPdf } from "@/lib/pdf";
import { pdfResponse } from "@/lib/pdf-response";

/** Staff: any ticket. Members: tickets they bought or that are in their name. */
export async function GET(_req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { ref } = await params;
  const a = await db.attendee.findUnique({ where: { referenceCode: ref }, select: { email: true, order: { select: { userId: true, buyerEmail: true, status: true } } } });
  const allowed = a && (user.role !== "member" || ((a.order.userId === user.id || a.email === user.email || (a.order.userId === null && a.order.buyerEmail === user.email)) && a.order.status === "paid"));
  const pdf = allowed ? await ticketPdf(ref) : null;
  return pdf ? pdfResponse(pdf, `Ticket-${ref}.pdf`) : new Response("Not found", { status: 404 });
}
