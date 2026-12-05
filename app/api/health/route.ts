import { db, ensureSchema } from "@/lib/db";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function GET() {
  try {
    await ensureSchema();
    await db.query("SELECT 1");
    return NextResponse.json({ ok: true, database: "connected" });
  } catch (error) {
    console.error("Health check failed", error);
    return NextResponse.json({ ok: false, database: "unavailable" }, { status: 503 });
  }
}
