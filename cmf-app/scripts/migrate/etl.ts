/**
 * One-way migration: old Strapi MySQL database + uploads folder → new CMF schema.
 *
 * The source is only read. The target must be EMPTY (the script refuses otherwise), so to
 * re-run, recreate the target database and run `prisma migrate deploy` first.
 *
 * Env: OLD_DATABASE_URL, DATABASE_URL, UPLOADS_SRC (old public/uploads), UPLOAD_DIR,
 *      LEGACY_DEFAULT_PASSWORD (optional: forces a reset for accounts still using it),
 *      REPORT_DIR (optional, default ./migration-report — contains personal data).
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import * as mariadb from "mariadb";
import { PrismaClient, type Prisma } from "../../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// Strapi stores UTC. Without this, DATE columns are read as local midnight and shift a day east of UTC.
process.env.TZ = "UTC";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const OLD_URL = need("OLD_DATABASE_URL");
const SRC = path.resolve(need("UPLOADS_SRC"));
const DEST = path.resolve(need("UPLOAD_DIR"));
const REPORT_DIR = path.resolve(process.env.REPORT_DIR ?? "./migration-report");

const db = new PrismaClient({ adapter: new PrismaMariaDb(need("DATABASE_URL")) });
let old: mariadb.Connection;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const q = async (sql: string): Promise<Row[]> => (await old.query(sql)) as Row[];

// ── report ──
const issues = new Map<string, string[]>();
const issue = (kind: string, detail: string) => {
  if (!issues.has(kind)) issues.set(kind, []);
  issues.get(kind)!.push(detail);
};

// ── helpers ──
const text = (v: unknown) => {
  const s = v == null ? "" : String(v).trim();
  return s === "" || s === "-" || /^(tba([-\s].*)?|n\/a)$/i.test(s) ? null : s;
};
const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();
const json = (v: unknown): Row => {
  if (v == null) return {};
  if (typeof v === "string") { try { return JSON.parse(v); } catch { return {}; } }
  return v as Row;
};
const COUNTRY: Record<string, string> = {
  "hong kong": "Hong Kong, China", taiwan: "Taiwan, China", macao: "Macao, China", macau: "Macao, China",
};
const country = (v: unknown) => {
  const s = text(v);
  return s ? (COUNTRY[s.toLowerCase()] ?? s) : null;
};
const gender = (v: unknown) => (v === "Male" || v === "Female" ? v : null);
const unusableHash = () => bcrypt.hash(randomBytes(32).toString("hex"), 10);

/** Strapi draft & publish keeps two rows per document. Keep one (published if any) and map every row id to it. */
function pickPublished(rows: Row[]) {
  const byDoc = new Map<string, Row[]>();
  for (const r of rows) byDoc.set(r.document_id, [...(byDoc.get(r.document_id) ?? []), r]);
  return [...byDoc.values()].map((group) => ({
    row: group.find((r) => r.published_at) ?? group[0],
    ids: group.map((r) => r.id as number),
  }));
}

/** link table → Map(sourceId → targetId) (last link wins) */
const links = async (table: string, from: string, to: string) =>
  new Map((await q(`select ${from} f, ${to} t from ${table} order by id`)).map((r) => [r.f as number, r.t as number]));

async function main() {
  const existing = (await db.user.count()) + (await db.member.count()) + (await db.order.count()) + (await db.file.count());
  if (existing > 0) throw new Error("Target database is not empty. Recreate it, run `prisma migrate deploy`, then retry.");

  old = await mariadb.createConnection({ ...parseUrl(OLD_URL), timezone: "Z", charset: "utf8mb4", allowPublicKeyRetrieval: true });
  const source: Record<string, number> = {};

  // ── files ──
  fs.mkdirSync(DEST, { recursive: true });
  const fileRows = await q("select * from files order by id");
  source.files = fileRows.length;
  const related = await q("select file_id, related_id, related_type, field from files_related_mph order by id");
  const publicTypes = new Set(["api::event.event", "api::membership-type.membership-type", "api::global-setting.global-setting"]);
  const publicIds = new Set(related.filter((r) => publicTypes.has(r.related_type)).map((r) => r.file_id));
  const fileMap = new Map<number, number>();
  for (const f of fileRows) {
    const name = path.basename(String(f.url));
    const from = path.join(SRC, name);
    if (!fs.existsSync(from)) issue("File in database but missing from uploads folder", name);
    else fs.copyFileSync(from, path.join(DEST, name));
    const created = await db.file.create({
      data: {
        path: name, originalName: String(f.name ?? name), mime: String(f.mime ?? "application/octet-stream"),
        size: Math.round(Number(f.size ?? 0) * 1024), isPrivate: !publicIds.has(f.id), legacyStrapiId: f.id,
        createdAt: f.created_at ?? undefined,
      },
    });
    fileMap.set(f.id, created.id);
  }
  const fileFor = (type: string, id: number, field: string) => {
    const hit = related.filter((r) => r.related_type === type && r.related_id === id && r.field === field).pop();
    return hit ? (fileMap.get(hit.file_id) ?? null) : null;
  };

  // ── users ──
  const users = await q("select u.*, r.type role_type from up_users u left join up_users_role_lnk l on l.user_id=u.id left join up_roles r on r.id=l.role_id order by u.id");
  source.users = users.length;
  const profiles = await q("select p.*, l.user_id from profiles p left join profiles_user_lnk l on l.profile_id=p.id order by p.id");
  source.profiles = profiles.length;
  const profileUsers = new Set(profiles.map((p) => p.user_id));
  const legacyPw = process.env.LEGACY_DEFAULT_PASSWORD;

  // Group by email so duplicates can be merged. The account that owns a profile (newest first) wins.
  const byEmail = new Map<string, Row[]>();
  for (const u of users) {
    if (u.role_type === "admin") { issue("Skipped the auto-created reporting 'admin bridge' account", `old user #${u.id}`); continue; }
    const email = lower(u.email);
    if (!email) { issue("Skipped account without an email", `old user #${u.id}`); continue; }
    byEmail.set(email, [...(byEmail.get(email) ?? []), u]);
  }
  const userMap = new Map<number, number>(); // old up_users.id → new User.id
  let sharedPasswordCount = 0;
  for (const [email, group] of byEmail) {
    group.sort((a, b) => Number(profileUsers.has(b.id)) - Number(profileUsers.has(a.id)) || b.id - a.id);
    for (const [index, u] of group.entries()) {
      const isDuplicate = index > 0;
      // A duplicate with no profile is folded into the winner. One with its own profile keeps a parked account.
      if (isDuplicate && !profileUsers.has(u.id)) {
        userMap.set(u.id, userMap.get(group[0].id)!);
        issue("Duplicate account merged", `${email} (old user #${u.id} → #${group[0].id})`);
        continue;
      }
      const hash = String(u.password ?? "");
      const isBcrypt = /^\$2[aby]\$/.test(hash);
      const sharedPw = isBcrypt && !!legacyPw && (await bcrypt.compare(legacyPw, hash));
      if (sharedPw) sharedPasswordCount++;
      if (!isBcrypt) issue("Account has no usable password (needs 'set password' email)", email);
      if (isDuplicate) issue("Two profiles share one email: second account parked and blocked, please merge", `${email} (old user #${u.id})`);
      const created = await db.user.create({
        data: {
          email: isDuplicate ? `duplicate-${u.id}@invalid.local` : email,
          passwordHash: isBcrypt ? hash : await unusableHash(),
          role: "member",
          blocked: !!u.blocked || isDuplicate,
          mustChangePassword: !!u.must_change_password || sharedPw || !isBcrypt,
          legacyStrapiId: u.id,
          createdAt: u.created_at ?? undefined,
        },
      });
      userMap.set(u.id, created.id);
    }
  }

  // Strapi admin-panel accounts → staff logins (same password).
  const admins = await q("select email, password, is_active, blocked from admin_users");
  source.admins = admins.length;
  for (const a of admins) {
    const email = lower(a.email);
    const data = { passwordHash: String(a.password), role: "admin" as const, blocked: !!a.blocked || !a.is_active, mustChangePassword: false };
    const clash = await db.user.findUnique({ where: { email } });
    if (clash) {
      issue("Admin email is also a member account: now one admin login using the ADMIN password", email);
      await db.user.update({ where: { id: clash.id }, data });
    } else await db.user.create({ data: { email, ...data } });
  }

  // ── members ──
  const orderRows = await q("select * from orders order by created_at, id");
  source.orders = orderRows.length;
  const orderUser = await links("orders_user_lnk", "order_id", "user_id");
  const enrolFiles = new Map<number, { portrait?: number; slip?: number }>(); // by old user id
  for (const o of orderRows) {
    const uid = orderUser.get(o.id);
    if (!uid || o.type !== "membership") continue;
    const e = json(o.enrollment_data);
    const cur = enrolFiles.get(uid) ?? {};
    enrolFiles.set(uid, { portrait: e.portraitPhotoId ?? cur.portrait, slip: e.incomeSlipId ?? cur.slip });
  }

  const memberMap = new Map<number, number>(); // old profile id → new Member.id
  const memberEmail = new Set<number>();
  for (const p of profiles) {
    const userId = userMap.get(p.user_id);
    if (!userId) { issue("Profile without a user account (not migrated)", `old profile #${p.id} ${p.member_id ?? ""}`); continue; }
    if (memberEmail.has(userId)) { issue("Second profile for the same account (not migrated)", `old profile #${p.id}`); continue; }
    memberEmail.add(userId);
    const fallback = enrolFiles.get(p.user_id);
    const email = lower(p.email);
    const c = country(p.country);
    const who = `${p.member_id ?? "no-ID"} ${email}`;
    if (!c) issue("Member has no country", who);
    if (!text(p.passport_no)) issue("Member has no passport number", who);
    if (p.member_id && !/^CMF-\d{6}$/.test(p.member_id)) issue("Non-standard member number (kept as is)", String(p.member_id));
    const created = await db.member.create({
      data: {
        userId, memberNo: text(p.member_id), firstName: String(p.first_name ?? "").trim(), lastName: String(p.last_name ?? "").trim(),
        chineseName: text(p.chinese_name), email, phone: text(p.phone), gender: gender(p.gender), tShirtSize: text(p.t_shirt_size),
        companyName: text(p.company_name), designation: text(p.designation), passportNo: text(p.passport_no), country: c,
        pastYearIncome: p.past_year_income ?? null, billingName: text(p.billing_name), billingEmail: text(p.billing_email),
        billingPhone: text(p.billing_phone), billingCompany: text(p.billing_company_name), billingCountry: country(p.billing_country),
        billingAddress: text(p.billing_address),
        portraitFileId: fileFor("api::profile.profile", p.id, "portraitPhoto") ?? (fallback?.portrait ? fileMap.get(Number(fallback.portrait)) ?? null : null),
        incomeSlipFileId: fileFor("api::profile.profile", p.id, "incomeSlip") ?? (fallback?.slip ? fileMap.get(Number(fallback.slip)) ?? null : null),
        legacyStrapiId: p.id, createdAt: p.created_at ?? undefined,
      },
    });
    memberMap.set(p.id, created.id);
  }

  // ── awards ──
  const catMap = new Map<number, number>();
  for (const { row, ids } of pickPublished(await q("select * from membership_categories order by id"))) {
    const c = await db.awardCategory.upsert({ where: { name: row.name }, update: {}, create: { name: row.name } });
    ids.forEach((i) => catMap.set(i, c.id));
  }
  const typeCat = await links("membership_types_category_lnk", "membership_type_id", "membership_category_id");
  const awardMap = new Map<number, number>();
  const awardName = new Map<number, string>();
  const awardGroups = pickPublished(await q("select * from membership_types order by id"));
  source.awards = awardGroups.length;
  for (const { row, ids } of awardGroups) {
    const a = await db.award.create({
      data: {
        categoryId: catMap.get(typeCat.get(row.id) ?? -1) ?? null, name: row.name, nameZh: text(row.name_zh),
        description: text(row.description), descriptionZh: text(row.description_zh), features: text(row.features), featuresZh: text(row.features_zh),
        priceUsd: row.price_usd ?? 0, priceCny: row.price_cny ?? 0, validityMonths: row.validity_months ?? 12,
        applyFrom: row.date_from ?? null, applyUntil: row.date_to ?? null,
        minTotalIncomeUsd: text(row.min_total_income), minTotalIncomeCny: text(row.min_total_income_cny),
        minFycUsd: text(row.min_fyc), minFycCny: text(row.min_fyc_cny), totalReceivedAwards: text(row.total_received_awards),
        isPublished: !!row.published_at, photoFileId: fileFor("api::membership-type.membership-type", row.id, "photo"),
        legacyStrapiDocId: row.document_id,
      },
    });
    ids.forEach((i) => awardMap.set(i, a.id));
    awardName.set(a.id, a.name);
  }

  // ── events + tiers ──
  const eventMap = new Map<number, number>();
  const tierByName = new Map<string, number>(); // `${eventId}|${name}`
  const eventGroups = pickPublished(await q("select * from events order by id"));
  source.events = eventGroups.length;
  for (const { row, ids } of eventGroups) {
    const e = await db.event.create({
      data: {
        title: row.title, titleZh: text(row.title_zh), description: text(row.description), descriptionZh: text(row.description_zh),
        location: row.location ?? "", locationZh: text(row.location_zh), startsAt: row.start_date_time, endsAt: row.end_date_time,
        isHidden: !!row.is_hidden || !row.published_at, photoFileId: fileFor("api::event.event", row.id, "photo"), legacyStrapiDocId: row.document_id,
      },
    });
    ids.forEach((i) => eventMap.set(i, e.id));
    const tiers = await q(`select t.* from events_cmps c join components_events_price_tiers t on t.id=c.cmp_id where c.entity_id=${Number(row.id)} and c.field='tiers' order by c.\`order\``);
    for (const [sortOrder, t] of tiers.entries()) {
      const tier = await db.ticketTier.create({
        data: {
          eventId: e.id, name: t.tier_name, nameZh: text(t.tier_name_zh), priceUsd: t.price_usd ?? 0, priceCny: t.price_cny ?? 0,
          opensAt: t.start_date_time ?? null, closesAt: t.end_date_time ?? t.deadline ?? null, sortOrder,
        },
      });
      tierByName.set(`${e.id}|${lower(t.tier_name)}`, tier.id);
    }
  }

  // ── orders ──
  const orderEvent = await links("orders_event_lnk", "order_id", "event_id");
  const orderType = await links("orders_membership_type_lnk", "order_id", "membership_type_id");
  const userByEmail = new Map((await db.user.findMany({ select: { id: true, email: true } })).map((u) => [u.email, u.id]));
  const orderMap = new Map<number, number>();
  const orderEventNew = new Map<number, number>(); // old order id → new event id
  const staleBefore = Date.now() - 30 * 86_400_000;
  for (const o of orderRows) {
    const e = json(o.enrollment_data);
    const b = json(o.buyer_billing_address);
    const eventId = eventMap.get(orderEvent.get(o.id) ?? -1) ?? null;
    const userId = userMap.get(orderUser.get(o.id) ?? -1) ?? userByEmail.get(lower(o.buyer_email)) ?? null;
    const total = Number(o.amount_paid ?? 0);
    const tax = Number(o.admin_tax_amount ?? 0);
    const paid = o.order_status === "paid";
    const stale = o.order_status === "pending" && new Date(o.created_at).getTime() < staleBefore;
    const tierName = lower(e.tierInfo?.name);
    const tierId = eventId ? (tierByName.get(`${eventId}|${tierName}`) ?? null) : null;
    if (o.type === "ticket" && !tierId) issue("Ticket order whose price tier no longer exists", `${o.ref_no} (${e.tierInfo?.name ?? "no tier"})`);
    if (o.type === "membership" && !orderType.get(o.id)) issue("Membership order without an award", String(o.ref_no));
    const created = await db.order.create({
      data: {
        refNo: o.ref_no ?? `LEGACY-${o.id}`, type: o.type === "ticket" ? "ticket" : "membership",
        status: o.order_status, paymentMethod: o.payment_method === "offline" ? "offline" : "hitpay",
        currency: o.currency === "CNY" ? "CNY" : "USD", subtotal: (total - tax).toFixed(2), adminTax: tax.toFixed(2), total: total.toFixed(2),
        userId, awardId: awardMap.get(orderType.get(o.id) ?? -1) ?? null, eventId, tierId,
        quantity: Array.isArray(e.attendees) && e.attendees.length ? e.attendees.length : 1,
        buyerFirstName: o.buyer_first_name ?? "", buyerLastName: o.buyer_last_name ?? "", buyerChineseName: text(o.buyer_chinese_name),
        buyerEmail: lower(o.buyer_email), buyerPhone: o.buyer_phone ?? "", buyerCompany: text(o.buyer_company_name),
        billingName: text(b.name), billingEmail: text(b.email), billingPhone: text(b.phone), billingCountry: country(b.country), billingAddress: text(b.address),
        isRenewal: e.isRenewal === true || json(o.payment_details).isRenewal === true,
        applicationData: e as Prisma.InputJsonValue, hitpayRequestId: text(o.payment_request_id),
        paidAt: paid ? o.updated_at : null, fulfilledAt: paid ? o.updated_at : null,
        adminNote: stale ? "Imported from old system: unpaid for more than 30 days (likely abandoned checkout)." : null,
        legacyStrapiDocId: o.document_id, createdAt: o.created_at ?? undefined,
      },
    });
    orderMap.set(o.id, created.id);
    if (eventId) orderEventNew.set(o.id, eventId);
  }

  // ── memberships ──
  const records = await q("select * from membership_records order by id");
  source.memberships = records.length;
  const recProfile = await links("membership_records_profile_lnk", "membership_record_id", "profile_id");
  const recType = await links("membership_records_membership_type_lnk", "membership_record_id", "membership_type_id");
  const recOrder = await links("membership_records_order_lnk", "membership_record_id", "order_id");
  const batch: Prisma.MembershipCreateManyInput[] = [];
  for (const r of records) {
    const memberId = memberMap.get(recProfile.get(r.id) ?? -1);
    const awardId = awardMap.get(recType.get(r.id) ?? -1);
    if (!memberId || !awardId) { issue("Membership record without member or award (not migrated)", `old record #${r.id} ${r.name ?? ""}`); continue; }
    const year = r.valid_from ? new Date(r.valid_from).getUTCFullYear() : Number(/^(\d{4})/.exec(r.name ?? "")?.[1]) || null;
    if (!r.valid_from) issue("Membership without a start date", `${r.name} (old record #${r.id})`);
    batch.push({
      memberId, awardId, orderId: orderMap.get(recOrder.get(r.id) ?? -1) ?? null,
      title: r.name ?? `${year ?? ""} - ${awardName.get(awardId)}`, year,
      status: r.membership_status === "active" ? "active" : r.membership_status === "pending_approval" ? "pending_approval" : "expired",
      validFrom: r.valid_from ?? null, validUntil: r.valid_until ?? null, legacyStrapiId: r.id, createdAt: r.created_at ?? undefined,
    });
  }
  await db.membership.createMany({ data: batch });

  // ── attendees ──
  const attendees = await q("select * from attendees order by id");
  source.attendees = attendees.length;
  const attOrder = await links("attendees_order_lnk", "attendee_id", "order_id");
  const attEvent = await links("attendees_event_lnk", "attendee_id", "event_id");
  const tierOfOrder = new Map((await db.order.findMany({ select: { id: true, tierId: true } })).map((o) => [o.id, o.tierId]));
  for (const a of attendees) {
    const oldOrder = attOrder.get(a.id) ?? -1;
    const orderId = orderMap.get(oldOrder);
    const eventId = eventMap.get(attEvent.get(a.id) ?? -1) ?? orderEventNew.get(oldOrder);
    if (!orderId || !eventId) { issue("Ticket not linked to any order (not migrated)", `${a.reference_code} ${a.email}`); continue; }
    await db.attendee.create({
      data: {
        orderId, eventId, tierId: tierOfOrder.get(orderId) ?? null, referenceCode: a.reference_code ?? `LEGACY-${a.id}`,
        salutation: text(a.salutation), firstName: a.first_name ?? "", lastName: a.last_name ?? "", email: lower(a.email), phone: a.phone ?? "",
        companyName: text(a.company_name), passportNo: text(a.passport_no), gender: gender(a.gender), createdAt: a.created_at ?? undefined,
      },
    });
  }

  // ── audit history ──
  const logs = await q("select l.*, pl.profile_id from profile_audit_logs l left join profile_audit_logs_profile_lnk pl on pl.profile_audit_log_id=l.id");
  source.auditLogs = logs.length;
  if (logs.length)
    await db.auditLog.createMany({
      data: logs.map((l) => ({
        memberId: memberMap.get(l.profile_id) ?? null, entity: "Member", entityId: String(memberMap.get(l.profile_id) ?? ""),
        action: "update", field: l.field_name, oldValue: l.old_value, newValue: l.new_value, createdAt: l.created_at ?? undefined,
      })),
    });

  // ── settings ──
  const gsRows = await q("select * from global_settings order by published_at is null, id desc");
  const gs = gsRows[0];
  const put = async (key: string, value: unknown) => {
    if (value === undefined) return;
    const v = value === null ? (null as unknown as Prisma.InputJsonValue) : (value as Prisma.InputJsonValue);
    await db.setting.upsert({ where: { key }, update: { value: v }, create: { key, value: v } });
  };
  const [pay] = await q("select admin_tax_percentage p from payment_settings order by published_at is null, id desc limit 1");
  if (pay) await put("adminTaxPercent", Number(pay.p ?? 0));
  if (gs) {
    const day = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : null);
    if (gs.profile_edit_start_date) await put("profileEditStart", day(gs.profile_edit_start_date));
    if (gs.profile_edit_end_date) await put("profileEditEnd", day(gs.profile_edit_end_date));
    const emails = String(gs.order_notification_emails ?? "").split(/[\s,;]+/).map(lower).filter((e) => e.includes("@"));
    if (emails.length) await put("orderNotificationEmails", emails);
    await put("youtubeVideos", [gs.youtube_video_1, gs.youtube_video_2, gs.youtube_video_3].filter(Boolean));
    const sizes = await q(`select s.size from global_settings_cmps c join components_settings_size_options s on s.id=c.cmp_id where c.entity_id=${Number(gs.id)} order by c.\`order\``);
    if (sizes.length) await put("tShirtSizes", sizes.map((s) => s.size));
    const logo = fileFor("api::global-setting.global-setting", gs.id, "logo");
    if (logo) await put("logoFileId", logo);
  }

  // ── counters: continue numbering after the highest existing number ──
  const maxOf = (values: (string | null)[], re: RegExp) => values.reduce((m, v) => Math.max(m, Number(re.exec(v ?? "")?.[1] ?? 0)), 0);
  const setCounter = (key: string, value: number) => db.counter.upsert({ where: { key }, update: { value }, create: { key, value } });
  await setCounter("member", maxOf(profiles.map((p) => p.member_id), /^CMF-(\d{6})$/));
  for (const year of new Set(attendees.map((a) => /^CMFEVT-(\d{4})-/.exec(a.reference_code ?? "")?.[1]).filter(Boolean)))
    await setCounter(`attendee-${year}`, maxOf(attendees.map((a) => a.reference_code), new RegExp(`^CMFEVT-${year}-(\\d+)$`)));

  // ── report ──
  const target: Record<string, number> = {
    files: await db.file.count(), users: await db.user.count(), profiles: await db.member.count(), awards: await db.award.count(),
    events: await db.event.count(), orders: await db.order.count(), memberships: await db.membership.count(),
    attendees: await db.attendee.count(), auditLogs: await db.auditLog.count(),
  };
  const money = async (sql: string) => (await q(sql)).map((r) => `${r.currency} ${Number(r.t).toFixed(2)}`).join(", ");
  const oldMoney = await money("select currency, sum(amount_paid) t from orders where order_status='paid' group by currency order by currency desc");
  const newMoney = (await db.order.groupBy({ by: ["currency"], where: { status: "paid" }, _sum: { total: true }, orderBy: { currency: "asc" } }))
    .map((r) => `${r.currency} ${Number(r._sum.total).toFixed(2)}`).join(", ");

  const lines = ["# Migration report", "", "## Row counts (old → new)", ""];
  lines.push("| Item | Old | New |", "|---|---|---|");
  for (const k of Object.keys(target)) lines.push(`| ${k} | ${source[k] ?? "—"} | ${target[k]} |`);
  lines.push(`| admin accounts (included in users) | ${source.admins} | |`, "", "## Paid revenue", "", `- Old: ${oldMoney}`, `- New: ${newMoney}`, "");
  lines.push(`Accounts still using the shared legacy password (forced to reset): ${legacyPw ? sharedPasswordCount : "not checked"}`, "", "## Issues", "");
  for (const [kind, list] of issues) lines.push(`### ${kind} (${list.length})`, "", ...list.map((d) => `- ${d}`), "");
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, "report.md"), lines.join("\n"), { mode: 0o600 });

  // Console output carries counts only (no personal data).
  console.table(Object.fromEntries(Object.keys(target).map((k) => [k, { old: source[k] ?? null, new: target[k] }])));
  console.log("Paid revenue old:", oldMoney, "| new:", newMoney);
  console.log("Shared-password accounts:", sharedPasswordCount);
  for (const [kind, list] of issues) console.log(`  ${String(list.length).padStart(4)}  ${kind}`);
  console.log(`Full report: ${path.join(REPORT_DIR, "report.md")}`);
}

function parseUrl(url: string) {
  const u = new URL(url);
  return { host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: u.pathname.slice(1) };
}

main()
  .catch((e) => { console.error("Migration failed:", e.message); process.exitCode = 1; })
  .finally(async () => { await old?.end(); await db.$disconnect(); });
