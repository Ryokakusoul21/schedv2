# Setting up RoomWise on your own Supabase project

> These steps were written from the tools' documentation and the project's files. They have **not** been run against a real Supabase project yet, so expect to fix small things. If a command fails, send the error and it will be fixed.

You need: a free Supabase project, Node 22+, and (only for the AI features) an Anthropic API key.

## 1. Create the project and note three values
Supabase dashboard -> New project. Then **Project Settings -> API** and copy:
- **Project URL** (`https://<ref>.supabase.co`)
- **anon public key** (safe for the browser)
- the **project ref** (the `<ref>` part of the URL)

Never put the `service_role` key in the browser or in any `VITE_*` variable.

## 2. Apply the database
```bash
cd roomwise
npm install
npx supabase init        # answer "n" to the editor-settings questions
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push     # applies migrations 0001-0009 in order (0009 adds floors, room designation and the `building-photos` storage bucket); asks for the database password. Run it again whenever a new migration appears.
```
**Pasting into the dashboard instead of using the command line?** Run migrations `0001` to `0005` from `supabase/migrations/` first, then paste `supabase/apply-0006-0008.sql` once (it bundles 0006, 0007 and 0008; 0006 is repeatable). Do not run 0007 or 0008 on their own: they call a helper that only 0006 creates.

This creates all tables, the no-double-booking constraint, row-level security, the functions, and the two storage buckets (`room-photos`, `room-reference`, both private).

## 3. First admin (and optional demo data)
1. Dashboard -> **Authentication -> Users -> Add user -> Create new user**: your email and a strong password you choose, tick *Auto Confirm User*.
2. SQL editor: edit the email and name in `supabase/bootstrap.sql`, then run it. This makes you the first admin.
3. Optional, **dev only**: run `supabase/seed.sql` for 3 departments, 2 buildings, 9 rooms and a demo semester. In production the registrar enters the real data in the app.

## 4. Authentication settings
- **Authentication -> Providers -> Email:** turn **off** "Allow new users to sign up". Accounts are created only by an admin.
- **Authentication -> Settings -> Password requirements:** minimum length **10** and require letters and digits (the app enforces the same on every change). If your plan offers leaked-password protection, turn it on.
- Leave Supabase's built-in sign-in **rate limits** on (Authentication -> Rate Limits). Optionally add CAPTCHA protection to sign-in.
- **Authentication -> URL Configuration:** set **Site URL** to where the app runs (`http://localhost:5173` while testing).

### How people sign in (decided 2026-11-19)
There are exactly two authentication screens: **Sign in**, and **Change password** (forced at first sign-in). There is no registration and no "forgot password" screen.
1. An **admin** opens **Users -> Add user**. The app creates the account with a generated **temporary password, shown once**. No email is sent, so no mail service is needed.
2. The admin gives that password to the person privately. The person signs in, is asked to **choose their own password**, and only then can use the app (the database refuses everything until they do).
3. If someone forgets their password, the admin opens their row and chooses **Issue a new temporary password**.
4. Deactivating a user also blocks their login.

**Test account:** to try every screen with one login, create `superadmin@gsct.com` in the dashboard (any password you choose, *Auto Confirm User*), run `supabase/seed.sql` then `supabase/dev-superadmin.sql`, and sign in on the normal Sign in page. Use the workspace switcher in the top bar. **Delete this account before real use.**
## 5. Run the app
```bash
cp .env.example .env.local        # Windows: copy .env.example .env.local
# edit .env.local: VITE_SUPABASE_URL=...   VITE_SUPABASE_ANON_KEY=...
npm run dev
```

## 6. Edge Functions (needed for QR walk-in, account management, AI, notifications)
Set secrets (server-side only):
```bash
npx supabase secrets set CRON_SECRET=<long random string> APP_URL=http://localhost:5173 ALLOWED_ORIGIN=http://localhost:5173
# QR walk-in presence check (without these, every walk-in is refused on purpose):
npx supabase secrets set SCHOOL_LAT=<lat> SCHOOL_LNG=<lng> SCHOOL_RADIUS_M=150 SCHOOL_IP_PREFIXES=<school wifi public IP prefix, comma separated>
# AI features:
npx supabase secrets set GEMINI_API_KEY=<key>
# Email: temporary passwords (new accounts and resets) and notifications. Uses a school Gmail account with an App Password
# (Google Account > Security > 2-Step Verification on > App passwords). About 500 emails a day. APP_URL is the sign-in link.
npx supabase secrets set GMAIL_USER=<school account>@gmail.com GMAIL_APP_PASSWORD="<16-letter app password>" APP_URL=https://your-app-address
# Alternative if the school later gets its own domain: RESEND_API_KEY=<key> MAIL_FROM="Granby Colleges of Science and Technology <no-reply@domain>" (Gmail wins if both are set)
npx supabase secrets set VAPID_PUBLIC_KEY=<pub> VAPID_PRIVATE_KEY=<priv> VAPID_SUBJECT=mailto:you@yourdomain   # keys: npx web-push generate-vapid-keys
```
Deploy. The two scheduler-called functions use a shared secret instead of a user token, so they skip JWT verification:
```bash
npx supabase functions deploy walk-in nlp-booking parse-schedule submit-photo
npx supabase functions deploy admin-create-user reset-user-password set-user-active change-password   # account management; these verify the caller's login token
npx supabase functions deploy deliver-notifications purge-photos --no-verify-jwt
```
For push, also put the **public** key in `.env.local` as `VITE_VAPID_PUBLIC_KEY`.

## 7. Background jobs
Enable **pg_cron**, **pg_net** and **Vault** (Database -> Extensions). Save the same random string as a vault secret named `cron_secret`, replace `<PROJECT_REF>`, and run `supabase/cron.sql` once in the SQL editor. This schedules no-show release, escalation, reminders, notification delivery, photo reminders and photo purge.

## 8. What the live check will cover
Sign in -> each role's dashboard -> an overlapping booking is rejected -> an approval round trip -> QR walk-in -> chat search -> a schedule import (CSV first, then one PDF/photo) -> a room photo with a flag, review and contest -> email/push delivery -> 320 / 390 / 430px and desktop layouts.

## Tests that need no project
```bash
npm run typecheck
node scripts/test-db.mjs      # database rules on embedded Postgres
node scripts/test-auth.mjs    # password rules and the account functions (fakes, no project needed)
node scripts/test-ai.mjs      # AI-feature logic with a fake Claude client
node scripts/check-seed.mjs   # seed.sql and bootstrap.sql
```
