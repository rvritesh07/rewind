# Make Rewind live

This takes about 45 minutes. You need four free accounts: GitHub, Supabase, Vercel and Google (Google only if you want Google sign-in).

## 1. Put the code on GitHub
1. Unzip `rewind-pyq.zip`. You'll get a folder called `pyq`.
2. On github.com, click **New repository**, name it `rewind`, make it **Private**, and leave it empty (no README).
3. Upload the folder. The `.github` folder is hidden, so a drag-and-drop in the browser can miss it. Use a terminal in the `pyq` folder:
   ```bash
   git init
   git add .
   git commit -m "Rewind v1"
   git branch -M main
   git remote add origin https://github.com/<you>/rewind.git
   git push -u origin main
   ```
   (GitHub Desktop works too: File → Add local repository → Publish.)
4. Check on GitHub that you can see `.github/workflows/crawl.yml`.

## 2. Supabase (database, files, logins)
1. supabase.com → **New project**. Region: **Mumbai (ap-south-1)**. Save the database password somewhere safe.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` → **Run**. It should say "Success".
3. New query: paste `supabase/starter.sql` → **Run**. This adds CBSE, GATE and UPSC as sources the crawler can read.
4. **Authentication → Users → Add user → Create new user**: enter your email and a strong password, and tick "Auto confirm".
5. SQL Editor, with your email:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```
6. **Authentication → URL Configuration**
   - Site URL: `https://<your-domain>` (for now, the Vercel URL from step 3).
   - Redirect URLs: add `https://<your-domain>/account`.
7. **Project Settings → API Keys**: copy three values for the next step.
   - Project URL
   - **Publishable** key (or the legacy `anon` key)
   - **Secret** key (or the legacy `service_role` key). Treat it like a password.

## 3. Vercel (the website)
1. vercel.com → **Add New → Project** → import the `rewind` repo. Framework: Next.js (detected automatically).
2. Before you click Deploy, open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable / anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Secret / service_role key |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` (no slash at the end) |
   | `CRON_SECRET` | any long random string |

3. Click **Deploy**. When it finishes, open the URL. You should see the site with no papers yet.
4. If you changed the domain, update `NEXT_PUBLIC_SITE_URL` and Supabase's Site URL, then redeploy (Deployments → ⋯ → Redeploy).

## 4. Turn on automatic paper fetching
1. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**. Add three:
   `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (same values as in Vercel).
2. **Actions** tab → enable workflows if asked → **Fetch papers** → **Run workflow**. The first run takes up to 50 minutes. After that it runs every night at 3 AM IST.
3. Vercel also calls the crawler once a day (`vercel.json`). There's nothing to set up for that.

## 5. Check it works
1. Open `https://<your-domain>/admin` and sign in with the user from step 2.4.
2. **Auto-fetch**: each source shows its last run and how many papers were published, are waiting for review, or are queued. You can click **Run** on one source to test it.
3. **Inbox**: approve or fix the papers the crawler wasn't sure about.
4. Open the home page. Papers, exams and the finder fill in by themselves.
5. If a source shows an error, the board probably changed its page. Click **Edit** and adjust the URL or rules.

## 6. Your own domain (optional)
Vercel → Project → **Settings → Domains** → add `yourdomain.in` and follow the DNS steps at your registrar. Then update `NEXT_PUBLIC_SITE_URL`, Supabase's Site URL and the `/account` redirect, and redeploy.

## 7. Google sign-in (optional)
1. console.cloud.google.com → new project → **OAuth consent screen** (External, app name Rewind).
2. **Credentials → Create OAuth client ID → Web application**. Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → **Authentication → Sign In / Providers → Google** → paste the Client ID and Secret → Enable.

## Before real traffic
- **Email sign-in links:** Supabase's built-in email sends only a few emails an hour. Set up custom SMTP (Authentication → Emails → SMTP, for example with Resend or Brevo) before students start using it.
- **Storage:** the free Supabase plan has little file storage, and a few thousand PDFs will go past it. Check your usage under Settings → Usage and move to Pro when you get close.
- **Pausing:** free Supabase projects pause after a week with no activity. The nightly crawl normally counts as activity, but upgrade once the site is live.
- **Secret key:** keep it only in Vercel and GitHub secrets. Never put it in code, and never put `NEXT_PUBLIC_` in front of it.
