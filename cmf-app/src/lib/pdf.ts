/** Ticket and invoice PDFs, generated on demand from the database (nothing is stored). */
import fs from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { resolveUploadPath } from "@/lib/files";

const RED = "#E63946";
const INK = "#1a1a1a";
const GREY = "#8a8a8a";

// Noto Sans SC covers Latin and Chinese; Thai names need their own face.
const font = (family: "sc" | "thai", weight: "400Regular" | "700Bold") => {
  const [dir, name] = family === "sc" ? ["noto-sans-sc", "NotoSansSC"] : ["noto-sans-thai", "NotoSansThai"];
  return path.join(process.cwd(), "node_modules/@expo-google-fonts", dir, weight, `${name}_${weight}.ttf`);
};

type TextOptions = PDFKit.Mixins.TextOptions & { size?: number; bold?: boolean; color?: string };

function start(title: string, margin: number) {
  const doc = new PDFDocument({ size: "A4", margin, font: font("sc", "400Regular"), info: { Title: title, Author: "CMF Global" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  /** Writes text and returns the y position below it. */
  const write = (text: string, x: number, y: number, { size = 10, bold = false, color = INK, ...options }: TextOptions = {}) => {
    const family = /[\u0E00-\u0E7F]/.test(text) ? "thai" : "sc";
    doc.font(font(family, bold ? "700Bold" : "400Regular")).fontSize(size).fillColor(color).text(text, x, y, options);
    return doc.y;
  };
  return { doc, write, finish: () => (doc.end(), done) };
}

async function logo() {
  const setting = await db.setting.findUnique({ where: { key: "logoFileId" } });
  const file = setting?.value ? await db.file.findUnique({ where: { id: Number(setting.value) } }) : null;
  if (!file || !["image/png", "image/jpeg"].includes(file.mime)) return null;
  try {
    return await fs.readFile(resolveUploadPath(file.path));
  } catch {
    return null; // the heading text is used instead
  }
}

const when = (d: Date) =>
  d.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" }) + " (UTC+8)";
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Shanghai" });

export async function ticketPdf(referenceCode: string) {
  const a = await db.attendee.findUnique({ where: { referenceCode }, include: { event: true, tier: true, order: { select: { refNo: true } } } });
  if (!a) return null;

  const { doc, write, finish } = start(`Ticket ${a.referenceCode}`, 0);
  const x = 97;
  const w = 401;
  const center = { width: w - 60, align: "center" as const };
  doc.rect(0, 0, 595.28, 841.89).fill("#F8F9FA");
  doc.roundedRect(x, 60, w, 720, 24).fill("#FFFFFF");
  doc.save().roundedRect(x, 60, w, 720, 24).clip().rect(x, 60, w, 110).fill(INK).restore();

  const image = await logo();
  if (image) doc.image(image, x + w / 2 - 25, 78, { fit: [50, 50], align: "center" });
  else write("CMF GLOBAL", x + 30, 88, { ...center, size: 20, bold: true, color: "#FFFFFF" });
  write("OFFICIAL EVENT INVITATION", x + 30, 138, { ...center, size: 8, bold: true, color: RED, characterSpacing: 2 });

  let y = write(a.event.title, x + 30, 192, { ...center, size: 16, bold: true, height: 70, ellipsis: true });
  y = write(when(a.event.startsAt), x + 30, y + 8, { ...center, size: 9, color: RED });
  write(a.event.location, x + 30, y + 2, { ...center, size: 9, color: GREY, height: 40, ellipsis: true });

  const qr = await QRCode.toBuffer(a.referenceCode, { width: 600, margin: 1, errorCorrectionLevel: "M" });
  doc.image(qr, x + (w - 170) / 2, 340, { width: 170 });
  write(a.referenceCode, x + 30, 518, { ...center, size: 20, bold: true });

  const field = (label: string, value: string, top: number) => {
    write(label, x + 40, top, { size: 8, color: GREY });
    write(value, x + 40, top + 12, { size: 13, bold: true, width: w - 80, height: 20, ellipsis: true });
  };
  field("PASS HOLDER", [a.salutation, a.firstName, a.lastName].filter(Boolean).join(" "), 570);
  field("COMPANY", a.companyName || "—", 615);
  field("TICKET TYPE", a.tier?.name ?? "—", 660);

  doc.moveTo(x, 715).lineTo(x + w, 715).dash(5, { space: 5 }).strokeColor("#DDDDDD").stroke().undash();
  write(`Order ${a.order.refNo}`, x + 30, 728, { ...center, size: 8, color: GREY });
  write("Please present this pass at the entrance.", x + 30, 745, { ...center, size: 8, color: GREY });
  return finish();
}

/** Receipt for a paid order; null for anything else. */
export async function invoicePdf(orderId: number) {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { award: true, event: true, tier: true } });
  if (!o || o.status !== "paid") return null;

  const { doc, write, finish } = start(`Invoice ${o.refNo}`, 50);
  const image = await logo();
  if (image) doc.image(image, 50, 45, { fit: [60, 60] });
  else write("CMF GLOBAL", 50, 50, { size: 22, bold: true, color: RED });
  write("TAX INVOICE / RECEIPT", 250, 50, { size: 18, bold: true, color: RED, width: 295, align: "right" });
  write(`Ref: ${o.refNo}`, 250, 80, { bold: true, width: 295, align: "right" });
  write(`Date paid: ${day(o.paidAt ?? o.createdAt)}`, 250, 96, { width: 295, align: "right" });
  doc.moveTo(50, 120).lineTo(545, 120).strokeColor("#EEEEEE").stroke();

  write("FROM", 50, 138, { bold: true, color: RED });
  write("CMF Global Resources\nUNIT E2-1-13 JALAN 1/152\nTAMAN OUG PARKLANE\n58200 KUALA LUMPUR W.P. KUALA LUMPUR\ngeneral@cmfglobalcentre.com", 50, 156, { size: 9, width: 230 });
  const leftEnd = doc.y;
  write("BILL TO", 310, 138, { bold: true, color: RED });
  const billTo = [o.billingName || `${o.buyerFirstName} ${o.buyerLastName}`, o.buyerCompany, o.billingAddress, o.billingCountry, o.billingEmail || o.buyerEmail];
  let y = 156;
  for (const line of billTo) if (line) y = write(line, 310, y, { size: 9, width: 235 });
  y = Math.max(y, leftEnd) + 30;

  const money = (v: unknown) => `${o.currency} ${Number(v).toFixed(2)}`;
  const right = (text: string, x: number, top: number, width: number, extra: TextOptions = {}) => write(text, x, top, { width, align: "right", ...extra });
  doc.rect(50, y, 495, 24).fill("#F1F4F8");
  const head = { bold: true, color: RED, size: 9 };
  write("DESCRIPTION", 60, y + 6, head);
  write("QTY", 300, y + 6, { ...head, width: 40, align: "center" });
  right("UNIT PRICE", 345, y + 6, 90, head);
  right("AMOUNT", 440, y + 6, 95, head);

  const item = o.type === "ticket" ? [o.event?.title ?? "Event ticket", o.tier?.name].filter(Boolean).join(" — ") : (o.award?.name ?? "Award application");
  y += 34;
  const itemEnd = write(item, 60, y, { width: 230 });
  write(String(o.quantity), 300, y, { width: 40, align: "center" });
  right((Number(o.subtotal) / o.quantity).toFixed(2), 345, y, 90);
  right(money(o.subtotal), 440, y, 95);
  y = Math.max(itemEnd, y + 16) + 14;
  doc.moveTo(50, y).lineTo(545, y).strokeColor("#EEEEEE").stroke();

  for (const [label, value, bold] of [["Subtotal", o.subtotal, false], ["Admin fee", o.adminTax, false], ["Total paid", o.total, true]] as const) {
    y += bold ? 24 : 18;
    const style = { bold, size: bold ? 13 : 10 };
    right(label, 320, y, 110, style);
    right(money(value), 440, y, 95, style);
  }

  write(`Payment method: ${o.paymentMethod === "offline" ? "Alipay / WeChat Pay (offline)" : "Online (HitPay)"}`, 50, y + 50, { size: 9 });
  if (o.hitpayRequestId) write(`Payment ID: ${o.hitpayRequestId}`, 50, doc.y + 2, { size: 9 });
  write("This is a computer-generated invoice. No signature is required.", 50, doc.y + 20, { size: 8, color: GREY });
  return finish();
}
