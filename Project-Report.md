# HOSTEL COMPLAINT MANAGEMENT SYSTEM

## Project Report

**Submitted by:** ____________________  
**Roll number:** ____________________  
**Course / Branch:** ____________________  
**College:** ____________________  
**Project period:** 4–8 weeks  
**Guide / Faculty:** ____________________

---

## Table of Contents

- [Abstract](#abstract)
- [1. Introduction](#1-introduction)
- [2. Problem Statement](#2-problem-statement)
- [3. Objectives](#3-objectives)
- [4. Scope](#4-scope)
- [5. Existing and Proposed System](#5-existing-and-proposed-system)
- [6. Requirements](#6-requirements)
  - [Hardware](#hardware)
  - [Software](#software)
- [7. Technology Stack](#7-technology-stack)
- [8. System Design](#8-system-design)
  - [Modules](#modules)
  - [Database Tables](#database-tables)
  - [Workflow](#workflow)
- [9. API Design](#9-api-design)
- [10. Security Considerations](#10-security-considerations)
- [11. Setup and User Guide](#11-setup-and-user-guide)
- [12. Testing Plan and Verification](#12-testing-plan-and-verification)
  - [Checks Run During Development](#checks-run-during-development)
- [13. Limitations](#13-limitations)
- [14. Future Enhancements](#14-future-enhancements)
- [15. Conclusion](#15-conclusion)
- [References](#references)

> This Markdown contents list links directly to each section. Add printed page numbers after the report is placed in the college's required Word/PDF format.

---

## Abstract

The Hostel Complaint Management System is a web application for recording and tracking hostel maintenance requests. Students can create accounts, submit complaints, and follow their status. Hostel administrators have a separate login and can review requests, search and filter records, and update statuses. The application uses Next.js App Router and server-side API route handlers, MySQL for persistent shared storage, and bcrypt-hashed passwords. Database-backed sessions are delivered in HttpOnly cookies. This report describes the academic prototype, its requirements, architecture, API, and testing plan.

## 1. Introduction

Hostels receive recurring requests about plumbing, electrical equipment, cleaning, furniture, internet access, and other facilities. Verbal or paper-based handling makes follow-up and reporting difficult. This project gives residents and staff a shared system in which each request has a tracking ID and an explicit status.

## 2. Problem Statement

Informal complaint handling can result in missed requests, duplicate follow-ups, and poor visibility into open work. The proposed system records each complaint in MySQL, restricts students to their own complaints, and gives administrators tools to review and resolve requests.

## 3. Objectives

- Provide student registration and separate student/admin sign-in.
- Allow authenticated residents to create and track complaints.
- Give administrators a searchable complaint list and status controls.
- Store complaints and revocable login sessions in a MySQL database.
- Validate requests and enforce authorization in server-side APIs.

## 4. Scope

The app supports student registration, admin account setup, login/logout, complaint submission, tracking, status updates, filters, summary counts, and email notifications. New complaints trigger a student receipt and an admin alert; status changes notify the student. Email delivery needs Gmail SMTP configuration. The system does not include email verification, attachments, multi-campus routing, or password reset.

## 5. Existing and Proposed System

| Existing approach | Proposed application |
| --- | --- |
| Complaints recorded verbally or on paper | Structured online complaint records |
| Students ask staff for progress | Students can track their own requests by ID |
| Anyone may see the register | Student ownership checks and admin authorization protect API data |
| Data is difficult to summarize | Dashboard summarizes complaint counts and categories |

## 6. Requirements

### Hardware

- Computer or server with internet access to the configured MySQL service
- 4 GB RAM recommended for local development

### Software

- Node.js 20.9 or later and pnpm/npm
- MySQL-compatible database
- Modern web browser

## 7. Technology Stack

- **Next.js App Router / React:** user interface and route handlers
- **TypeScript:** application type checking
- **MySQL:** users, sessions, and complaint records
- **mysql2:** connection pool and parameterized database queries
- **bcryptjs:** password hashing
- **Zod:** server-side payload validation
- **Nodemailer / Gmail SMTP:** complaint receipt, admin alert, and status-update email
- **CSS:** responsive light interface inspired by Notion and Vercel

## 8. System Design

### Modules

1. **Authentication:** student registration, student/admin login, logout, session verification.
2. **Complaint services:** create, list, retrieve, search, filter, and status update.
3. **Authorization:** students only access their own complaint records; only admins may update statuses or view the admin summary.
4. **Admin dashboard:** status totals, category distribution, recent complaints, and record details.
5. **Database layer:** pooled MySQL access and idempotent table creation.
6. **Email notifications:** student confirmation, admin new-request alert, and student status update through Gmail SMTP.

### Database tables

- **users:** name, unique email, bcrypt password hash, role, creation time.
- **auth_sessions:** SHA-256 token hash, user relation, expiry time.
- **complaints:** tracking ID, owner, room, category, title, description, priority, status, timestamps.

### Workflow

Student registers or signs in → server validates credentials → password hash is checked → a random session token is stored as a hash in MySQL and set in an HttpOnly cookie → student submits a request → API validates and stores the complaint → administrator reviews and updates status → student tracks the request.

## 9. API Design

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register student |
| POST | `/api/auth/login` | Public | Student/admin login |
| POST | `/api/auth/logout` | Signed in | Revoke session |
| GET | `/api/auth/me` | Public | Return current session identity |
| GET / POST | `/api/complaints` | Signed in | List permitted records / create complaint |
| GET | `/api/complaints/:id` | Owner or admin | Retrieve tracking record |
| PATCH | `/api/complaints/:id` | Admin | Update status |
| GET | `/api/admin/summary` | Admin | Counts and category totals |
| GET | `/api/health` | Public | Check database connectivity |

Complaint emails are triggered by the existing complaint APIs after the database write succeeds; no SMTP credentials are returned by an API.

## 10. Security Considerations

Database and Gmail SMTP credentials are read from `.env.local` and excluded from version control. Gmail uses an App Password; the normal account password must not be stored in the project. Passwords are hashed with bcrypt and never returned by APIs. SQL statements use placeholders. Session cookies are HttpOnly and SameSite=Lax and become Secure in production. A role guard protects administrator endpoints, while ownership checks protect student complaint records. Production deployment should use HTTPS and apply rate limiting, database network allowlisting, backups, and password rotation.

## 11. Setup and User Guide

1. Copy `.env.example` to `.env.local` and configure MySQL connection values.
2. Install dependencies with `pnpm install` or `npm install`.
3. Run `pnpm db:admin` or `npm run db:admin` and create the first administrator.
4. For email alerts, turn on Google 2-Step Verification, create an App Password, and set `SMTP_APP_PASSWORD` in `.env.local`. Set `ADMIN_NOTIFICATION_EMAIL` to the administrator inbox.
5. Run `pnpm dev` or `npm run dev` and open `http://localhost:3000`.
6. Students create an account from the sign-in page. Administrators select the Admin sign-in tab.
7. Submit requests from **New complaint**, review them from **All complaints**, and use the ID on **Track a complaint**.

## 12. Testing Plan and Verification

| Test case | Expected result |
| --- | --- |
| Invalid or missing database configuration | Health endpoint returns 503 without exposing credentials |
| Student registration with valid data | Student is stored with a bcrypt hash and signed-in session |
| Duplicate email registration | API returns 409 and does not create a duplicate account |
| Login with wrong password or selected role | API returns 401 with a generic message |
| Student lists complaints | Only that student's rows are returned |
| Student requests another user's complaint | API returns 403 |
| Unauthenticated request to complaint API | API returns 401 |
| Student attempts status update | API returns 403 |
| Admin updates a valid complaint | Status and updated timestamp change in MySQL |
| Complaint submitted with SMTP configured | Student receives a receipt and admin inbox receives a new-request alert |
| Admin changes complaint status with SMTP configured | Student receives the status update email |
| SMTP is not configured or email delivery fails | Complaint/status remains saved; app logs delivery failure without returning SMTP secrets |
| Unknown tracking ID | API returns 404 |
| Logout | Database session is revoked and cookie is cleared |

### Checks Run During Development

- `pnpm lint` — passed.
- `pnpm exec tsc --noEmit` — passed.
- `pnpm build` — passed with Next.js 16.5.0.
- Lint, TypeScript, and production build checks passed after the email notification code was added.
- Live MySQL authentication flows and actual SMTP delivery require working database credentials and a Gmail App Password; they are not verified by a successful build alone.

## 13. Limitations

- Remote MySQL must allow connections from the developer/deployment network.
- The first administrator is provisioned manually in the local terminal.
- There is no password reset, email verification, attachment support, or SMS notification.
- Public deployment requires operational measures such as HTTPS, backups, rate limiting, and monitoring.

## 14. Future Enhancements

- Email verification, SMS notifications, and password recovery.
- Attachments, work assignment, comments, and a full audit trail.
- Pagination, exports, building/hostel management, and response-time analytics.
- Automated schema migrations and scheduled database backups.

## 15. Conclusion

The application implements the main hostel complaint lifecycle with separate student and administrator roles, MySQL persistence, and protected APIs. The Next.js structure makes the interface and server routes part of one project, while database-backed sessions allow login revocation. The system is suitable as an academic prototype after the configured MySQL connection and local build have been verified.

## References

- Next.js App Router documentation: https://nextjs.org/docs/app
- MySQL Reference Manual: https://dev.mysql.com/doc/refman/8.4/en/
- MDN Web Docs: https://developer.mozilla.org/

---

**Student signature:** ____________________  
**Guide signature:** ____________________  
**Date:** ____________________
