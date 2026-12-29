---
name: env
description: Use when adding env vars, config validation, provider factories, or enabling/disabling optional capabilities (storage, cache, email/SMS, payments, audit log, device limits).
---

# Env & Config Rules

## Validation
- All env vars validated with Zod at process boot. Invalid/missing required var → the app refuses to start (fail fast, not fail silently at request time).
- Keep a `.env.example` in sync with every var the schema requires.
- Never commit a real `.env` file.

## File layout
- **Single-app project**: One `.env` at root. Never commit a real `.env` file.
- Use `src/config/env.ts` for Zod validation at process boot.

## Swappable dependencies
- Use a provider interface/adapter for swappable dependencies (SMTP, Cloudinary).
- Even if only one provider is implemented now, wrap it in a factory/adapter pattern to allow future growth without changing business logic.

## Environment-specific configuration
| Capability | Notes |
|---|---|
| File storage | Fixed to Cloudinary for MVP (see `storage`) |
| Cache | OFF in MVP; app works without it |
| Background jobs | OFF in MVP |
| Email | Fixed to SMTP (see `notifications`) |
| SMS | OFF in MVP |
| Payments | OFF in MVP |
| Audit log | ON for core business actions |

## Rules for these flags
- Zod enum per provider var (reject unknown names). Provider selected → its required credentials become required (`superRefine`); provider blank → its credentials must be absent/ignored.
- Distinguish optional infra (Redis, jobs: off → degrade gracefully) from capabilities (payments, required-delivery notifications: off → operations rejected, never faked).
- Changing `DATABASE_URL` or `STORAGE_PROVIDER` does NOT move existing data (see `deployment`).
- Disabled means disabled **on the server** (routes/handlers/jobs not registered or reject), not merely hidden in the UI.
- Never silently fall back to another provider when the configured one fails — fail loudly.
- Database: `DATABASE_URL` is the only DB switch (Postgres + Prisma) — do not add a redundant `DATABASE_PROVIDER` unless provider-specific behavior is needed. Moving host (Neon ↔ self-hosted ↔ VPS-local) requires the migrate → verify → cut-over procedure in `deployment`; changing the URL alone moves no data.
- Secrets never use `NEXT_PUBLIC_*` (or any client-exposed prefix). Public config only.
- Environment variables configure behavior; they NEVER grant permissions or define roles.
