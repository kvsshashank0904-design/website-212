// Creates a throwaway ADMIN login in the *bks_test* database only (for manual/browser testing).
// Usage: DATABASE_URL=postgresql://…/bks_test node scripts/make-test-admin.mjs tests/.test-admin.json
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const url = process.env.DATABASE_URL;
if (!/\/bks_test$/.test(url)) throw new Error("test DB only");
const db = new PrismaClient();
const email = "tester@bks.test";
const password = randomBytes(12).toString("base64url");
await db.user.upsert({ where: { email }, update: { passwordHash: await bcrypt.hash(password, 12), role: "ADMIN", isActive: true }, create: { email, name: "Test Admin", passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" } });
writeFileSync(process.argv[2], JSON.stringify({ email, password, database: "bks_test" }, null, 2));
await db.$disconnect();
console.log("test admin ready (credentials written to file)");
