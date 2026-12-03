# Setting up RoomWise on your own Supabase project

> These steps were written from the tools' documentation and the project's files. They have **not** been run against a real Supabase project yet, so expect to fix small things. If a command fails, send the error and it will be fixed.

For a fresh staging project, follow the [staging deployment checklist](staging-checklist.md). It covers migrations 0001 through 0026, all eleven Edge Functions and the end-to-end checks.

You need a Supabase project, Node 22+ and a Gemini API key for the AI features.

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
npx supabase db push     # applies pending migrations in order; verify the linked project and dry-run plan first
```
Use the CLI migration history for staging. The full sequence creates the no-double-booking constraint, row-level security, database functions and four private storage buckets. The legacy SQL bundle `apply-0006-0008.sql` covers only those three versions.

## 3. First admin (and optional demo data)
1. Dashboard -> **Authentication -> Users -> Add user -> Create new user**: your email and a strong password you choose, tick *Auto Confirm User*.
2. SQL editor: edit the email and name in `supabase/bootstrap.sql`, then run it. This makes you the first admin.
3. Optional, **dev only**: run `supabase/seed.sql` for 3 departments, 2 buildings, 9 rooms and a demo semester. In production the registrar enters the real data in the app.

## 4. Authentication settings
- **Authentication -> Providers -> Email:** turn **off** "Allow new users to sign up". Accounts are created only by an admin.
- **Authentication -> Settings -> Password requirements:** minimum length **10** and require letters and digits (the app enforces the same on every change). If your plan offers leaked-password protection, turn it on.
- Leave Supabase's built-in sign-in **rate limits** on (Authentication -> Rate Limits). Optionally add CAPTCHA protection to sign-in.
- **Authentication -> URL Configuration:** set **Site URL** to where the app runs (`http://localhost:5173` while testing).

### How people sign in (decided 2026-11-19, links added 2026-12-02)
Authentication includes **Sign in**, **Forgot password**, **Reset password** (opened from the emailed link) and **Change password**. Accounts are created by an administrator. Nobody ever sees or receives a password: every set or reset goes through a single-use link (30 minutes for a forgotten password, 24 hours for a new account). Links are stored only as a SHA-256 hash in `password_reset_tokens` (migration 0032). There is no registration.
1. An **admin** opens **Users -> Add user**. The app creates the account with a random password nobody sees and emails the person a link to set their own.
2. The person opens the link, chooses a password, and signs in. Until then the account shows **Not set up yet**.
3. People who forget their password use **Forgot password?** on the sign-in screen. An admin can also open their row and choose **Send a temporary password**.
4. Deactivating a user also blocks their login.

**Test account:** to try every screen with one login, create `superadmin@gsct.com` in the dashboard (any password you choose, *Auto Confirm User*), run `supabase/seed.sql` then `supabase/dev-superadmin.sql`, and sign in on the normal Sign in page. Use the workspace switcher in the top bar. **Delete this account before real use.**
## 5. Run the app
```bash
# Create .env.local with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for your project.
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
# All application email is sent by Vercel API routes, not Supabase Functions.
# Link emails and the link pages use the Vercel routes request-password-reset, complete-password-reset and send-temp-password. They need server-only SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel, plus
# SMTP defaults to smtp.gmail.com:465; SMTP_USER (full Workspace mailbox) and SMTP_PASSWORD (its Google App Password)
# provide authentication. SMTP_HOST and SMTP_PORT can override those defaults.
# Set EMAIL_FROM (same verified mailbox). APP_URL is the site address put in every link (falls back to Vercel's production domain); set it to the public address. SMTP auth is used when both
# SMTP_USER and SMTP_PASSWORD are set; omit both only when SMTP_HOST is a relay configured for unauthenticated sends.
# To enable delivery analytics and scheduled notification emails, also set server-only SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET
# in Vercel; CRON_SECRET must match the Supabase Vault cron_secret. Never use a VITE_ prefix for either secret.
# Google App Passwords require 2-Step Verification and may be restricted by Workspace administrator policy.
# Update supabase/cron.sql with your Vercel hostname. The existing Vault cron_secret authorizes notification email delivery.
# Supabase Auth no longer sends recovery emails; the app does not call it for password resets.
# For Resend delivery analytics, configure a webhook for email.sent, email.delivered, email.bounced, email.failed,
# email.complained, and email.suppressed at https://<project-ref>.supabase.co/functions/v1/account-email-webhook.
# Store its signing secret as RESEND_WEBHOOK_SECRET and deploy this endpoint with --no-verify-jwt (Svix signature is its authentication).
npx supabase secrets set RESEND_WEBHOOK_SECRET=<webhook-signing-secret>
npx supabase functions deploy account-email-webhook --no-verify-jwt
npx supabase secrets set VAPID_PUBLIC_KEY=<pub> VAPID_PRIVATE_KEY=<priv> VAPID_SUBJECT=mailto:you@yourdomain   # keys: npx web-push generate-vapid-keys
```
Deploy. The two scheduler-called functions use a shared secret instead of a user token, so they skip JWT verification:
```bash
# Deploy each function individually. The staging checklist lists all eleven and their JWT settings.
npx supabase functions deploy nlp-booking
npx supabase functions deploy deliver-notifications --no-verify-jwt
```
For push, also put the **public** key in `.env.local` as `VITE_VAPID_PUBLIC_KEY`.

## 7. Background jobs
Enable **pg_cron**, **pg_net** and **Vault** (Database -> Extensions). Save the same random string as a vault secret named `cron_secret`, replace `<PROJECT_REF>`, and run `supabase/cron.sql` once in the SQL editor. This schedules no-show release, escalation, reminders, notification delivery, photo reminders and photo purge.

## 8. What the live check will cover
Sign in -> each role's dashboard -> an overlapping booking is rejected -> an approval round trip -> QR walk-in -> chat search -> a schedule import (PDF and photo accepted, CSV rejected) -> a room photo with a flag, review and contest -> email/push delivery -> 320 / 390 / 430px and desktop layouts.

## Tests that need no project
```bash
npm run typecheck
node scripts/test-db.mjs      # database rules on embedded Postgres
node scripts/test-auth.mjs    # password rules and the account functions (fakes, no project needed)
node scripts/test-ai.mjs      # AI-feature logic with simulated model responses
npm run test:nlp-accuracy     # 102 synthetic English, Filipino and Taglish requests
node scripts/check-seed.mjs   # seed.sql and bootstrap.sql
```

`npm run build` checks the generated auth bundles. After an auth change, run `npm run test:auth-dist` with Chrome and Playwright available (or set `PLAYWRIGHT_MODULE` to the Playwright module URL). It builds and serves the production app locally, intercepts backend requests and checks both allowed screens. In a test checkout without frontend configuration, set `VITE_SUPABASE_URL=http://127.0.0.1:54321` and `VITE_SUPABASE_ANON_KEY=local-test-only` for that build. The test needs no real account or key.

The booking language benchmark uses a fixed Manila clock and synthetic room inventory. Its 34 scenarios each have an English, Filipino and Taglish request, including follow-up turns. It checks the response type and resolved booking fields. The default mode validates the harness using simulated extraction. Once staging is available, supply the staging Gemini key to the server-side test process as `GEMINI_API_KEY` and run `npm run test:nlp-accuracy -- --live`. Live mode sends the synthetic requests through the application's Gemini client and prompt, reports exact matches by language and names the mismatched fields. Availability and bookings are tested separately against staging.
