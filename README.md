# Hostel Desk

Hostel Desk is a role-based hostel complaint management application. Students can submit maintenance requests and follow their progress; administrators can review requests, search and filter the complaint list, and update request status. The project is built with Next.js App Router, React, TypeScript and MySQL.

## Contents

- [Features](#features)
- [Roles and access](#roles-and-access)
- [Technology](#technology)
- [Requirements](#requirements)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Administrator setup](#administrator-setup)
- [Database](#database)
- [API reference](#api-reference)
- [Email notifications](#email-notifications)
- [Project structure](#project-structure)
- [Checks](#checks)
- [Security and deployment](#security-and-deployment)
- [Known limitations](#known-limitations)

## Features

### Student experience

- Create a student account and sign in or out.
- Submit a complaint with room number, category, title, description and priority.
- Receive a unique complaint tracking ID after submission.
- View a dashboard with personal complaint counts and recent activity.
- Search and filter personal complaints, open complaint details, and track a request by ID.
- Receive a submission receipt and status update by email when SMTP is configured.

### Administrator experience

- Use the separate Admin sign-in mode. Admin accounts are created from the local command line and cannot be created by public student registration.
- View the complaint queue and resident details; search by complaint ID, resident, room or title.
- Filter complaints by status and category and view complaint details.
- Update a complaint to Pending, In Progress, Resolved or Rejected.
- Review status counts and category distribution on the admin dashboard.
- Receive an email alert when a new complaint is submitted, if SMTP is configured.

### Complaint fields

- Categories: Plumbing, Electrical, Cleaning, Furniture, Internet and Other.
- Priorities: Low, Medium and High. New requests default to Medium.
- Statuses: Pending, In Progress, Resolved and Rejected. New requests begin as Pending.
- Room: 1-20 characters; title: 4-90 characters; description: 8-1200 characters.

The interface uses a responsive light layout. It includes an overview/dashboard, complaint list, new complaint form, tracking view and complaint detail dialog. Font files are requested through `next/font/google` (Inter and Manrope), so the first build may need network access to fetch them if they are not cached.

## Roles and access

| Capability | Student | Administrator | Signed out |
| --- | --- | --- | --- |
| Register as a student | Yes | No | Yes |
| Sign in | Yes | Yes | Yes |
| Create a complaint | Yes | Yes (as the signed-in account) | No |
| List complaints | Own complaints | All complaints | No |
| View a complaint by tracking ID | Own complaint only | Any complaint | No |
| Change complaint status | No | Yes | No |
| View admin summary | No | Yes | No |

Student authorization is enforced by the API, not only by hiding UI controls. A student receives 403 when requesting another student's complaint. Admin-only routes require a valid admin session.

## Technology

- Next.js 16 App Router and React 19
- TypeScript
- MySQL with `mysql2/promise`
- `bcryptjs` for password hashing
- Zod for API input validation
- Nodemailer for SMTP email delivery
- CSS modules/global styles for the responsive interface

## Requirements

- Node.js 20.9 or later
- npm or pnpm
- A MySQL database and credentials that can connect from the computer or server running this application
- A modern browser
- Optional: a Gmail App Password for outbound notifications

## Local setup

1. Open PowerShell in the project folder.
2. Create a local environment file:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Edit `.env.local` and replace the database placeholders with the values from your MySQL provider. Do not commit or share this file.
4. Install dependencies:

   ```powershell
   npm.cmd install
   ```

   With pnpm, use `corepack pnpm install` instead.
5. Create an administrator (see [Administrator setup](#administrator-setup)).
6. Start the development server:

   ```powershell
   npm.cmd run dev
   ```

   Open `http://localhost:3000` in a browser. In PowerShell, `npm.cmd` avoids the PowerShell script-execution-policy error that can occur with `npm.ps1`.

For an optimized local build, run:

```powershell
npm.cmd run lint
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd start
```

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DB_HOST` | Yes | MySQL hostname, such as the database host from your provider. |
| `DB_PORT` | No | MySQL port; defaults to `3306`. |
| `DB_NAME` | Yes | Database name. |
| `DB_USER` | Yes | Database username. |
| `DB_PASSWORD` | Yes | Database password. In Next.js environment files, escape literal dollar signs as `\$`. |
| `DB_SSL` | No | Set to `true` if the database provider requires TLS; otherwise `false`. |
| `SMTP_HOST` | No | SMTP host; defaults to `smtp.gmail.com`. |
| `SMTP_PORT` | No | SMTP port; defaults to `587`. Port 587 uses TLS. |
| `SMTP_USER` | For email | Gmail address used as the sender. |
| `SMTP_APP_PASSWORD` | For email | Google App Password. Do not use the normal Gmail account password. |
| `MAIL_FROM_NAME` | No | Sender display name; defaults to `Hostel Desk`. |
| `ADMIN_NOTIFICATION_EMAIL` | For admin alerts | Inbox that receives new-complaint alerts. |

`.env.local` is ignored by Git. `.env.example` contains placeholders and is safe to commit. Keep live credentials out of source files, screenshots, issue reports and chat messages.

## Administrator setup

After filling in the database settings, run:

```powershell
npm.cmd run db:admin
```

The script asks for the administrator's display name, email and password in the terminal. It requires a valid email and a password of 12-72 characters, then hashes the password with bcrypt before storing it. If the email already exists, the script asks for the exact confirmation `YES` before promoting/resetting that account; existing sessions are revoked. Public registration always creates the `student` role.

## Database

The application creates its tables on the first database-backed API request using `CREATE TABLE IF NOT EXISTS` statements. The tables are:

| Table | Main data |
| --- | --- |
| `users` | Name, unique email, bcrypt password hash, role (`student` or `admin`) and creation time. |
| `auth_sessions` | SHA-256 session-token hash, user foreign key, expiry and creation time. |
| `complaints` | Unique tracking ID, owner, room, category, title, description, priority, status and timestamps. |

The database layer uses a connection pool and parameterized SQL. Complaint rows reference their user with a restrictive foreign key; sessions are deleted when their user is deleted. The schema setup is additive and is not a versioned migration system.

## API reference

All API handlers run on the Node.js runtime. JSON errors use an `{ "error": "..." }` response shape unless otherwise noted.

| Method | Endpoint | Access | Behaviour |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Accepts `name`, `email`, `password`; creates a student and session. Name 2-80 chars, password 10-72 chars. Duplicate email returns 409. |
| `POST` | `/api/auth/login` | Public | Accepts `email`, `password`, `role` (`student` or `admin`). Invalid credentials/role return 401. Successful login sets the session cookie. |
| `POST` | `/api/auth/logout` | Public-safe / current session | Revokes the current DB session if present and clears the cookie. Returns `{ "ok": true }`. |
| `GET` | `/api/auth/me` | Public | Returns `{ "user": null }` if signed out, otherwise the signed-in user's ID, name, email and role. |
| `GET` | `/api/complaints` | Student or admin | Students see their own rows; admins see all. Optional query parameters: `q`, `status`, `category`. Returns up to the latest 200 records. |
| `POST` | `/api/complaints` | Signed in | Accepts `room`, `category`, `title`, `description`, and optional `priority`. Creates a Pending request and returns its tracking ID. Triggers configured email notifications. |
| `GET` | `/api/complaints/:id` | Owner or admin | Looks up a complaint by tracking ID. Returns 404 if missing, 403 if a student does not own it. |
| `PATCH` | `/api/complaints/:id` | Admin | Accepts `{ "status": "Pending" }` (or another supported status), updates the complaint and attempts to email its owner. |
| `GET` | `/api/admin/summary` | Admin | Returns complaint counts grouped by status and totals grouped by category. |
| `GET` | `/api/health` | Public | Checks MySQL/schema connectivity. Returns `{ "ok": true, "database": "connected" }` or a 503 unavailable result. |

Example complaint request body:

```json
{
  "room": "B-204",
  "category": "Plumbing",
  "title": "Leaking bathroom tap",
  "description": "The tap has been leaking since this morning.",
  "priority": "Medium"
}
```

## Email notifications

Configure Gmail SMTP in `.env.local` to enable three events:

1. After complaint creation, send a receipt and tracking ID to the student.
2. After complaint creation, send a new-request alert to `ADMIN_NOTIFICATION_EMAIL`.
3. After an administrator changes a complaint status, notify the student.

For Gmail, enable 2-Step Verification and create a Google App Password. Put that App Password in `SMTP_APP_PASSWORD`; never use the regular Gmail password. If SMTP is missing or delivery fails, the complaint or status update stays saved. Email is best-effort and the current API does not return a delivery receipt.

## Project structure

```text
app/
  api/
    admin/summary/route.ts       Admin dashboard counts
    auth/                        Register, login, logout, current session
    complaints/                  List/create and per-ID read/update
    health/                      Database health check
  layout.tsx                     App metadata and font setup
  page.tsx                       Application entry page
components/
  hostel-desk.tsx                Student/admin application interface
lib/
  api.ts                         Shared API authorization helpers
  auth.ts                        DB-backed sessions and cookie handling
  db.ts                          MySQL pool and schema creation
  mailer.ts                      Email templates and delivery
scripts/
  create-admin.mjs               Local administrator provisioning
.env.example                     Safe configuration template
Project-Report.md                Academic report source draft
```

## Checks

The project was checked with:

- `npm.cmd run lint` — passed.
- `npx.cmd tsc --noEmit` — passed.
- `npm.cmd run build` — passed with Next.js 16.5.0.

These checks validate code quality, types and production compilation. They do not by themselves prove that a remote MySQL server accepts the current credentials or that Gmail delivers mail. Verify those integrations in the target environment using `/api/health`, a test account and a test SMTP event.

## Security and deployment

- Never commit `.env.local`, database passwords, Gmail App Passwords or session cookies.
- If a secret has ever been shared or committed, rotate it in the provider console and update the local environment file.
- Allow the actual server's outbound IP in the database provider's access list. Localhost and deployment servers may use different addresses; IPv4/IPv6 can also differ.
- Deploy behind HTTPS so production cookies are secure.
- Use separate least-privilege database credentials where supported, enable database TLS when required, and maintain backups.
- Before public or production use, add rate limiting, monitoring, backup/restore procedures and operational secret rotation.

### Deploying on Vercel

The MySQL pool is created on the first database-backed request, rather than when Next.js imports the API route modules. This allows the production build to complete without database secrets being present at build time. The database variables are still required when the deployed application handles database-backed requests.

In the Vercel project, open **Settings → Environment Variables** and add the following for each environment you deploy (Production, Preview and/or Development):

```text
DB_HOST
DB_PORT       (optional; defaults to 3306)
DB_NAME
DB_USER
DB_PASSWORD
DB_SSL        (set to true if the MySQL provider requires TLS)
```

Add `SMTP_USER`, `SMTP_APP_PASSWORD`, and `ADMIN_NOTIFICATION_EMAIL` as well if email notifications are required. After saving variables, redeploy so the deployment receives them. Confirm that the MySQL provider allows connections from the deployment environment. If variables are absent or the database is unreachable, `/api/health` returns HTTP 503 and database-backed features cannot operate even though the frontend build succeeds.

## Known limitations

The current project has no email verification, password reset, file attachments, SMS, staff assignment, comments, status audit-history table, data export, or pagination beyond the latest 200 complaint rows. These are possible future extensions.
