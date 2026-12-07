# Rewind — previous year question papers

Next.js on Cloudflare Workers (OpenNext): D1 for the database, R2 for the paper files, and Rewind's own sign-in (`app/api/auth`).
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
| Papers | **Automatic:** the crawler reads official pages several times a day. **Manual:** your own uploads. | Admin → **Auto-fetch** and **Inbox**; Admin → **Upload papers**. |

CSV templates are in `data/templates/`. The `body` column in program and subject files can be a short name (`CBSE`), a full name or an AISHE code (`U-0123`).

## How it runs
| Piece | What it is | Deployed by |
|---|---|---|
| `rewind-site` | This Next.js app (`wrangler.jsonc`, `workers/site/worker.ts`) | `.github/workflows/site-cf.yml` on `main`; `site-preview.yml` on `preview` |
| `rewind-data` | The data service: D1 (`rewind-db`), R2 (`rewind-papers`), sign-in accounts | `.github/workflows/data-worker.yml` |
| `rewind-heavy` | A container for PDF and image work (MuPDF, sharp), reached through the `HEAVY_APP` binding | the same site workflows (`workers/heavy/wrangler.jsonc`) |

Secrets live in GitHub (Settings → Secrets → Actions) and on the workers (`npx wrangler secret put …`), never in code. The main ones are `CLOUDFLARE_API_TOKEN`, `DATA_SYNC_KEY` and `GEMINI_API_KEY`.

**Make someone an admin** after they have signed in once:
```bash
npx wrangler d1 execute rewind-db --remote --command "insert into admins (user_id) select id from users where email = 'you@example.com'"
```
Admin rights come only from the `admins` table, so a student account can never reach `/admin`.

## Automatic papers (Auto-fetch + Inbox)
- **Sources** (Admin → Auto-fetch) are official pages, one per board or exam. Each one has rules written as plain patterns, for example `/XII/` → Class 12, `COMPTT` → Compartment. Answer keys, marking schemes, syllabi and notices are skipped by default.
- **Each run:** reads the pages → records new PDF/ZIP links → downloads them (opening ZIPs into separate papers) → works out the class/course, subject and year.
  - **Confident** (course, year and subject all known): published straight away, with the source link stored on the paper.
  - **Unsure:** goes to the **Inbox** with its best guesses filled in. Fix anything wrong, then click Approve, or click Reject.
  - Duplicates, files that aren't PDFs, and pages blocked by robots.txt are skipped.
- **When it runs:** through GitHub Actions (`crawl.yml`, a few times a day, up to 50 minutes each), or any time with **Run** in the admin. Each run continues where the last one stopped.
- **Run it on your machine:** `DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/crawl.ts 30` (the number is minutes).
- **Add official sites only.** Board and exam pages publish papers for students to download, and the crawler links back to the source. It doesn't log in, bypass anything or copy coaching-site material. If a board asks you to remove something, use Reject or hide it in Manage papers.

## Saved papers
Saves are kept on the device (localStorage) with no account needed. On `/account` a student can sign in with an email link or Google. Their device saves are then merged into the account (`saved_papers` table, private to each user) and stay in sync across devices.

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
Every read goes through `lib/coreDb.ts`, which sends it to the data service (`lib/dataFetch.ts`). `app/api/db` decides what the browser may read or write: anyone can read active rows, and only admins can write.

## Local development
```bash
cp .env.example .env.local   # add DATA_SYNC_KEY
npm install
npm run dev
```
