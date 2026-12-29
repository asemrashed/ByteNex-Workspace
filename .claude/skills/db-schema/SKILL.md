---
name: db-schema
description: Use when changing ByteNex Workspace Prisma models, relations, indexes or migrations.
---

# ByteNex Workspace — Database Schema Index

The source of truth is `prisma/schema.prisma`; maintain `docs/erd.md` when the schema becomes non-trivial.

## MVP domains
- Identity/access: User, Auth.js Account/Session/VerificationToken models as required by selected adapter, Role/Permission or equivalent, Invitation, PasswordResetToken, RateLimit.
- Projects: Project, ProjectMember.
- Work: Task, TaskComment, Attachment.
- Internal requests: Ticket, TicketComment.
- Knowledge: Note, NoteRecipient.
- Progress: DailyUpdate.
- System: Notification, ActivityLog.

## Conventions
- Do not duplicate Auth.js adapter models; follow the selected adapter's exact schema contract.
- Index foreign keys and common filters (project, assignee, status, due date, recipient, createdAt).
- Every business record should have appropriate createdAt/updatedAt and creator/updater attribution where useful.
- Use soft deletion/archive where history and auditability matter; define hard-delete behavior deliberately.
- Use transactions for multi-record operations.
- Store timestamps in UTC; display using `Asia/Dhaka` by default.
- Store attachment provider/key metadata, not secrets. Keep access control separate from the storage URL.
- Keep notes and tickets separate because their workflows and permissions differ.
- No CRM tables in MVP. Future CRM domains (Lead, Contact, Customer/Company, Deal, Pipeline, SalesActivity) are added only when their workflows are approved.
