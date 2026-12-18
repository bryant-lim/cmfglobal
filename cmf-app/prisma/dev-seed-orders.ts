// DEV ONLY: offline orders to exercise "mark paid" fulfilment. Run after dev-seed.ts.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

async function main() {
  const award = await db.award.findFirstOrThrow({ where: { legacyStrapiDocId: "dev-his" } });
  const event = (await db.event.findFirst({ where: { legacyStrapiDocId: "dev-event" } })) ??
    (await db.event.create({ data: { title: "CMF Annual Forum 2027", location: "Kuala Lumpur", startsAt: new Date("2027-03-20T09:00:00Z"), endsAt: new Date("2027-03-21T17:00:00Z"), legacyStrapiDocId: "dev-event" } }));
  const tier = (await db.ticketTier.findFirst({ where: { eventId: event.id } })) ??
    (await db.ticketTier.create({ data: { eventId: event.id, name: "Early Bird", priceUsd: 200, priceCny: 1400 } }));

  // 1. offline ticket order, 2 attendees
  await db.order.upsert({
    where: { refNo: "TKT-DEV-1" }, update: {},
    create: {
      refNo: "TKT-DEV-1", type: "ticket", paymentMethod: "offline", currency: "CNY", subtotal: 2800, total: 2800, quantity: 2,
      eventId: event.id, tierId: tier.id, buyerFirstName: "Chen", buyerLastName: "Wei", buyerEmail: "dev3@example.test", buyerPhone: "+8613800000000", billingCountry: "China",
      applicationData: { attendees: [
        { salutation: "Mr", firstName: "Chen", lastName: "Wei", email: "dev3@example.test", phone: "+8613800000000", passportNo: "E1234567" },
        { salutation: "Ms", firstName: "Li", lastName: "Na", email: "lina@example.test", phone: "+8613900000000", passportNo: "E7654321" },
      ] },
    },
  });

  // 2. first-time applicant, offline membership order (no Membership row yet)
  const hash = await bcrypt.hash("dev-password-123", 10);
  const user = await db.user.upsert({ where: { email: "dev4@example.test" }, update: {}, create: { email: "dev4@example.test", passwordHash: hash } });
  await db.member.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, firstName: "Dana", lastName: "Ho", email: "dev4@example.test", country: "Hong Kong, China" } });
  await db.order.upsert({
    where: { refNo: "ENR-DEV-4" }, update: {},
    create: { refNo: "ENR-DEV-4", type: "membership", paymentMethod: "offline", currency: "CNY", subtotal: 2000, total: 2000, userId: user.id, awardId: award.id,
      buyerFirstName: "Dana", buyerLastName: "Ho", buyerEmail: "dev4@example.test", buyerPhone: "+85291234567", billingCountry: "Hong Kong, China" },
  });

  // 3. returning member (Alice has a member number once approved) renewing offline → should auto-activate
  const alice = await db.user.findUniqueOrThrow({ where: { email: "dev1@example.test" } });
  await db.order.upsert({
    where: { refNo: "ENR-DEV-5" }, update: {},
    create: { refNo: "ENR-DEV-5", type: "membership", paymentMethod: "offline", currency: "USD", subtotal: 300, total: 300, userId: alice.id, awardId: award.id,
      buyerFirstName: "Alice", buyerLastName: "Tan", buyerEmail: "dev1@example.test", buyerPhone: "+60123456789", billingCountry: "Malaysia" },
  });
  console.log("dev orders ready");
}
main().finally(() => db.$disconnect());
