// DEV ONLY: fake applicants to exercise the approvals screen. Never run against production.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

async function main() {
  const award = await db.award.upsert({
    where: { legacyStrapiDocId: "dev-his" },
    update: {},
    create: { name: "Honor Insurance Star (HIS)", nameZh: "荣誉保险之星", priceUsd: 300, priceCny: 2000, legacyStrapiDocId: "dev-his" },
  });
  const hash = await bcrypt.hash("dev-password-123", 10);
  for (const [i, [first, last, zh, country]] of [["Alice", "Tan", "陈爱丽", "Malaysia"], ["Bob", "Lee", "李波", "Singapore"], ["Chen", "Wei", "陈伟", "China"]].entries()) {
    const email = `dev${i + 1}@example.test`;
    const user = await db.user.upsert({ where: { email }, update: {}, create: { email, passwordHash: hash } });
    const member = await db.member.upsert({
      where: { userId: user.id }, update: {},
      create: { userId: user.id, firstName: first, lastName: last, chineseName: zh, email, country, companyName: "Demo Insurance Co", portraitFileId: null },
    });
    const refNo = `ENR-DEV-${i + 1}`;
    const order = await db.order.upsert({
      where: { refNo }, update: {},
      create: { refNo, type: "membership", status: i === 2 ? "pending" : "paid", subtotal: 300, total: 300, userId: user.id, awardId: award.id,
        buyerFirstName: first, buyerLastName: last, buyerEmail: email, buyerPhone: "+60123456789" },
    });
    await db.membership.upsert({
      where: { orderId: order.id }, update: {},
      create: { memberId: member.id, awardId: award.id, orderId: order.id, title: `2026 - ${award.name}`, status: "pending_approval" },
    });
  }
  console.log("dev data ready");
}
main().finally(() => db.$disconnect());
