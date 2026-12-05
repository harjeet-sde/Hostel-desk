import { z } from "zod";
import { requireUser, jsonError } from "@/lib/api";
import { db, ensureSchema } from "@/lib/db";
import { notifyComplaintStatus } from "@/lib/mailer";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  try {
    await ensureSchema();
    const { id } = await params;
    const [rows] = await db.execute(
      `SELECT c.complaint_id AS id, c.user_id AS userId, u.name, u.email, c.room, c.category, c.title, c.description, c.priority, c.status, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM complaints c JOIN users u ON u.id = c.user_id WHERE c.complaint_id = ? LIMIT 1`, [id],
    );
    const complaint = (rows as { userId: number }[])[0];
    if (!complaint) return jsonError("Complaint not found.", 404);
    if (auth.user!.role !== "admin" && complaint.userId !== auth.user!.id) return jsonError("You do not have permission to view this complaint.", 403);
    return NextResponse.json({ complaint });
  } catch (error) {
    console.error("Complaint lookup failed", error);
    return jsonError("Could not load the complaint.", 500);
  }
}

const updateSchema = z.object({ status: z.enum(["Pending", "In Progress", "Resolved", "Rejected"]) });
export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await requireUser("admin");
  if (auth.response) return auth.response;
  const body = updateSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("Choose a valid complaint status.");
  try {
    await ensureSchema();
    const { id } = await params;
    const [rows] = await db.execute(
      `SELECT c.complaint_id AS id, u.name AS studentName, u.email AS studentEmail, c.title, c.status
         FROM complaints c JOIN users u ON u.id = c.user_id WHERE c.complaint_id = ? LIMIT 1`, [id],
    );
    const complaint = (rows as { id: string; studentName: string; studentEmail: string; title: string; status: string }[])[0];
    if (!complaint) return jsonError("Complaint not found.", 404);
    const [result] = await db.execute("UPDATE complaints SET status = ? WHERE complaint_id = ?", [body.data.status, id]);
    if (!(result as { affectedRows: number }).affectedRows) return jsonError("Complaint not found.", 404);
    await notifyComplaintStatus({ id: complaint.id, studentName: complaint.studentName, studentEmail: complaint.studentEmail, title: complaint.title, status: body.data.status });
    return NextResponse.json({ id, status: body.data.status });
  } catch (error) {
    console.error("Complaint status update failed", error);
    return jsonError("Could not update the complaint.", 500);
  }
}
