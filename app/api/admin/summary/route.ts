import { requireUser, jsonError } from "@/lib/api";
import { db, ensureSchema } from "@/lib/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function GET() {
  const auth = await requireUser("admin");
  if (auth.response) return auth.response;
  try {
    await ensureSchema();
    const [rows] = await db.execute("SELECT status, COUNT(*) AS count FROM complaints GROUP BY status");
    const counts: Record<string, number> = { Pending: 0, "In Progress": 0, Resolved: 0, Rejected: 0 };
    for (const row of rows as { status: string; count: number }[]) counts[row.status] = Number(row.count);
    const [categories] = await db.execute("SELECT category, COUNT(*) AS count FROM complaints GROUP BY category ORDER BY count DESC");
    return NextResponse.json({ counts, categories });
  } catch (error) {
    console.error("Admin summary failed", error);
    return jsonError("Could not load dashboard summary.", 500);
  }
}
