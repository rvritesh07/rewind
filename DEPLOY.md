# Deploying Rewind

Rewind runs on Cloudflare. Everything deploys from GitHub Actions; there is nothing to click through by hand.

## Where things go
- **Push to `preview`**: `site-preview.yml` builds the site and deploys it, with its heavy container, to the dev worker (https://dev-rewind-site.rkritesh2580.workers.dev). Check changes here first.
- **Push to `main`**: `site-cf.yml` deploys `rewind-site` and `rewind-heavy` to rewindpyq.com, then checks a few pages.
- **Changes under `workers/data`**: `data-worker.yml` deploys the data service (`rewind-data`: D1, R2 and sign-in accounts).
- **Database schema**: `d1/schema.sql`, applied by `d1-schema.yml`.

## Secrets
Add them under the repo's Settings → Secrets and variables → Actions, and on a worker with `npx wrangler secret put NAME`.
Never put a secret in code or behind a `NEXT_PUBLIC_` name.

| Secret | Used for |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Every deploy |
| `DATA_SYNC_KEY` | The site, scripts and jobs talking to the data service |
| `GEMINI_API_KEY` | Reading papers and the AI helper |
| `NTFY_TOPIC` | Alerts from the jobs |

## Admins
Sign in once on the site, then:
```bash
npx wrangler d1 execute rewind-db --remote --command "insert into admins (user_id) select id from users where email = 'you@example.com'"
```

## Old sign-in sessions
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the site workflows are only there so people still signed in
with the old sign-in service are moved to a Rewind session once (`app/api/auth`, "exchange"). Remove both, and that case,
after 31 January 2027.
