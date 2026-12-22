import "dotenv/config";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { db as prisma } from "../src/lib/db";
import { Prisma } from "../src/generated/prisma/client";
import {
  DEFAULT_INDUSTRY_TEMPLATES,
} from "../src/lib/template-seeds";

const scryptAsync = promisify(crypto.scrypt);

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function main() {
  const connectionString = process.env.DATABASE_URL?.trim();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  const adminName = process.env.ADMIN_NAME?.trim() || "Platform Owner";

  const missing: string[] = [];
  if (!connectionString) missing.push("DATABASE_URL");
  if (!adminEmail) missing.push("ADMIN_EMAIL");
  if (!adminPassword || adminPassword.length < 14) {
    missing.push("ADMIN_PASSWORD (min 14 characters)");
  }

  if (missing.length > 0) {
    throw new Error(
      `Production seed aborted. Missing required environment variables: ${missing.join(", ")}`
    );
  }

  try {
    // 1. Upsert the 5 global Industry Templates idempotently
    for (const tpl of DEFAULT_INDUSTRY_TEMPLATES) {
      await prisma.industryTemplate.upsert({
        where: { code: tpl.code },
        update: {
          name: tpl.name,
          description: tpl.description,
          icon: tpl.icon,
          defaultWorkspaceType: tpl.defaultWorkspaceType,
          defaultCategories:
            tpl.defaultCategories as unknown as Prisma.InputJsonValue,
          isActive: true,
        },
        create: {
          code: tpl.code,
          name: tpl.name,
          description: tpl.description,
          icon: tpl.icon,
          defaultWorkspaceType: tpl.defaultWorkspaceType,
          defaultCategories:
            tpl.defaultCategories as unknown as Prisma.InputJsonValue,
          isActive: true,
        },
      });
    }

    // Provision only. Re-seeding must never reset an existing platform password.
    await prisma.platformAdmin.upsert({
      where: { email: adminEmail! },
      update: {},
      create: {
        name: adminName,
        email: adminEmail!,
        passwordHash: await hashPassword(adminPassword!),
      },
    });

    console.log(
      `Production seed complete: ${DEFAULT_INDUSTRY_TEMPLATES.length} templates + Super Admin (${adminEmail}) ready.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Production seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
