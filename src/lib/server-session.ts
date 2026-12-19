import { cookies } from "next/headers";
import { connection } from "next/server";
import { hashSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { db } from "@/lib/db";

export async function hasValidServerSession(): Promise<boolean> {
  try {
    await connection();
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return false;

    const tokenHash = hashSessionToken(token);
    const session = await db.session.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        user: {
          select: { isActive: true, deletedAt: true },
        },
      },
    });

    if (!session || session.expiresAt <= new Date()) {
      return false;
    }

    return session.user.isActive && session.user.deletedAt === null;
  } catch {
    return false;
  }
}
