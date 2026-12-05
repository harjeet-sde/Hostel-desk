import { NextResponse } from "next/server";
import { getSession, type UserSession } from "@/lib/auth";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireUser(role?: UserSession["role"]) {
  const user = await getSession();
  if (!user) return { user: null, response: jsonError("Sign in to continue.", 401) };
  if (role && user.role !== role) return { user: null, response: jsonError("You do not have permission to do that.", 403) };
  return { user, response: null };
}
