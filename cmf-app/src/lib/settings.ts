import { db } from "@/lib/db";

export type PicContact = { name: string; email: string; phone: string };

async function get<T>(key: string, fallback: T): Promise<T> {
  const row = await db.setting.findUnique({ where: { key } });
  return (row?.value as T | null | undefined) ?? fallback;
}

export const adminTaxPercent = async () => Number(await get("adminTaxPercent", 0)) || 0;
export const adminRecipients = () => get<string[]>("orderNotificationEmails", []);
export const picContacts = () => get<PicContact[]>("picContacts", []);
export const tShirtSizes = () => get<string[]>("tShirtSizes", ["S", "M", "L", "XL", "XXL"]);
export const offlineCountries = () => get<string[]>("offlinePaymentCountries", ["China", "Hong Kong, China", "Taiwan, China", "Macao, China"]);
