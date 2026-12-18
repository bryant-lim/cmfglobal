type Payload = Record<string, unknown>;

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const date = (v: unknown) =>
  v ? new Date(String(v)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";

/** Paragraphs are plain text; an optional button holds the only link. */
type Content = { paragraphs: string[]; button?: { label: string; url: string } };

const adminButton = (orderId: unknown) => {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  return base ? { button: { label: "Open order", url: `${base}/admin/orders/${orderId}` } } : {};
};

const templates: Record<string, (p: Payload) => Content> = {
  "password-link": (p) => ({
    paragraphs: [
      `Hello ${p.name},`,
      "Use the button below to set your CMF Global password.",
      `The link works once and expires in ${p.expiresIn}. If you didn't expect this email, you can ignore it.`,
    ],
    button: { label: "Set password", url: String(p.url) },
  }),
  "offline-instructions": (p) => {
    const t = (en: string, zh: string) => (p.lang === "zh" ? zh : en);
    const contacts = (p.contacts ?? []) as { name: string; email: string; phone: string }[];
    return {
      paragraphs: [
        t(`Hello ${p.name},`, `${p.name} 您好，`),
        t(`We've received your order ${p.orderRef} for ${p.item}. Amount due: ${p.currency} ${p.total}.`,
          `我们已收到您的订单 ${p.orderRef}（${p.item}）。应付金额：${p.currency} ${p.total}。`),
        t("To pay by Alipay or WeChat Pay, please contact one of the people below and quote your order reference:",
          "如需使用支付宝或微信支付，请联系以下任一负责人，并注明订单编号："),
        ...contacts.map((c) => `${c.name}: ${c.phone}, ${c.email}`),
        t("Your order is confirmed once we've received payment.", "收到款项后，您的订单即获确认。"),
      ],
    };
  },
  "admin-new-order": (p) => ({
    paragraphs: [
      `New order ${p.orderRef}: ${p.item}`,
      `${p.currency} ${p.total}, ${p.method === "offline" ? "offline payment (collect, then mark paid)" : "online payment (not yet confirmed)"}`,
      `Buyer: ${p.buyer}, ${p.email}, ${p.phone}`,
    ],
    ...adminButton(p.orderId),
  }),
  "admin-payment-problem": (p) => ({
    paragraphs: [`Order ${p.orderRef} needs your attention.`, String(p.problem)],
    ...adminButton(p.orderId),
  }),
  "payment-confirmed": (p) => ({
    paragraphs: [`Hello ${p.name},`, `We've received your payment of ${p.currency} ${Number(p.total).toFixed(2)} for order ${p.orderRef}.`, "Your invoice is attached. Thank you."],
  }),
  "ticket-issued": (p) => ({
    paragraphs: [`Hello ${p.name},`, `Your ticket for ${p.event} is confirmed.`, `Ticket reference: ${p.referenceCode}`, `Order: ${p.orderRef}`, "Your ticket is attached. Please show it at the entrance."],
  }),
  "membership-approved": (p) => ({
    paragraphs: [
      `Hello ${p.name},`,
      `Your ${p.award} application has been approved.`,
      `Member number: ${p.memberNo}`,
      `Valid from ${date(p.validFrom)} to ${date(p.validUntil)}.`,
    ],
  }),
  "membership-rejected": (p) => ({
    paragraphs: [
      `Hello ${p.name},`,
      `We're unable to approve your ${p.award} application.`,
      ...(p.reason ? [`Reason: ${p.reason}`] : []),
      "Please reply to this email if you have any questions.",
    ],
  }),
};

export function renderEmail(template: string, payload: Payload) {
  const build = templates[template];
  if (!build) throw new Error(`Unknown email template: ${template}`);
  const { paragraphs, button } = build(payload);
  const signOff = "CMF Global";
  const text = [...paragraphs, ...(button ? [`${button.label}: ${button.url}`] : []), signOff].join("\n\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#171717;max-width:520px">
${paragraphs.map((t) => `<p>${esc(t)}</p>`).join("\n")}
${button ? `<p><a href="${esc(button.url)}" style="display:inline-block;background:#171717;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none">${esc(button.label)}</a></p>
<p style="font-size:12px;color:#737373;word-break:break-all">${esc(button.url)}</p>` : ""}
<p>${signOff}</p>
</div>`;
  return { text, html };
}
