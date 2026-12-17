# SiteTrack

Daily material tracking for aluminium window, curtain wall and cladding sites.
Foremen, site engineers and project managers submit a daily report per site
(received, consumed and required quantities per material). Project managers get
an email with each report and see the totals on a dashboard.

**Built with** Next.js 15, Supabase (Postgres, auth, realtime chat) and Gmail SMTP (email).
All three have free plans that cover a single company's use.

## What it does

| Area | Who | What |
|---|---|---|
| Daily report | Everyone on a site | One report per person, site and day: material lines with received / consumed / required, needed-by date, location, remarks, manpower, work done, issues. Editable until the PM marks it reviewed. |
| Dashboard | Everyone (PM view) | Per site and date: who has reported, material movement for the day, total consumed to date, stock on site (received minus consumed), open requirements for the last 14 days with overdue dates flagged. |
| Reports | Everyone | Filter by site and date range; PMs mark reports reviewed, which locks them. |
| Materials | PM, admin | Material catalogue (18 typical facade items are preloaded). Archive items no longer used. |
| Sites | PM, admin | Create sites and assign the team. |
| Messages | Everyone | One-to-one chats and groups (optionally tied to a site), live updates. |
| Users | Admin | Invite by email, set role, deactivate. |

**Roles:** Administrator, Project manager, Site engineer, Foreman. Permissions are
enforced in the database with row level security, not only in the interface.

**Emails sent**
- A daily report is submitted or updated: the PMs assigned to that site (all PMs if none are assigned). Requirements are highlighted in the subject.
- Someone is added to a site or a group.
- A new chat message: sent only for the first unread message, so a busy chat does not flood inboxes.
- Invitations and password resets (sent by Supabase).
Each person can switch notifications off under *My account*.

**Design:** sand and stone neutrals, deep green accent, bronze for requirements,
IBM Plex Sans with its Arabic companion. Layout uses logical (start/end)
spacing, so the *العربية* switch flips the whole interface to right-to-left.

## Setup (about 20 minutes)

### 1. Supabase (database and login) — free
1. Create an account at supabase.com and a new project. Pick a region close to the site (e.g. Frankfurt or Mumbai for the UAE).
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and run it.
3. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". People join only by invitation.
4. **Authentication → URL Configuration**: set *Site URL* to your app address (e.g. `https://ankconstructions.netlify.app`, or `http://localhost:3000` while testing) and add `<that address>/auth/confirm` under *Redirect URLs*.
5. **Email templates**: the default Supabase templates work as they are. (Editing them needs custom SMTP, step 2.3.)
6. **Project Settings → API Keys**: copy the Project URL, the publishable key (`sb_publishable_…`) and a secret key (`sb_secret_…`). The secret key goes only into `.env.local` and Netlify, never into chat or the repository.

### 2. Email — a Gmail account, free (about 500 emails a day)
1. Use a Gmail account for the app, ideally a dedicated one like `ankconstructions.site@gmail.com`.
2. Turn on **2-Step Verification** (myaccount.google.com → Security), then open **App passwords**, create one named "SiteTrack" and copy the 16-letter password.
3. In Netlify add `SMTP_USER` (the Gmail address), `SMTP_PASS` (the app password, tick *Contains secret values*) and `EMAIL_FROM` = `SiteTrack <that gmail address>`. Remove any old `RESEND_API_KEY`.
4. In Supabase **Authentication → Emails → SMTP Settings**, enable custom SMTP: host `smtp.gmail.com`, port `465`, username = the Gmail address, password = the app password, sender = the same address. Supabase's built-in sender only allows a few emails an hour, which is too few for invitations.
(Brevo and Resend also work: set `BREVO_API_KEY` or `RESEND_API_KEY` instead. Resend needs your own domain.)

### 3. Run it
```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
```

### 4. First admin
The **first account created becomes the administrator**. With sign-ups turned
off, create it in Supabase: **Authentication → Users → Add user → Create new user**
(tick *Auto confirm*). Sign in with it, then invite everyone else from **Users**.

### 5. Put it online — Netlify, free
1. Create an account at netlify.com and sign in with GitHub.
2. **Add new site → Import an existing project → GitHub**, pick the `sitetrack` repository.
   Netlify detects Next.js and uses the settings in `netlify.toml`; leave them as they are.
3. Before the first deploy, open **Site configuration → Environment variables** and add every
   variable from `.env.example` with your real values. Set `NEXT_PUBLIC_SITE_URL` to the
   Netlify address (e.g. `https://ankconstructions.netlify.app`).
4. Deploy, then put the same address in Supabase step 1.4 (Site URL and Redirect URLs).
Every push to the `main` branch redeploys automatically.

### 6. Your own domain (e.g. ankconstructions.ae)
1. Netlify → **Domain management → Add a domain** → enter the domain, then follow Netlify's DNS instructions at your domain registrar. HTTPS is issued automatically.
2. When the domain opens the app, change `NEXT_PUBLIC_SITE_URL` in Netlify to `https://ankconstructions.ae` and redeploy.
3. Supabase Site URL and Redirect URLs already list the domain.

## Notes
- Free Supabase projects pause after a week with no activity; daily use keeps it awake, and a paused project keeps its data.
- "Today" is calculated in Gulf Standard Time (UTC+4).
- Stock on site is received minus consumed across all reports, so it is only as good as the delivery reporting.
