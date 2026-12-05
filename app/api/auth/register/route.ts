import bcrypt from "bcryptjs";
import { z } from "zod";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
import { db, ensureSchema } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const schema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(190), password: z.string().min(10).max(72) });

export async function POST(request: NextRequest) {
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("Enter a name, valid email, and password of at least 10 characters.");
  try {
    await ensureSchema();
    const email = body.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const [result] = await db.execute("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'student')", [body.data.name, email, passwordHash]);
    const userId = Number((result as { insertId: number }).insertId);
    const session = await createSession(userId);
    const response = NextResponse.json({ user: { id: userId, name: body.data.name, email, role: "student" } }, { status: 201 });
    response.cookies.set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: session.expiresAt });
    return response;
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") return jsonError("An account with this email already exists.", 409);
    console.error("Student registration failed", error);
    return jsonError("Could not create the account. Please try again.", 500);
  }
}
