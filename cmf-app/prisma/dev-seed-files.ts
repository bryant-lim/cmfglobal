// DEV ONLY: generates tiny solid-colour PNGs in UPLOAD_DIR and attaches them to the dev members.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

function crc32(buf: Buffer) {
  let c, crc = 0xffffffff;
  for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w: number, h: number, [r, g, b]: number[]) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function addFile(rel: string, color: number[], name: string) {
  const dir = process.env.UPLOAD_DIR!;
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  const data = png(90, 120, color);
  fs.writeFileSync(path.join(dir, rel), data);
  return db.file.upsert({ where: { path: rel }, update: {}, create: { path: rel, originalName: name, mime: "image/png", size: data.length, isPrivate: true } });
}

async function main() {
  const alice = await db.member.findFirstOrThrow({ where: { email: "dev1@example.test" } });
  const bob = await db.member.findFirstOrThrow({ where: { email: "dev2@example.test" } });
  const p1 = await addFile("members/dev1-portrait.png", [200, 80, 80], "alice.png");
  const p2 = await addFile("members/dev2-portrait.png", [80, 120, 200], "bob.png");
  const slip = await addFile("members/dev1-slip.png", [120, 120, 120], "income-slip.png");
  await db.member.update({ where: { id: alice.id }, data: { portraitFileId: p1.id, incomeSlipFileId: slip.id } });
  await db.member.update({ where: { id: bob.id }, data: { portraitFileId: p2.id } });
  console.log("dev files attached");
}
main().finally(() => db.$disconnect());
