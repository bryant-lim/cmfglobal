/** Sends queued EmailLog rows over SMTP. Started once per server process by instrumentation.ts. */
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "@/lib/db";
import { renderEmail } from "@/lib/mail-templates";
import { invoicePdf, ticketPdf } from "@/lib/pdf";
import { createPasswordToken, type PasswordLinkPurpose } from "@/lib/password-tokens";
import type { EmailLog } from "@/generated/prisma/client";

const POLL_MS = 10_000;
const BATCH = 20;
const RETRY_MINUTES = [1, 5, 15, 60]; // then the email is marked failed
const LEASE_MS = 5 * 60_000; // if the process dies mid-send, retry after this

function createTransport() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  const local = host === "localhost" || host === "127.0.0.1";
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465 && !local, // never send credentials or links in clear text
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

async function payloadFor(row: EmailLog) {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  if (row.template !== "password-link") return { to: row.to, payload };

  const user = await db.user.findUnique({
    where: { id: Number(payload.userId) },
    select: { id: true, email: true, blocked: true, member: { select: { firstName: true, lastName: true } } },
  });
  if (!user || user.blocked) throw new Error("Account is missing or blocked");
  const appUrl = process.env.APP_URL?.replace(/\/+$/, "");
  if (!appUrl) throw new Error("APP_URL is not set");
  const purpose: PasswordLinkPurpose = payload.purpose === "invite" ? "invite" : "reset";
  const token = await createPasswordToken(user.id, purpose);
  return {
    to: user.email,
    payload: {
      name: user.member ? `${user.member.firstName} ${user.member.lastName}`.trim() : user.email,
      url: `${appUrl}/reset-password?token=${token}`,
      expiresIn: purpose === "invite" ? "7 days" : "1 hour",
    },
  };
}

/** PDFs are built at send time; a failure here retries the whole email. */
async function attachmentsFor(row: EmailLog) {
  if (row.template === "ticket-issued") {
    const ref = String((row.payload as { referenceCode?: unknown } | null)?.referenceCode ?? "");
    const content = await ticketPdf(ref);
    if (!content) throw new Error(`No ticket ${ref}`);
    return [{ filename: `Ticket-${ref}.pdf`, content }];
  }
  if (row.template === "payment-confirmed" && row.orderId) {
    const content = await invoicePdf(row.orderId);
    // No invoice if the order was refunded before the email went out.
    return content ? [{ filename: "Invoice.pdf", content }] : [];
  }
  return [];
}

async function deliver(transport: Transporter, row: EmailLog) {
  // Claim the row so two processes can't send it twice.
  const claimed = await db.emailLog.updateMany({
    where: { id: row.id, status: "queued", attempts: row.attempts },
    data: { attempts: row.attempts + 1, nextAttemptAt: new Date(Date.now() + LEASE_MS) },
  });
  if (claimed.count !== 1) return;

  try {
    const { to, payload } = await payloadFor(row);
    const { text, html } = renderEmail(row.template, payload);
    await transport.sendMail({
      from: process.env.SMTP_FROM,
      replyTo: process.env.SMTP_REPLY_TO || undefined,
      to,
      subject: row.subject,
      text,
      html,
      attachments: await attachmentsFor(row),
    });
    await db.emailLog.update({ where: { id: row.id }, data: { status: "sent", sentAt: new Date(), error: null, nextAttemptAt: null } });
  } catch (e) {
    const wait = RETRY_MINUTES[row.attempts];
    const message = e instanceof Error ? e.message : String(e);
    await db.emailLog.update({
      where: { id: row.id },
      data: wait
        ? { error: message, nextAttemptAt: new Date(Date.now() + wait * 60_000) }
        : { status: "failed", error: message, nextAttemptAt: null },
    });
    console.error(`[mail] email #${row.id} (${row.template}) failed: ${message}`);
  }
}

async function processQueue(transport: Transporter) {
  const due = await db.emailLog.findMany({
    where: { status: "queued", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  for (const row of due) await deliver(transport, row);
}

const state = globalThis as unknown as { mailWorker?: NodeJS.Timeout };

export function startMailWorker() {
  if (state.mailWorker) return;
  const transport = createTransport();
  if (!transport) {
    console.warn("[mail] SMTP_HOST is not set: emails stay queued and are not sent.");
    return;
  }
  let busy = false;
  state.mailWorker = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await processQueue(transport);
    } catch (e) {
      console.error("[mail] queue run failed:", e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }, POLL_MS);
}
