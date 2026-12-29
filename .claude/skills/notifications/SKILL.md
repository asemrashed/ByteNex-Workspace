---
name: notifications
description: Use when implementing ByteNex Workspace in-app or SMTP email notifications.
---

# Notifications — ByteNex Workspace MVP

## MVP constraints
- No cron, scheduled functions, background queue, Redis worker or always-on process.
- Notifications are event-triggered by user actions (assignment, comment, mention, note sharing, ticket changes, invitation, password reset).
- Do not implement scheduled daily digests, recurring reminders or cron-based overdue scans in MVP.
- Overdue/upcoming task information is calculated at read time from due dates.

## In-app notifications
- Create a notification record as part of the triggering operation/transaction where practical.
- Store recipient, event type, resource reference, read state and timestamps.
- Authorize access to the referenced resource whenever a notification is opened; notification existence must not bypass resource permissions.
- Deduplicate repeated logical events where applicable.

## SMTP email
- Use an `EmailProvider` interface and an SMTP adapter. Call sites must not import SMTP vendor details directly.
- SMTP is used for invitations, password reset and selected event-triggered notices.
- Validate SMTP configuration at startup when email is enabled; disabled email must be explicit, never reported as sent.
- Do not make the core task/ticket operation appear successful if a required email (such as password reset/invitation delivery) fails. For best-effort notices, persist/log failure and show accurate delivery state where useful.
- Keep templates in versioned code with typed variables. Escape user-provided values in HTML emails.
- Do not block a request for long-running email work. Use bounded provider calls and handle timeouts; if reliable retries/volume later require a queue, propose a managed service as a future infrastructure change, not a self-hosted worker.
- Rate-limit user-triggered invitation/reset sends per account and IP.
- Never log passwords, reset tokens, full sensitive message bodies or SMTP credentials.

## Future only
Scheduled digests, recurring notifications, reminder schedules and queued delivery are outside MVP. Add a managed scheduler/job service only after an approved feature requires it; do not introduce Vercel Cron as an implicit dependency.
