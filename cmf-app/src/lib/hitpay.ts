/** Minimal HitPay client (https://docs.hitpayapp.com). Card details never touch this server. */
import http from "node:http";
import https from "node:https";
import { createHmac, timingSafeEqual } from "node:crypto";

export type PaymentRequest = {
  id: string;
  url: string;
  status: string;
  amount: string;
  currency: string;
  reference_number: string | null;
};

function baseUrl() {
  const raw = (process.env.HITPAY_ENDPOINT?.trim() || "api.sandbox.hit-pay.com").replace(/\/+$/, "");
  // Plain http is only for a local test double.
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(raw)) return raw;
  return `https://${raw.replace(/^https?:\/\//, "")}`;
}

function send(method: "GET" | "POST", path: string, body?: string, family?: 6) {
  const url = new URL(baseUrl() + path);
  const lib = url.protocol === "http:" ? http : https;
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = lib.request(
      url,
      {
        method,
        family,
        timeout: 15_000,
        headers: {
          "X-BUSINESS-API-KEY": process.env.HITPAY_API_KEY ?? "",
          "X-Requested-With": "XMLHttpRequest",
          ...(body ? { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body) } : {}),
        },
      },
      (res) => {
        let text = "";
        res.on("data", (d) => (text += d));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
      },
    );
    req.on("timeout", () => req.destroy(new Error("HitPay timed out")));
    req.on("error", reject);
    req.end(body);
  });
}

async function call(method: "GET" | "POST", path: string, body?: string): Promise<PaymentRequest> {
  if (!process.env.HITPAY_API_KEY) throw new Error("HITPAY_API_KEY is not set");
  let res = await send(method, path, body);
  // The old site found HitPay rejecting the server's IPv4 address; retry over IPv6.
  if (res.status === 403) res = await send(method, path, body, 6);
  if (res.status < 200 || res.status >= 300) throw new Error(`HitPay ${res.status}: ${res.text.slice(0, 300)}`);
  return JSON.parse(res.text) as PaymentRequest;
}

export function createPaymentRequest(input: {
  amount: string;
  currency: string;
  reference: string;
  name: string;
  email: string;
  phone: string;
  redirectUrl: string;
}) {
  const params = new URLSearchParams({
    amount: input.amount,
    currency: input.currency,
    reference_number: input.reference,
    redirect_url: input.redirectUrl,
    name: input.name,
    email: input.email,
    send_email: "true",
  });
  const phone = input.phone.replace(/[\s()-]/g, "");
  if (/^\+\d{8,15}$/.test(phone)) params.set("phone", phone);
  return call("POST", "/v1/payment-requests", params.toString());
}

export const getPaymentRequest = (id: string) => call("GET", `/v1/payment-requests/${encodeURIComponent(id)}`);

/** `Hitpay-Signature` = hex HMAC-SHA256 of the raw request body, keyed with the webhook salt. */
export function validSignature(rawBody: string, signature: string | null) {
  const salt = process.env.HITPAY_SALT;
  if (!salt || !signature) return false;
  const expected = Buffer.from(createHmac("sha256", salt).update(rawBody).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
