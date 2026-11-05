# Rewind — previous year question papers

Next.js on Vercel and Supabase for the database, storage and login.
**The app code contains no exam data.** Categories, boards, universities, exams, classes and courses, subjects, papers and year notes are all database rows that you manage from `/admin`.

## How the data is organised

```
Category        School Boards · Entrance Exams · University · Govt Jobs   (you create these)
 └ Body         CBSE · JEE Main · University of Delhi · UPSC CSE          (board / exam / university / recruiter)
    └ Program   Class 12 · B.E./B.Tech (Paper 1) · B.Com (Hons) · Prelims
       └ Subject Physics · MCS-021 Data & File Structures · GS Paper I
          └ Paper  year + session + language + PDF
```

The public site only shows bodies, courses and subjects that have at least one published paper. You can import every university without filling the site with empty pages.

## Where the data comes from

| Data | Source | How it gets in |
|---|---|---|
| Universities | **AISHE institution directory** (Ministry of Education, Open Government License). Download "All Universities" (.xlsx) from aishe.gov.in or the AIKosh mirror. | Admin → **Import** → AISHE file. Re-import every year: rows are matched by AISHE code and updated, never duplicated. |
| School boards | COBSE / NIOS "List of Recognised Boards" (published as a PDF; no API). | Admin → **Catalog** (add by hand) or **Import** → boards CSV. |
| Entrance and govt exams | NTA, UPSC, SSC, IBPS and other official exam pages. | Admin → **Catalog** or boards CSV, with `kind=exam` or `kind=recruiter`. |
| Classes, courses, subjects | Each board's or university's syllabus. No national dataset exists. | Admin → **Catalog**, where you can paste many subjects at once, or **Import** → programs/subjects CSV. |
| Papers | **Automatic:** the crawler reads official pages (CBSE, UPSC, GATE to start) every night. **Manual:** your own uploads. | Admin → **Auto-fetch** and **Inbox**; Admin → **Upload papers**. |

CSV templates are in `data/templates/`. The `body` column in program and subject files can be a short name (`CBSE`), a full name or an AISHE code (`U-0123`).

## Go live
1. **Supabase:** create a project in the Mumbai region. In the SQL Editor, run `supabase/schema.sql`. You can also run `supabase/starter.sql` to load CBSE, UPSC and GATE as ready-to-crawl sources.
   - Create your own login under Authentication → Users, then make it an admin:
     ```sql
     insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
     ```
   - **Keep sign-ups on.** Students sign in only to sync saved papers. Admin rights come only from the `admins` table, so a student account can never reach `/admin`.
   - Authentication → URL Configuration: set Site URL to your domain and add `https://yourdomain/account` to Redirect URLs.
   - Optional Google sign-in: Authentication → Sign In / Providers → Google, then paste a client ID and secret from Google Cloud (OAuth consent screen + "Web application" credentials, redirect URI `https://<project>.supabase.co/auth/v1/callback`).
2. **Vercel:** import the repo and set these environment variables:
   | Variable | Where it's used |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Whole site |
   | `NEXT_PUBLIC_SITE_URL` | Links, sitemap, sign-in redirects |
   | `SUPABASE_SERVICE_ROLE_KEY` | Crawler only, on the server. **Never** add a `NEXT_PUBLIC_` prefix to it. |
   | `CRON_SECRET` | Any long random string. Vercel sends it to `/api/cron/crawl` automatically. |
3. **GitHub Actions (recommended for the big first crawl):** in the repo's Settings → Secrets → Actions, add `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SITE_URL`. `.github/workflows/crawl.yml` runs every night for up to 50 minutes. You can also start it by hand under Actions → Crawl → Run workflow.
4. **Fill the rest** from `/admin`: Import the AISHE file, add boards/courses in Catalog, add year notes, and upload anything the crawler can't reach.

## Automatic papers (Auto-fetch + Inbox)
- **Sources** (Admin → Auto-fetch) are official pages, one per board or exam. Each one has rules written as plain patterns, for example `/XII/` → Class 12, `COMPTT` → Compartment. Answer keys, marking schemes, syllabi and notices are skipped by default.
- **Each run:** reads the pages → records new PDF/ZIP links → downloads them (opening ZIPs into separate papers) → works out the class/course, subject and year.
  - **Confident** (course, year and subject all known): published straight away, with the source link stored on the paper.
  - **Unsure:** goes to the **Inbox** with its best guesses filled in. Fix anything wrong, then click Approve, or click Reject.
  - Duplicates, files that aren't PDFs, and pages blocked by robots.txt are skipped.
- **When it runs:** nightly through GitHub Actions (up to 50 minutes), once a day through Vercel Cron (the Hobby plan allows one cron a day, and each call is capped at 60 seconds), or any time with **Run** in the admin. Each run continues where the last one stopped.
- **Run it on your machine:** `NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/crawl.ts 30` (the number is minutes).
- **Add official sites only.** Board and exam pages publish papers for students to download, and the crawler links back to the source. It doesn't log in, bypass anything or copy coaching-site material. If a board asks you to remove something, use Reject or hide it in Manage papers.

## Saved papers
Saves are kept on the device (localStorage) with no account needed. On `/account` a student can sign in with an email link or Google. Their device saves are then merged into the account (`saved_papers` table, private to each user through row-level security) and stay in sync across devices.

## Theme
The site has a blue light theme and a navy dark theme. It follows the device setting until someone clicks the sun/moon button, and the choice is then remembered in a cookie (there's no flash when the page loads). Colours are tokens at the top of `app/globals.css`.

## Admin sections
- **Inbox:** papers the crawler wasn't sure about. Preview, correct, approve or reject.
- **Auto-fetch:** official sources, their rules, per-source counts, and Run now.
- **Upload papers:** cascading pickers from the database, multi-file upload, automatic subject and year detection from file names.
- **Manage papers:** search, hide or show, delete, download counts.
- **Catalog:** three linked columns (boards → courses → subjects). Add, rename, hide or delete, and edit body details (Hindi name, conducted by, state, website).
- **Categories:** the tabs on the site, with Hindi names and order.
- **Import:** AISHE universities (.xlsx), plus bodies, programs and subjects (CSV).
- **Year notes:** explains missing years in results.

## How the site reads data
Every public read goes through Postgres functions (`catalog_facets`, `search_papers`, `get_paper`, `related_papers`, `recent_papers`, `papers_by_ids`, `body_notes`). Row-level security lets anyone read active rows, and only admins can write.

## Local development
```bash
cp .env.example .env.local   # add your Supabase keys
npm install
npm run dev
```
