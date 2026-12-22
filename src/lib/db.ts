import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prismaClient: PrismaClient | undefined;
};

function normalizeConnectionString(raw: string): string {
  try {
    const parsed = new URL(raw);
    const isLoopback =
      parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (isLoopback && !parsed.searchParams.has("allowPublicKeyRetrieval")) {
      parsed.searchParams.set("allowPublicKeyRetrieval", "true");
      return parsed.toString();
    }
  } catch {
    // Keep raw string if URL parsing fails
  }
  return raw;
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  const adapter = new PrismaMariaDb(normalizeConnectionString(connectionString));
  return new PrismaClient({ adapter });
}

export const db: PrismaClient =
  globalForPrisma.prismaClient ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaClient = db;
}
