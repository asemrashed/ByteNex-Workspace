# Start Here — ByteNex Workspace Foundation

## Read order for every agent session
1. `AGENTS.md` (Claude Code loads it through `CLAUDE.md`) — project decisions, scope, stack and constraints.
2. `MASTER_PLAN.md` — read the status block at the top, then ONLY the current phase.
3. Load only the skills/agents needed for the current task, as routed by `GLOBAL.md` and `AGENTS.md`.
4. At phase completion, update the status block and run `PROJECT_CHECKLIST.md`.

## Current project status
Planning and requirements are complete. Phase 1 (Foundation) has not started. Do not mark a phase complete until its exit criteria are verified.

## Non-negotiable MVP constraints
- Next.js single app on Vercel; no separate Express API or VPS.
- Neon PostgreSQL + Prisma.
- Google OAuth AND email/password; invite-only accounts.
- SMTP email and Cloudinary attachments.
- No cron, scheduled functions, Redis, background queue or always-on worker.
- Internal project management first; CRM is a future roadmap, not MVP scope.

## Important
The project owner must supply real credentials through local environment files and Vercel environment settings. Never invent credentials, commit `.env` files or paste secrets into chat/agent prompts.
