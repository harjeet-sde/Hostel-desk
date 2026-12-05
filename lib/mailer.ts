import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

type ComplaintEmail = {
  id: string;
  studentName: string;
  studentEmail: string;
  room?: string;
  category?: string;
  title: string;
  description?: string;
  priority?: string;
  status?: string;
};

let transporter: Transporter | null = null;
let warnedNotConfigured = false;

function getTransporter() {
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, "");
  if (!user || !password) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass: password },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }
  return { transporter, from: `"${process.env.MAIL_FROM_NAME || "Hostel Desk"}" <${user}>` };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function template(title: string, content: string) {
  return `<!doctype html><html><body style="margin:0;background:#f5f6fa;padding:30px 12px;font-family:Arial,sans-serif;color:#202536"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #e7e9ef;border-radius:14px;overflow:hidden"><tr><td style="padding:22px 28px;border-bottom:1px solid #eceef3"><span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:9px;background:#6556dd;color:#fff;font-weight:bold;margin-right:9px">H</span><strong style="font-size:17px;vertical-align:middle">hosteldesk</strong></td></tr><tr><td style="padding:28px"><p style="margin:0 0 8px;color:#6556dd;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Hostel operations</p><h1 style="font-size:22px;line-height:1.3;margin:0 0 16px">${escapeHtml(title)}</h1>${content}<p style="font-size:12px;line-height:1.6;color:#777f8e;margin:24px 0 0">This is an automated notification from Hostel Desk.</p></td></tr></table><p style="font-size:11px;color:#9aa0ad;margin:15px 0 0">Hostel Desk · Complaint Management</p></td></tr></table></body></html>`;
}

async function deliver(to: string, subject: string, html: string, text: string) {
  const config = getTransporter();
  if (!config) {
    if (!warnedNotConfigured) {
      console.warn("Email notifications are disabled until SMTP_USER and SMTP_APP_PASSWORD are configured.");
      warnedNotConfigured = true;
    }
    return;
  }
  try {
    await config.transporter.sendMail({ from: config.from, to, subject, html, text });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "delivery_error";
    console.error(`Email notification delivery failed (${code}).`);
  }
}

export async function notifyComplaintCreated(complaint: ComplaintEmail) {
  const id = escapeHtml(complaint.id);
  const name = escapeHtml(complaint.studentName);
  const room = escapeHtml(complaint.room || "");
  const category = escapeHtml(complaint.category || "");
  const title = escapeHtml(complaint.title);
  const description = escapeHtml(complaint.description || "");
  const priority = escapeHtml(complaint.priority || "Medium");
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  const jobs: Promise<void>[] = [
    deliver(complaint.studentEmail, `Complaint received · ${complaint.id}`, template("We’ve received your complaint", `<p style="font-size:14px;line-height:1.7;color:#535b6b">Hi ${name}, your request has been recorded and is waiting for the hostel team to review it.</p><div style="background:#f7f6ff;border:1px solid #eceaff;border-radius:10px;padding:15px;margin-top:20px"><p style="margin:0 0 7px;font-size:12px;color:#777f8e">Tracking ID</p><p style="margin:0 0 14px;font-size:18px;font-weight:bold;color:#5142c3">${id}</p><p style="margin:0;font-size:13px;color:#3f4654"><strong>${title}</strong><br/>Room ${room} · ${category}</p></div>`), `Hi ${complaint.studentName}, your complaint ${complaint.id} has been received. Title: ${complaint.title}. Room: ${complaint.room || ""}. Category: ${complaint.category || ""}.`),
  ];
  if (adminEmail) jobs.push(deliver(adminEmail, `New hostel complaint · ${complaint.id}`, template("A new complaint needs review", `<p style="font-size:14px;line-height:1.7;color:#535b6b">A resident submitted a new request.</p><div style="background:#f7f6ff;border:1px solid #eceaff;border-radius:10px;padding:15px;margin-top:20px"><p style="margin:0 0 12px;font-size:18px;font-weight:bold;color:#5142c3">${id}</p><p style="margin:0 0 9px;font-size:13px;color:#3f4654"><strong>${title}</strong></p><p style="margin:0;font-size:12px;line-height:1.7;color:#697181">Resident: ${name} (${escapeHtml(complaint.studentEmail)})<br/>Room: ${room}<br/>Category: ${category} · Priority: ${priority}</p>${description ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#596172">${description}</p>` : ""}</div>`), `New complaint ${complaint.id}: ${complaint.title}. Resident: ${complaint.studentName} (${complaint.studentEmail}), room ${complaint.room || ""}, category ${complaint.category || ""}, priority ${complaint.priority || "Medium"}.`));
  await Promise.allSettled(jobs);
}

export async function notifyComplaintStatus(complaint: ComplaintEmail) {
  const name = escapeHtml(complaint.studentName);
  const title = escapeHtml(complaint.title);
  const id = escapeHtml(complaint.id);
  const status = escapeHtml(complaint.status || "Updated");
  await deliver(complaint.studentEmail, `Complaint update · ${complaint.id}`, template("Your complaint status changed", `<p style="font-size:14px;line-height:1.7;color:#535b6b">Hi ${name}, the hostel team updated your request.</p><div style="background:#f7f6ff;border:1px solid #eceaff;border-radius:10px;padding:15px;margin-top:20px"><p style="margin:0 0 8px;font-size:12px;color:#777f8e">${id}</p><p style="margin:0 0 10px;font-size:15px;font-weight:bold;color:#343a49">${title}</p><span style="display:inline-block;padding:6px 10px;border-radius:20px;background:#ebe9ff;color:#5142c3;font-size:12px;font-weight:bold">${status}</span></div>`), `Hi ${complaint.studentName}, the status of ${complaint.id} (${complaint.title}) changed to ${complaint.status}.`);
}
