import "server-only";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { toLang, type Lang } from "@/lib/lang";

/** Signed-in user, their profile (staff may have none) and the page language. */
export async function memberPage(searchParams: Promise<{ lang?: string }>) {
  const user = await requireRole("member", "staff", "admin");
  const lang: Lang = toLang((await searchParams).lang);
  const member = await db.member.findUnique({ where: { userId: user.id } });
  return { user, member, lang };
}

/** Orders that belong to a user: linked to the account, or bought with its email before it existed. */
export const ownOrders = (user: { id: number; email: string }) => ({ OR: [{ userId: user.id }, { userId: null, buyerEmail: user.email }] });

/** Calendar date in UTC+8, as YYYY-MM-DD. */
export const todayLocal = (plusDays = 0) => new Date(Date.now() + 8 * 3_600_000 + plusDays * 86_400_000).toISOString().slice(0, 10);

/** Both dates are inclusive; with neither set, editing is always open. */
export async function profileEditWindow() {
  const rows = await db.setting.findMany({ where: { key: { in: ["profileEditStart", "profileEditEnd"] } } });
  const value = (key: string) => (rows.find((r) => r.key === key)?.value as string | null) || null;
  const start = value("profileEditStart");
  const end = value("profileEditEnd");
  const today = todayLocal();
  return { open: (!start || today >= start) && (!end || today <= end), start, end };
}
