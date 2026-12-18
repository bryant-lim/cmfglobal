import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Queue an email. Delivery (SMTP, retries) is handled by the mail worker
 * (to be built) which reads EmailLog rows with status=queued.
 * Queuing inside the same transaction as the business change means an email
 * can never be lost or sent for a change that rolled back.
 */
export async function queueEmail(
  input: { to: string; subject: string; template: string; payload?: Prisma.InputJsonValue; orderId?: number },
  tx: Prisma.TransactionClient = db,
) {
  return tx.emailLog.create({ data: { ...input, status: "queued" } });
}
