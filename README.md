# CCSE CIPP

CCSE Conference Intelligence & Planning Platform (capstone). Next.js (App Router, TypeScript) hosted on Vercel, with Supabase for the database and auth.

## Local development

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL and anon (publishable) key from the Supabase dashboard (Project Settings > API).
3. `npm run dev` and open http://localhost:3000. The home page shows whether Supabase is connected.

## Supabase clients

- `src/lib/supabase/client.ts`: for Client Components (browser).
- `src/lib/supabase/server.ts`: for Server Components, Server Actions and Route Handlers.
- `src/proxy.ts`: refreshes the auth session cookie on each request.

## Deployment

Pushes to `main` deploy to production on Vercel; other branches get preview deployments. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Vercel project's environment variables. Never commit `.env.local` or the Supabase service role key.
