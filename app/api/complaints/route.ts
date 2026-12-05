import { randomBytes } from "node:crypto";
import { z } from "zod";
import { requireUser, jsonError } from "@/lib/api";
import { db, ensureSchema } from "@/lib/db";
import { notifyComplaintCreated } from "@/lib/mailer";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const categories = ["Plumbing", "Electrical", "Cleaning", "Furniture", "Internet", "Other"] as const;
const createSchema = z.object({ room: z.string().trim().min(1).max(20), category: z.enum(categories), title: z.string().trim().min(4).max(90), description: z.string().trim().min(8).max(1200), priority: z.enum(["Low", "Medium", "High"]).default("Medium") });

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  try {
    await ensureSchema();
    const params = request.nextUrl.searchParams;
    const q = params.get("q")?.trim().slice(0, 100) || "";
    const status = params.get("status");
    const category = params.get("category");
    const conditions: string[] = [];
    const values: (string | number)[] = [];
    if (auth.user!.role !== "admin") { conditions.push("c.user_id = ?"); values.push(auth.user!.id); }
    if (["Pending", "In Progress", "Resolved", "Rejected"].includes(status || "")) { conditions.push("c.status = ?"); values.push(status!); }
    if (categories.includes(category as typeof categories[number])) { conditions.push("c.category = ?"); values.push(category!); }
    if (q) { conditions.push("(c.complaint_id LIKE ? OR u.name LIKE ? OR c.room LIKE ? OR c.title LIKE ?)"); const pattern = `%${q}%`; values.push(pattern, pattern, pattern, pattern); }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [rows] = await db.execute(
      `SELECT c.complaint_id AS id, c.user_id AS userId, u.name, u.email, c.room, c.category, c.title, c.description, c.priority, c.status, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM complaints c JOIN users u ON u.id = c.user_id ${where} ORDER BY c.created_at DESC LIMIT 200`, values,
    );
    return NextResponse.json({ complaints: rows });
  } catch (error) {
    console.error("Complaint list failed", error);
    return jsonError("Could not load complaints.", 500);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  const body = createSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("Check the room, category, title, and description fields.");
  try {
    await ensureSchema();
    const complaintId = `HD-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString("hex").toUpperCase()}`;
    await db.execute(
      "INSERT INTO complaints (complaint_id, user_id, room, category, title, description, priority) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [complaintId, auth.user!.id, body.data.room.toUpperCase(), body.data.category, body.data.title, body.data.description, body.data.priority],
    );
    await notifyComplaintCreated({ id: complaintId, studentName: auth.user!.name, studentEmail: auth.user!.email, room: body.data.room.toUpperCase(), category: body.data.category, title: body.data.title, description: body.data.description, priority: body.data.priority });
    return NextResponse.json({ id: complaintId, status: "Pending" }, { status: 201 });
  } catch (error) {
    console.error("Complaint creation failed", error);
    return jsonError("Could not save the complaint.", 500);
  }
}
