# AGENTS.md — ByteNex Workspace (shared by Claude Code and Antigravity)

Also read `GLOBAL.md`. **This file wins wherever `GLOBAL.md`, a skill or an agent file conflicts with it.** Read this file first for project-specific decisions. For each session, read only the status pointer at the top of `MASTER_PLAN.md`, then the current phase.

## What this project is
ByteNex Workspace is a private, single-company internal operations and project-management platform for ByteNex. The MVP manages team accounts, projects, tasks, tickets, notes, progress updates and notifications. The long-term direction is to expand it into a CRM with leads, contacts, companies, deals, sales pipelines and customer support. Build the MVP cleanly without implementing CRM modules now.

## Layout
**Single-app Next.js application** — one deployable web app on Vercel; no separate Express API. Use Next.js App Router, Server Components, Server Actions and Route Handlers where appropriate.

## Requirements Intake — confirmed
- Users: invited/approved internal company members only; no public registration.
- Roles: Super Admin, Co-founder, Member. Use granular server-enforced permissions; do not assume all co-founders have identical administrative privileges.
- Authentication: Google OAuth AND email/password login. Google OAuth must not create unrestricted accounts; users must be invited/approved. Link accounts only through verified email/provider identity rules.
- Database: PostgreSQL on Neon, Prisma ORM. Use pooled `DATABASE_URL` at runtime and `DIRECT_URL` for migrations if required by the selected Neon/Prisma configuration.
- Hosting: Vercel. No VPS, always-on server, Redis, queue worker or cron dependency in MVP.
- Email: SMTP for invitations, password reset and event-triggered notices. Credentials supplied by project owner.
- Storage: Cloudinary for MVP attachments, behind a storage adapter.
- Editor: Tiptap for task descriptions, ticket details and notes. Sanitize accepted/rendered HTML; never trust editor output.
- Payments: not required for this internal platform.
- Background jobs / scheduled tasks: OFF in MVP. No scheduled reports, recurring tasks or cron-based reminders.
- Notifications: in-app plus event-triggered email from user actions. Record failures; do not claim delivery when SMTP fails. Avoid long-running work in request handlers.
- Audit/activity history: ON for important business actions (create, assign, status changes, comments, permissions, archive/delete).
- Device limits: not required.
- Project visibility: company-wide by default, with support for private/restricted projects through membership and permissions.
- Notes and tickets: separate modules.
- Future CRM: architecture should allow future CRM domains, but do not create unused CRM tables or implement CRM workflows in MVP.

## Stack
- Next.js App Router, TypeScript, PostgreSQL, Neon, Prisma.
- Auth.js (or current compatible Auth.js setup) for Google OAuth and credentials login; verify current library/version APIs before implementation.
- Tailwind CSS, shadcn/ui, Tiptap, Zod, TanStack Query where client-side server-state caching is useful.
- SMTP mail adapter; Cloudinary storage adapter.
- Deploy on Vercel. Use Vercel environment variables and platform deployment; do not add VPS/PM2/Nginx instructions.

## Project-specific rules
- Keep this a single-company application in MVP; do not add multi-tenancy or tenant billing.
- Company dashboard is the default landing view. Every user also has a personal dashboard.
- Any authorized member may create a task and assign it to another eligible project member. Enforce project membership and permissions server-side.
- Any authorized member may create a ticket for another member. Notes can be shared with selected users and optionally linked to a project/task.
- Task statuses: Backlog, To Do, In Progress, Review, Testing, Done, Blocked. Project statuses: Planning, Active, On Hold, Completed, Cancelled. Ticket statuses: Open, In Progress, Resolved, Closed.
- Store timestamps in UTC; display in `Asia/Dhaka` by default. Store due dates with clearly defined date/time semantics; do not infer timezone from browser alone.
- Overdue/upcoming counts are calculated from stored due dates at read time. No scheduled overdue scanner.
- Notifications are created in the same logical transaction as the triggering action where practical. Email sending is event-triggered and must not make core task/ticket writes appear successful if required delivery failed; define best-effort vs required delivery per event.
- Use pagination for lists, indexes for common filters, transactions for multi-record writes, DTOs for client responses, and server-only modules for Prisma/secrets.
- Uploads: validate size, MIME and file content server-side; use opaque keys; authorize private attachment access; never expose Cloudinary API secret.
- Do not store secrets in the repository. Keep `.env.example` current. Never expose secrets through `NEXT_PUBLIC_`.
- No cron, scheduled functions, background queues, Redis, SMS, payments, chat, attendance, payroll, time tracking or mobile app in MVP.

## MVP modules
1. Authentication and user administration.
2. Company dashboard and project management.
3. Task management (assignment, status, priority, dates, comments, attachments).
4. Separate tickets and notes modules.
5. Personal dashboard.
6. Daily progress updates.
7. In-app notifications, event-triggered email and activity history.

## Future roadmap — explicitly out of MVP
- CRM foundation: leads, contacts, customer/company accounts, lead sources, sales pipeline, deals and follow-up activities.
- Sales/customer management: quotations, proposals, meeting/call records, customer interaction history, customer support workflows and sales reports.
- Automation/intelligence: AI summaries, AI-assisted follow-ups, workflow automation, advanced analytics and scheduled reports (only with a suitable managed scheduler/job service if needed).
- Business operations: attendance, leave, time tracking, HR and expenses.
- Integrations: calendar sync, email inbox sync, chat integrations and mobile apps.
- Multi-tenant SaaS, subscriptions and payments are not part of the current single-company roadmap unless separately approved.

## Required environment configuration
See `.env.example`. Expected values include `DATABASE_URL`, `DIRECT_URL` (when needed), `AUTH_SECRET`, `AUTH_URL`/`NEXTAUTH_URL` as required by the chosen Auth.js version, Google OAuth client ID/secret, SMTP host/port/user/password/from address, Cloudinary cloud name/API key/API secret, and public app URL. Validate with Zod. Keep provider-specific names consistent with the implementation and update `.env.example` when they change.

## Skills to load when relevant
- Authentication/permissions → `.claude/skills/auth-rbac-matrix/SKILL.md`
- Database/schema → `.claude/skills/db-schema/SKILL.md`
- Environment → `.claude/skills/env/SKILL.md`
- Email/notifications → `.claude/skills/notifications/SKILL.md`
- Storage/uploads → `.claude/skills/storage/SKILL.md`
- Deployment → `.claude/skills/deployment/SKILL.md`
- Architecture, security, reliability, UI and testing skills as needed.

## Agents
Use the existing universal agents only when relevant. Do not launch multiple agents for simple changes. Before implementing a new page, inspect the component registry and existing UI.

## Project overrides for generic guidance
- Single app: `/packages/ui` means `src/components/ui`; `/packages/shared-types` means `src/shared`; `/apps/*` means this app.
- No Express, Helmet, Redis, job queue, PWA or payments. Use Next.js handlers/actions, security headers in Next config, and server-side auth checks in each handler/action.
- No `/ready` Redis check, SIGTERM handling or container steps; Vercel manages the runtime.

## Decisions
- Email: the SMTP adapter, invitations and password reset are built in Phase 1.
- Rate limiting: stored in PostgreSQL through Prisma (never in memory), for login, invitation and reset.
- Uploads: signed direct-to-Cloudinary with authenticated delivery, 10 MB per file. After upload the server verifies size, type and content before saving the attachment record, and deletes rejected files.
- First Super Admin: a one-time, idempotent seed script reads `INITIAL_SUPER_ADMIN_EMAIL`, creates that account without a password and sends a set-password link.

## Tool notes
- UI References: inspect `ref/` for visual guidelines (Nozti CRM mockups). Map `dashbaord.webp` to dashboards, `project.webp` to project lists, `Tasks.webp` to task boards/lists, and `schedule.webp` to timelines/daily updates. Adapt layout/colors; do not copy CRM-specific modules.
- Skills: edit in `.claude/skills/`, then run `node scripts/sync-skills.mjs` to refresh `.agents/skills/` (Antigravity).
- Agent roles live in `.claude/agents/`. If your tool does not load them as subagents, read the relevant file and follow it as a checklist.
