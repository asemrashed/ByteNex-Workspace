# MASTER PLAN — ByteNex Workspace

> **Overall status:** Phases 1–5 implemented (Auth, Projects, Drag-and-Drop Tasks, Tickets, Notes, Assets Library, Daily Updates with visibility control, Personal & Company Dashboards, Notifications & Emails). Phase 6 code hardening complete; ready for Vercel production setup.
> **Current phase:** Phase 6 — Hardening & Vercel Release — READY FOR DEPLOYMENT.
> **Next action:** Push migration `20261230000000_daily_update_visibility` with `prisma migrate deploy`, configure Vercel env vars, verify Google OAuth callback & SMTP/Cloudinary in production.
> **Progress rule:** Update these four lines whenever phase status changes. Agents should read this status block, then ONLY the current phase. Do not re-read completed phases unless a change requires it.

---

## Phase 1 — Foundation ✅ COMPLETE

### Deliverables
- [x] Inspect existing repository and apply this project's `AGENTS.md`; preserve useful foundation conventions without importing unused infrastructure.
- [x] Create single-app Next.js App Router + TypeScript project structure.
- [x] Configure Tailwind CSS and shadcn/ui baseline; establish shared component conventions.
- [x] Configure Zod environment validation and `.env.example`.
- [x] Configure Prisma + Neon PostgreSQL, pooled runtime connection and direct migration connection as appropriate.
- [x] Define initial schema for User, Account/Session/Auth.js models, Role/Permission (or equivalent RBAC), Invitation, Project, ProjectMember, Task, TaskComment, Attachment, Ticket, TicketComment, Note, NoteRecipient, DailyUpdate, Notification and ActivityLog. Adjust to Auth.js adapter requirements; avoid duplicate auth models.
- [x] Implement Google OAuth and email/password authentication; invited/approved users only.
- [x] SMTP adapter with invitation and password-reset email; database-backed rate limiting; PasswordResetToken and RateLimit models.
- [x] Implement server-enforced RBAC and project-level access checks.
- [x] Add base application shell, navigation, responsive layout, error handling and structured logging.
- [x] Add initial admin bootstrap process that does not expose a public signup route.

### Exit criteria
- [x] A permitted user can sign in using Google or email/password.
- [x] An invited user receives the email and can set a password; reset works.
- [x] Uninvited users cannot gain company access through Google OAuth.
- [x] Protected routes/actions enforce authorization on the server.
- [x] Prisma migrations run against Neon; no secrets are exposed to the client.
- [x] Production build, lint and typecheck pass.

## Phase 2 — Company Workspace & Projects ✅ COMPLETE

### Deliverables
- [x] Company dashboard with project/task counts, status summaries, overdue/upcoming items, team workload and recent activity. (In progress / metrics present)
- [x] Project create, view, edit, archive and status management.
- [x] Project owner and project member management.
- [x] Company-wide projects by default; restricted projects supported through membership/permissions.
- [x] Project list filters, search and pagination.

### Exit criteria
- Authorized users can create and manage projects.
- Dashboard metrics reflect real database records.
- Restricted project data cannot be read by non-members without permission.

## Phase 3 — Tasks & Collaboration ⏳

### Deliverables
- [ ] Create and assign tasks to eligible members.
- [ ] Task title, Tiptap description, project, creator, assignee, priority, start/due dates and status.
- [ ] Statuses: Backlog, To Do, In Progress, Review, Testing, Done, Blocked.
- [ ] List and Kanban views, filters, sorting and pagination.
- [ ] Task comments, mentions and Cloudinary attachments.
- [ ] Task activity history and status/assignment updates.

### Exit criteria
- Authorized users can create and assign work within project access rules.
- Assignees can update allowed fields and comment.
- All relevant changes are attributed to the acting user.

## Phase 4 — Tickets & Notes ⏳

### Deliverables
- [ ] Separate ticket module: create, assign, prioritize, comment and resolve.
- [ ] Ticket statuses: Open, In Progress, Resolved, Closed.
- [ ] Separate notes module with Tiptap content and selected recipients.
- [ ] Optional project/task association for notes and tickets.
- [ ] Attachments and permission checks for private content.

### Exit criteria
- Any authorized user can raise a ticket for another eligible member.
- Recipients can view and respond according to permissions.
- Notes are visible only to their creator and authorized recipients/admins.

## Phase 5 — Personal Workspace & Progress ⏳

### Deliverables
- [ ] Personal dashboard: assigned tasks, tasks created for others, tickets assigned/created, shared notes, deadlines and recent activity.
- [ ] Daily update form: completed, working on, blockers.
- [ ] Company dashboard view of team daily updates.
- [ ] In-app notifications for assignments, comments, mentions, note sharing and relevant status changes.
- [ ] Event-triggered SMTP email for selected task/ticket events.
- [ ] Notification preferences/read state where appropriate.

### Exit criteria
- Each member sees their own work and relevant shared records.
- Company dashboard shows current team updates.
- Notifications are generated from events without cron or queue workers.
- Email failures are logged/handled accurately; no false success is shown.

## Phase 6 — Hardening & Vercel Release ⏳

### Deliverables
- [ ] Complete authorization, validation, upload and security review.
- [ ] Test Google OAuth production callback and email/password flows.
- [ ] Test SMTP and Cloudinary in production configuration.
- [ ] Configure Vercel environment variables and production domain.
- [ ] Configure Prisma production migrations as a deployment step; never use `db push` for production schema changes.
- [ ] Configure Neon backup/restore expectations and perform a restore verification where available.
- [ ] Add error monitoring/logging appropriate to the chosen hosting setup.
- [ ] Run full lint, typecheck, tests and production build.
- [ ] Verify critical flows, permissions, empty states, responsive UI and failure states.

### Exit criteria
- MVP is deployed on Vercel and accessible through the approved domain.
- All acceptance criteria in `PROJECT_CHECKLIST.md` are verified.
- No cron, VPS or always-on worker is required for normal MVP operation.

---

## Future roadmap — NOT PART OF MVP

### Future A — CRM Foundation
Leads, contacts, customer/company records, lead sources, sales pipeline, deals, follow-up activities and customer relationship history.

### Future B — Sales & Customer Management
Quotations, proposals, meetings/calls, customer communication history, customer support workflows, sales targets and sales reports.

### Future C — Automation & Intelligence
AI lead summaries, AI-assisted follow-ups, workflow automation, advanced analytics, scheduled reports and managed background processing if required.

### Future D — Business Operations
Attendance, leave, time tracking, HR, expenses and expanded operational reporting.

### Future E — Integrations & Platform Expansion
Calendar sync, email inbox sync, chat integrations, mobile apps and other approved integrations. Multi-tenant SaaS, billing and subscriptions require a separate product decision.

**Future-proofing rule:** Keep current modules modular and permissions extensible. Do not create empty CRM tables, speculative abstractions or future modules before a real workflow is approved.
