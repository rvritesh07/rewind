# Handoff: read this first (moved to a new machine, 9 Dec 2026)

Claude on the new machine: the previous machine's sessions and memory are gone. This file is the context.
Read CLAUDE.md (coding rules) and DEPLOY.md (where things deploy) too.

## Setup
1. `git clone https://github.com/rvritesh07/rewind.git && cd rewind` (all work lives on `main`).
2. `npm ci` (this also copies `public/ort/` from node_modules; if it didn't, run `node scripts/copy-ort.mjs`).
3. Put the handed-over `rewind.env.local` in the repo root as `.env.local`. It holds `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `DATA_API_URL` (see `.env.example`). Never commit it.
   If lost, get the values from the GitHub repo secrets / Cloudflare.
4. `gh auth login` (deploys, CI logs). Wrangler is optional: every deploy runs in GitHub Actions.

## How the owner works
- Commit and push only when asked. "ship it" means commit and push to `main` (deploys rewindpyq.com).
- UI changes go to preview first: `git push origin HEAD:preview` deploys to https://dev-rewind-site.rkritesh2580.workers.dev;
  the owner checks it on a phone, then says "ship it".
- Commit messages are one plain-English line of what changed for users, ending with a Co-Authored-By line.
- No purple anywhere. Keep changes small (Ponytail, see CLAUDE.md): build what was asked, name a smaller option,
  end with what was skipped or not checked. Never undo the owner's own changes.

## What changed in the last sessions (all live on main)
- **Cloudflare cost (bill hit $5 in 3 days):** the heavy container (`workers/heavy`, standard-2, max 4 copies,
  sleeps after 4 min) was the cost. Fixes: card pictures the container can't draw are remembered in the edge cache
  (`/__thumb-tried/<id>`, a day for no-PDF, an hour after a failure) in `workers/site/worker.ts`; small jobs use
  one copy (`instance-0`), only uploads/admin spread over 4; `thumbs.yml` runs hourly. Watch the daily bill;
  it should be well under $1/day now.
- **Paper backlog (~72k new links, ~15.6k in review):** `crawl.yml` runs every 6 h for ~5 h (`scripts/crawl.ts 320`,
  timeout 350); the 8 Dec run went 5 h and ended with 100+ left, so it is working. `ai-review.yml` uses Gemini's
  free quota only (`AI_FREE_ONLY=1`, checked in `lib/review/place.ts` and `scripts/ai-review.ts`), 400 papers a run.
- **Phone UI:** home hero cards end at their content (`app/rewind.css` phone blocks, `.rw-copy { margin-block: auto }`
  for tall screens / the installed app); request page lost its box-in-a-box; the tab bar sits 6px lower with a
  blur + fade under it (`app/quiet.css`, `body::after`); `app/manifest.ts` `theme_color` is `#F6F4EE`
  (the installed app's bottom strip; it updates when Chrome refreshes the app, or on reinstall).

## Open items
- Unverified risks: Workers AI usage above the free 10k neurons/day on some days; R2 storage growth; email limits.
  Check the Cloudflare bill/usage before assuming any is fine.
- The owner may ask to re-check the Figma capture of the site. The old capture tool (`figma-builder`, Playwright
  screenshots of rewindpyq.com) was on the old machine only and was not kept.
- D1 reads are limited: no full-table scans on hot paths (see CLAUDE.md).
- Supabase and Vercel are no longer used (Cloudflare D1/R2/Workers now), but their names still litter the code,
  docs, `.env.example` and `package.json` deps. A cleanup was started and not finished.
