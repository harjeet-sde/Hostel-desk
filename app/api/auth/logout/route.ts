import { hashToken, SESSION_COOKIE } from "@/lib/auth";
import { db, ensureSchema } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await ensureSchema();
      await db.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [hashToken(token)]);
    } catch (error) {
      console.error("Session logout failed", error);
    }
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(0) });
  return response;
}
