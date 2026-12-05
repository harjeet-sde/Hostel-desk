import bcrypt from "bcryptjs";
import { z } from "zod";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
import { db, ensureSchema } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const schema = z.object({ email: z.string().trim().email().max(190), password: z.string().min(1).max(72), role: z.enum(["student", "admin"]) });

export async function POST(request: NextRequest) {
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("Enter your email, password, and account type.");
  try {
    await ensureSchema();
    const [rows] = await db.execute("SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1", [body.data.email.toLowerCase()]);
    const user = (rows as { id: number; name: string; email: string; password_hash: string; role: "student" | "admin" }[])[0];
    if (!user || user.role !== body.data.role || !(await bcrypt.compare(body.data.password, user.password_hash))) return jsonError("Email or password is incorrect.", 401);
    const session = await createSession(Number(user.id));
    const response = NextResponse.json({ user: { id: Number(user.id), name: user.name, email: user.email, role: user.role } });
    response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: session.expiresAt });
    return response;
  } catch (error) {
    console.error("Login failed", error);
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : error instanceof Error ? error.name : "UnexpectedError";
    const detail = process.env.NODE_ENV === "development" ? ` (${code})` : "";
    return jsonError(`Could not sign in right now. Please try again.${detail}`, 500);
  }
}
