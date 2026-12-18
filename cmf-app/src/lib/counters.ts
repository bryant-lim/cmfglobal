import type { Prisma } from "@/generated/prisma/client";

/** Atomic next value for a named counter. MUST be called inside a db.$transaction. */
export async function nextCounter(tx: Prisma.TransactionClient, key: string) {
  await tx.counter.upsert({ where: { key }, create: { key, value: 0 }, update: {} });
  // Row lock: concurrent callers queue here, so numbers never collide.
  const rows = await tx.$queryRaw<{ value: number }[]>`SELECT value FROM Counter WHERE \`key\` = ${key} FOR UPDATE`;
  const next = Number(rows[0].value) + 1;
  await tx.counter.update({ where: { key }, data: { value: next } });
  return next;
}

export const formatMemberNo = (n: number) => `CMF-${String(n).padStart(6, "0")}`;
