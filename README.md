This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Accounts and saved decks (Trivs)

Guests can build, download and play without any configuration. Accounts (Better Auth +
PostgreSQL) and Save Draft switch on once `DATABASE_URL`, `BETTER_AUTH_SECRET` and
`BETTER_AUTH_URL` are set. Until then the app says accounts are unavailable — it never
fakes a login or a save.

1. Copy `.env.example` to `.env.local` and fill in values (never commit real ones).
2. Local database (isolated, throwaway — never shared Neon):
   ```bash
   npm run db:local     # postgres://trivs:trivs@localhost:54329/trivs (keep running)
   ```
   Set `DATABASE_URL=postgres://trivs:trivs@localhost:54329/trivs` in `.env.local`.
3. Apply migrations (`db/migrations/*.sql`, additive only, tracked in `trivs_migrations`):
   ```bash
   npm run db:migrate
   ```
   The script refuses non-local hosts. For a dedicated test DB or, after review, Neon:
   `DATABASE_URL=... npm run db:migrate -- --confirm-remote`.
4. Google sign-in (optional): create an OAuth 2.0 Web client in Google Cloud Console and add
   these **Authorized redirect URIs**:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Deployed: `https://<your-domain>/api/auth/callback/google`
     (must match `BETTER_AUTH_URL` for that environment)

   Add the matching origins (`http://localhost:3000`, `https://<your-domain>`) as
   **Authorized JavaScript origins**, then set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
5. Tests (start their own throwaway PostgreSQL; no credentials needed):
   ```bash
   npm test
   ```

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
