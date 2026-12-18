# CMF Global — new platform (Next.js + Prisma + MySQL)

Replacement for the Strapi backend + separate Next.js frontend. See `../REWRITE_AUDIT_AND_PLAN.md`.

## Run locally
```bash
cp .env.example .env        # fill DATABASE_URL, SEED_ADMIN_*
npm install
npx prisma migrate dev      # create tables
npm run db:seed             # default settings + first admin
npm run dev                 # http://localhost:3000
```
`npx tsx prisma/dev-seed.ts` adds fake applicants (dev only).

## Layout
- `prisma/schema.prisma` — full data model (members, awards, memberships, events, tiers, attendees, orders, payments, audit, email log, settings)
- `src/lib/auth.ts` — DB sessions, httpOnly cookie, bcrypt (imports Strapi hashes), `requireStaff()/requireAdmin()`
- `src/proxy.ts` — optimistic cookie gate (Next 16 name for middleware); real checks are in `requireRole`
- `src/app/admin/*` — staff area (approvals first)
- `src/lib/counters.ts` — race-free member numbers / ticket refs

## Status
Done: schema + migration, login/logout, route protection, approvals (approve/reject, audit, queued email).
Next: orders screen, members + exports, settings, HitPay (signed webhook), mail worker, ETL from Strapi dump.

## Public checkout and HitPay
- `/events` sells tickets, `/awards` takes applications and renewals. `?lang=zh` shows Chinese and charges CNY.
- Set `APP_URL`, `HITPAY_API_KEY`, `HITPAY_SALT` and `HITPAY_ENDPOINT` (`api.sandbox.hit-pay.com` for testing,
  `api.hit-pay.com` live).
- In HitPay (Developers → Webhook Endpoints) register `https://YOUR-DOMAIN/api/hitpay/webhook` for
  `payment_request.completed`, and use that endpoint's salt as `HITPAY_SALT`.
- An order is only marked paid after the server has re-read the payment from HitPay and the amount, currency and
  reference match. A check every 5 minutes catches payments whose webhook was lost.
- Behind nginx set `client_max_body_size 20m;` or photo and income uploads will fail.
- **Test in the sandbox before going live**, including one CNY payment.

## Email and passwords
- Emails are queued in the `EmailLog` table and sent by a worker inside the server process (`src/instrumentation.ts`).
  A failed send is retried after 1, 5, 15 and 60 minutes, then marked `failed`. Without `SMTP_HOST` nothing is sent.
- Accounts with `mustChangePassword` are not signed in with their old password; they are emailed a link instead.
- Members use "Forgot your password?" (1-hour link). Staff can send a 7-day link from the member's page.

## Migrating from the old Strapi site
The source database and uploads are only read. The target database must be empty.

1. Load a fresh dump of the old database into a scratch database (this is `OLD_DATABASE_URL`).
2. Create an empty target database, then run `npx prisma migrate deploy`.
3. Run the migration, then `npm run db:seed` for any settings the old site did not have:

```bash
OLD_DATABASE_URL=mysql://... DATABASE_URL=mysql://... UPLOADS_SRC=/path/to/old/public/uploads UPLOAD_DIR=/var/cmf/uploads npm run migrate:strapi
```

Set `LEGACY_DEFAULT_PASSWORD` as well to force a reset for accounts still on the shared legacy password.
Counts and data problems are written to `migration-report/report.md` (contains personal data; gitignored).

**Before cut-over:** set `APP_URL` and the `SMTP_*` variables and send yourself a test link. Imported accounts flagged
for a password change can only get in through an emailed link.

## PDFs
- Tickets (with a QR code of the ticket reference) and invoices are generated when needed and attached to the ticket and receipt emails.
- Staff open them from the order page. Fonts come from `node_modules/@expo-google-fonts`, so run the app from this folder with dependencies installed.
