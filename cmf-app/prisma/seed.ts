import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

// Defaults mirror the behaviour of the old Strapi site. Admins change these in /admin/settings.
const DEFAULT_SETTINGS: Record<string, unknown> = {
  adminTaxPercent: 0,
  profileEditStart: null, // "YYYY-MM-DD"
  profileEditEnd: null,
  orderNotificationEmails: ["cmf.internationalmarketing@gmail.com", "514766848@qq.com"],
  picContacts: [
    { name: "Rita", email: "514766848@qq.com", phone: "+86 18311461741" },
    { name: "Grace", email: "cmf.internationalmarketing@gmail.com", phone: "+6012-9777148" },
  ],
  tShirtSizes: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"],
  youtubeVideos: [],
  offlinePaymentCountries: ["China", "Hong Kong, China", "Taiwan, China", "Macao, China"],
};

async function main() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value: value as never } });
  }
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    await db.user.upsert({
      where: { email },
      update: {},
      create: { email, passwordHash: await bcrypt.hash(password, 12), role: "admin" },
    });
    console.log(`Admin user ensured: ${email}`);
  } else {
    console.log("SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — skipped admin user.");
  }
  console.log("Settings seeded.");
}

main().finally(() => db.$disconnect());
