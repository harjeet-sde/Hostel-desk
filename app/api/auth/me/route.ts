import { getSession } from "@/lib/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export async function GET() {
  try {
    return NextResponse.json({ user: await getSession() });
  } catch (error) {
    console.error("Session lookup failed", error);
    return NextResponse.json({ error: "Could not verify session." }, { status: 500 });
  }
}
