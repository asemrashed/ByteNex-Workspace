# Setup Credentials & External Services

Prepare these before the corresponding development phase. Use real secrets only in local `.env.local` and Vercel Environment Variables. Never commit secrets or send them in agent prompts.

## Required for foundation
- GitHub repository and access.
- Neon project with PostgreSQL database; obtain pooled runtime URL and direct URL for migrations if needed.
- Google Cloud project and OAuth Web Client ID/Secret. Configure local callback and production callback after the app auth route is confirmed. Standard Auth.js Google callback is commonly `/api/auth/callback/google`; verify against the chosen setup.
- `AUTH_SECRET`: generate a long random secret locally.
- `INITIAL_SUPER_ADMIN_EMAIL` for the one-time seed script. Do not create a public signup endpoint.

- SMTP host, port, TLS/secure mode, username, password/app password, sender email and sender display name.
- Verify sender/domain with the email provider where required.

## Required for attachment phase
- Cloudinary cloud name, API key and API secret.
- Decide allowed file types and maximum upload sizes before enabling uploads.

## Required for deployment
- Vercel project access.
- Production domain and DNS access.
- Production environment variables configured in Vercel.
- Google OAuth production origin and callback configured.
- Neon production database and migration strategy.

## Notes
- The exact Auth.js environment variable names depend on the selected version/configuration. Keep `.env.example`, Zod schema and deployment settings aligned with the implementation.
- `DIRECT_URL` may be unnecessary in some current Prisma/Neon setups; retain it only if the chosen Prisma adapter/migration setup requires a direct connection.
- No VPS, cron, Vercel Cron, Redis, queue service, SMS provider or payment gateway is required for MVP.
