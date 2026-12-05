# Hostel Desk

Hostel complaint management app built with **Next.js App Router**, TypeScript, and MySQL. It provides a student account flow, a separately selected admin login, server-side APIs, and role/ownership checks.

## Requirements

- Node.js 20.9 or later
- pnpm (or npm)
- A MySQL database that accepts connections from the machine running the app

## Setup

1. `.env.local` contains the connection values supplied for this project. Review them locally; never commit or share this file. On another machine, copy `.env.example` to `.env.local` and fill in its values. In Next.js env files, escape literal dollar signs in passwords as `\$`.
2. Install packages with `pnpm install` (or `npm install`).
3. Create the first administrator using `pnpm db:admin` (or `npm run db:admin`). If that email already exists as a student, the script asks you to type `YES` to promote it and reset its password. The password is entered in the local terminal and stored as a bcrypt hash; existing sessions are revoked.
4. Start the app with `pnpm dev` (or `npm run dev`) and open `http://localhost:3000`.
5. Students can register from the sign-in screen. Admins select **Admin** and use the account created in step 3.

On the first successful API request, the app creates the `users`, `auth_sessions`, and `complaints` tables using additive `CREATE TABLE IF NOT EXISTS` statements. The health check is `GET /api/health`.

## Email notifications

The app sends a receipt to the student and a new-request alert to the admin when a complaint is submitted. When an admin changes a complaint status, the student receives an update. Notifications use Gmail SMTP (`smtp.gmail.com`, port `587` with TLS). Set `SMTP_APP_PASSWORD` in `.env.local` to a Google App Password; do not put your normal Gmail password in the project or chat. Google requires 2-Step Verification before an App Password can be created. The app uses `ADMIN_NOTIFICATION_EMAIL` as the admin inbox and `SMTP_USER` as the sender. Email delivery failures are logged but do not undo a saved complaint or status change.

## API

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create a student account and session |
| POST | `/api/auth/login` | Public | Sign in as student or admin |
| POST | `/api/auth/logout` | Session | Revoke current database session |
| GET | `/api/auth/me` | Public | Return current user or `null` |
| GET | `/api/complaints` | Student/Admin | Students see their own; admins see all. Supports `q`, `status`, `category` filters. |
| POST | `/api/complaints` | Student/Admin | Create a complaint for the signed-in user |
| GET | `/api/complaints/:id` | Owner/Admin | Read a complaint by tracking ID |
| PATCH | `/api/complaints/:id` | Admin | Update complaint status |
| GET | `/api/admin/summary` | Admin | Complaint counts and category distribution |
| GET | `/api/health` | Public | Check app-to-MySQL connectivity and schema |

All mutations validate input on the server and use parameterized SQL. Passwords are bcrypt-hashed. Session tokens are random, stored as SHA-256 hashes in MySQL, and sent in HttpOnly, SameSite=Lax cookies. Admin creation is not available through public registration.

## Data and deployment notes

- `.env.local` is excluded by `.gitignore`; environment values are server-only.
- Allowlist the deployment machine's IP in the database host panel if remote MySQL connections are restricted.
- Use `DB_SSL=true` if the provider requires TLS.
- Before public deployment, serve only over HTTPS, rotate the database password if it has been exposed, and add rate limiting / email verification according to the college's needs.
- The original standalone demo has been replaced by the Next.js app; `styles.css` retains its responsive visual system.
