# PROJECT_CHECKLIST — ByteNex Workspace

Run at the end of each phase. Tick ONLY what was actually verified. Remove checks that do not apply, and add phase-specific checks where needed.

## Foundation & configuration
- [x] `.env.example` matches the Zod environment schema.
- [x] App fails clearly when required environment variables are missing/invalid.
- [x] No secrets appear in client bundles, logs or committed files.
- [x] Prisma migrations apply successfully to the Neon development database.
- [x] Google OAuth and email/password authentication both work.
- [x] Uninvited Google accounts cannot access company data.

## Authorization & privacy
- [x] Every route, Server Action and data access path has an explicit access policy.
- [x] Unauthenticated requests are rejected.
- [x] Wrong-role and non-member access is rejected server-side.
- [x] Users cannot access another user's private notes or unauthorized attachments.
- [x] Client-side permission checks are treated as UX only; server checks are authoritative.

## Data & reliability
- [x] Multi-record writes use transactions where appropriate.
- [x] Important actions write an ActivityLog entry.
- [x] Lists are paginated and common filters are indexed.
- [x] No N+1 query introduced in changed flows.
- [x] Due/overdue status is calculated correctly without a scheduled job.
- [x] Notification creation and delivery failures are handled without false success.

## Uploads & content
- [x] Upload size, MIME type and file content are validated server-side.
- [x] Private attachment access is authorized server-side.
- [x] Cloudinary secrets remain server-side.
- [x] Tiptap HTML is sanitized before storage/rendering; unsafe HTML is rejected/cleaned.

## Quality
- [x] Lint, typecheck, tests and production build pass.
- [x] Critical flows tested: happy path, invalid input, permission denial and provider failure.
- [x] Empty, loading, error and success states are present for important screens.
- [x] Responsive layouts checked at mobile and desktop widths.


## Vercel release
- [ ] Production environment variables configured in Vercel.
- [ ] Google OAuth production callback and approved domain configured.
- [ ] SMTP sender and Cloudinary production configuration verified.
- [ ] Production migrations run using `prisma migrate deploy`.
- [ ] Database backup and restore expectations documented; restore verified where supported.
- [ ] Rollback approach documented.
- [ ] No cron, VPS, Redis or always-on worker is required by MVP functionality.
