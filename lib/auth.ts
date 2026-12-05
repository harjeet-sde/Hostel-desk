import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db, ensureSchema } from "@/lib/db";

export const SESSION_COOKIE = "hostel_desk_session";
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export type UserSession = { id: number; name: string; email: string; role: "student" | "admin" };
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: number) {
  await ensureSchema();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  await db.execute("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [hashToken(token), userId, expiresAt]);
  return { token, expiresAt };
}

export async function getSession(): Promise<UserSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await ensureSchema();
  const [rows] = await db.execute(
    `SELECT u.id, u.name, u.email, u.role
       FROM auth_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() LIMIT 1`,
    [hashToken(token)],
  );
  const user = (rows as UserSession[])[0];
  return user ?? null;
}
