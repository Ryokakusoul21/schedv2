# RoomWise staging deployment

Use a fresh, dedicated Supabase project and an HTTPS staging frontend. Record the project ref, frontend origin, Git commit, operator and date with the results. The cached CLI link in the original workspace has no confirmed staging designation.

## 1. Prepare staging

- [ ] Create the staging project in the intended organization. Work from a separate checkout of the release commit so the existing application's CLI link and frontend environment keep pointing to their current project.
- [ ] From the checkout root, install dependencies with `npm ci`. Initialize the Supabase CLI config if absent, sign in to the CLI, then run `npx supabase link --project-ref <staging-ref>`. Match the linked ref to the staging dashboard before running remote commands.
- [ ] Set the Auth site URL to the staging origin. Disable public signups and configure the password rules in SETUP. Use staging mailboxes for all test users.

## 2. Apply and verify the database

- [ ] Run `npx supabase migration list --linked`. A fresh project should have an empty remote migration history. Investigate unexpected remote versions before applying SQL.
- [ ] Run `npx supabase db push --dry-run`. Check the ordered plan against the groups below, then run `npx supabase db push` against the same linked project.

| Versions | Changes |
| --- | --- |
| 0001–0005 | Core bookings, QR walk-in, dashboards, room search, waitlist, recurrence, notifications and AI |
| 0006–0009 | Function permissions, privacy, admin-issued credentials and campus structure |
| 0010–0014 | Analytics, department schedules, term counts, academic levels and programs |
| 0015–0019 | Department utilization, room timeline, profile avatars, profile names and removal of holidays |
| 0020–0022 | Import review, learning and approval |
| 0023–0026 | Campus facilities, registrar permissions, venue details and venue QR codes |

- [ ] Run the migration list again. Save the local and remote version columns showing every version from 0001 through 0026 on both sides. Verify the four private Storage buckets exist: `room-photos`, `room-reference`, `building-photos` and `avatars`.
- [ ] For campus-data testing, run `supabase/departments.sql`, `supabase/real-rooms.sql` and `supabase/real-rooms-update.sql` in that order in the staging SQL editor.
- [ ] Create a dedicated first administrator in staging Auth, then run a locally tailored copy of `supabase/bootstrap.sql` with that user's details.

## 3. Configure and deploy the functions

- [ ] Set the following values through staging Edge Function secrets. Store the secret values in the team's secret manager. Record only their names in deployment evidence.

| Purpose | Values |
| --- | --- |
| Frontend origin and email links | `ALLOWED_ORIGIN`, `APP_URL` |
| Model calls | `GEMINI_API_KEY`; the default model is `gemini-2.5-flash` |
| QR presence | Staging test location in `SCHOOL_LAT`, `SCHOOL_LNG`, `SCHOOL_RADIUS_M`, or the approved school network in `SCHOOL_IP_PREFIXES` |
| Email | `GMAIL_USER` and `GMAIL_APP_PASSWORD`, or `RESEND_API_KEY` and `MAIL_FROM` |
| Web push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Scheduled calls | A staging-only `CRON_SECRET`; store the identical value in staging Vault as `cron_secret` |

- [ ] Confirm the hosted functions have their Supabase URL, anon key and service role key. Deploy each of these nine user-authenticated functions with `npx supabase functions deploy <name> --project-ref <staging-ref>`: `walk-in`, `nlp-booking`, `parse-schedule`, `submit-photo`, `import-chat`, `admin-create-user`, `reset-user-password`, `set-user-active`, `change-password`. Verify a real staging user can invoke an allowed function with the project's JWT configuration.
- [ ] Deploy `deliver-notifications` and `purge-photos` individually using the same command with `--no-verify-jwt`. Each checks the cron secret itself. Verify all eleven names in the staging function list.
- [ ] Enable Cron, pg_net and Vault. Set the staging ref in a local copy of `supabase/cron.sql` and run it once in the staging SQL editor. Verify the six active `rw-` jobs, their schedules and their target project.
- [ ] Set the staging frontend's `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` at build time. Run `npm run build`, verify the auth check passes, and host that `dist/` at the staging origin with SPA route fallback.

## 4. Record end-to-end results

For each row record pass, fail or untested, with a timestamp and a staging booking, import or function invocation ID where applicable. Use synthetic records and redact credentials and personal information from evidence.

After deploying the frontend and functions, use the administrator to create separate Registrar, Head of Department and Faculty users, including a second Faculty user from a different department. Set up a test term, a shared room, a department-owned room and its head and deputy.

| Workflow | Expected evidence |
| --- | --- |
| Accounts and roles | Admin creates and resets a test user. The temporary password arrives by email, the user must change it, and each role sees its own workspace. Sign-in offers administrator help. |
| Profile | A user edits their own name and uploads, replaces and removes a JPEG avatar. A second user cannot write into the first user's Storage folder. |
| Overlap and approvals | Two faculty users submit the same shared room and time concurrently. Exactly one reservation remains. An out-of-department request holds the slot while pending; approval confirms it and a separate declined request releases its hold. |
| QR and venues | Scan a printed room QR with a physical phone at the approved location. Confirm the walk-in and time limit. Check a venue reservation, overlap rejection and QR rotation. |
| Booking chat | Send English, Filipino and Taglish requests, inspect the parsed date and time in Asia/Manila, and confirm a selected room against the database. Record clarification or accuracy failures. |
| Schedule import | Upload a synthetic digital PDF and a schedule photo. Confirm the head can review, correct and approve. An unanswered review stays blocked. CSV and a non-schedule photo are rejected. Use the detailed import checklist for the comparison report. |
| Photo review and retention | Submit a post-use test photo, exercise flag, human review and contest. Use a disposable expired photo to confirm a scheduled purge returns success and removes both its Storage object and database row. Verify an unexpired control survives. |
| Delivery and layout | Confirm actual receipt of an email and a push on a subscribed device. Correlate the cron run with its HTTP result and function logs. Check the main workflows at 320, 390 and 430 pixels and on desktop. |

Record unresolved failures before promotion. Building-hours enforcement and the multilingual accuracy benchmark are subsequent work items.
