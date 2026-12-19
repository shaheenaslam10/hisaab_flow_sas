import "dotenv/config";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import {
  DEFAULT_INDUSTRY_TEMPLATES,
  seedDefaultCategories,
  seedStarterWallet,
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
  if (!adminPassword || adminPassword.length < 8) {
    missing.push("ADMIN_PASSWORD (min 8 characters)");
  }

  if (missing.length > 0) {
    throw new Error(
      `Production seed aborted. Missing required environment variables: ${missing.join(", ")}`
    );
  }

  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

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

    // 2. Upsert the real Platform Super Admin user (never creates demo password123 users)
    const passwordHash = await hashPassword(adminPassword!);
    const adminUser = await prisma.user.upsert({
      where: { email: adminEmail! },
      update: {
        name: adminName,
        passwordHash,
        isSuperAdmin: true,
        isActive: true,
        deletedAt: null,
      },
      create: {
        name: adminName,
        email: adminEmail!,
        passwordHash,
        isSuperAdmin: true,
        isActive: true,
      },
    });

    // 3. Ensure default Tenant + starter Workspace exist for the Super Admin
    let tenant = await prisma.tenant.findFirst({
      where: { ownerUserId: adminUser.id, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });

    if (!tenant) {
      tenant = await prisma.tenant.create({
        data: {
          name: `${adminName}'s Organization`,
          plan: "ENTERPRISE",
          ownerUserId: adminUser.id,
          aiMonthlyQuota: 1000,
        },
      });
    }

    const existingMembership = await prisma.workspaceMember.findFirst({
      where: {
        userId: adminUser.id,
        deletedAt: null,
        workspace: { tenantId: tenant.id, deletedAt: null },
      },
    });

    if (!existingMembership) {
      const workspace = await prisma.workspace.create({
        data: {
          tenantId: tenant.id,
          name: "Main Workspace",
          type: "BUSINESS",
          template: "CUSTOM",
          currency: "PKR",
        },
      });

      await prisma.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: adminUser.id,
          role: "PRIMARY_OWNER",
          canViewProfit: true,
        },
      });

      await seedDefaultCategories(workspace.id, workspace.template);
      await seedStarterWallet(workspace.id, adminUser.id, workspace.template);
    }

    console.log(
      `Production seed complete: ${DEFAULT_INDUSTRY_TEMPLATES.length} templates + Super Admin (${adminEmail}) ready.`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Production seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
