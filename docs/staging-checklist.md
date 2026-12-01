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
- [ ] For campus-data testing, run `supabase/departments.sql`, `supabase/real-rooms.sql` and `supabase/real-rooms-update.sql` in that order in the staging SQL editor. Migration `0031_rooms_capacity_55.sql` sets existing rooms to the fixed capacity of 55.
- [ ] Create a dedicated first administrator in staging Auth, then run a locally tailored copy of `supabase/bootstrap.sql` with that user's details.

## 3. Configure and deploy the functions

- [ ] Set the following values through staging Edge Function secrets. Store the secret values in the team's secret manager. Record only their names in deployment evidence.

| Purpose | Values |
| --- | --- |
| Frontend origin and email links | `ALLOWED_ORIGIN`, `APP_URL` |
| Model calls | `GEMINI_API_KEY`; set `AI_MODEL_NLP` and `AI_MODEL_VISION` explicitly to stable model IDs that pass their separate accuracy gates; do not rely on the code fallback. For this key, `gemini-2.5-flash` returned 404. `gemini-3.1-flash-lite` scored 54/105 on its first NLP run and 56/105 on a field-level rerun; it is not approved as the NLP/global default. `gemini-3.5-flash` access passed but structured requests timed out and returned HTTP 429s, leaving its accuracy unscored. |
| QR presence | Staging test location in `SCHOOL_LAT`, `SCHOOL_LNG`, `SCHOOL_RADIUS_M`, or the approved school network in `SCHOOL_IP_PREFIXES` |
| Email | Temporary password emails use Vercel plus existing frontend `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, full Workspace `SMTP_USER`, its `SMTP_PASSWORD` App Password, `EMAIL_FROM` and `APP_URL`. Add server-only `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` in Vercel for delivery analytics and scheduled notification email; store the matching cron secret in Supabase Vault and point `supabase/cron.sql` to the Vercel host. Supabase Functions do not send application email. Supabase Auth recovery messages remain on Supabase Auth's configured SMTP. App Passwords require 2-Step Verification and may be restricted by Workspace policy. |
| Web push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Scheduled calls | A staging-only `CRON_SECRET`; store the identical value in Vercel and staging Vault as `cron_secret` |

- [ ] Before deploying AI functions, run `node scripts/check-gemini-model.mjs` from `roomwise/`. It makes one minimal request per distinct configured NLP/vision model, fails on unavailable models (including 404), and never prints the API key. It reads local values from the ignored `.env.local` or the process environment; set the same verified model IDs as Edge Function secrets. This checks model access only, not task accuracy.
- [ ] Separately evaluate booking text (`node scripts/test-nlp-accuracy.mjs --live`, paced at 7 seconds; defaults to the held-out split), schedule-photo reading (`node scripts/test-live-schedule.mjs`), and cleanliness-photo assessment (`node scripts/test-live-cleanliness.mjs`). Set `AI_MODEL_NLP` / `AI_MODEL_VISION` explicitly for these runs. The NLP promotion gate is at least 90% exact date and start-time fields in each language, at least 85% exact overall, all held-out cases scored, and no model/API failures. Use `--split=tune` for prompt tuning and never tune against held-out cases; `--split=all` is for offline diagnostics only. The 2026-11-29 post-prompt `gemini-3.1-flash-lite` held-out run scored 34/36 exact (12/12 English, 11/12 Filipino, 11/12 Taglish) and 10/10 for date and start time in each language. Filipino and Taglish both returned `query` instead of `clarify` for the ambiguous-hour case. One API timeout recovered; all cases were scored. The numerical gate passed, but this is not a clean independent holdout because the prompt was adjusted before splitting and its ambiguity example overlaps that fixture. A fresh focused set of 105 explicit date/time requests is in `scripts/data/nlp-blind-time-eval-v1.mjs`; run it with `NLP_BLIND_MODEL=<stable-model> node scripts/test-nlp-blind-time.mjs`. It measures date, start time and capacity only and does not replace the complete promotion benchmark. The first attempt with `gemini-3.1-flash-lite` timed out on structured requests and was stopped at 15/105; no score was established. Do not promote on access checks or partial results. Before promoting vision, test at least 30 varied schedule images (including non-schedules that must be refused) and 30 labeled, face-free room photos. The user will provide the room-photo dataset; it has not been uploaded. The earlier baseline `gemini-3.1-flash-lite` NLP runs scored 54/105 and 56/105 (date/start below target in every language), schedule 2/2, and cleanliness 2/2; these small synthetic vision fixtures are not a promotion gate. The stronger `gemini-3.5-flash` structured trial encountered timeouts and HTTP 429s before accuracy could be scored. Record model/API failures separately from accuracy mismatches; do not promote based only on access or the current synthetic vision results.

- [ ] Confirm the hosted functions have their Supabase URL, anon key and service role key. Deploy each of these eight user-authenticated functions with `npx supabase functions deploy <name> --project-ref <staging-ref>`: `walk-in`, `nlp-booking`, `parse-schedule`, `submit-photo`, `import-chat`, `admin-create-user`, `set-user-active`, `change-password`. Verify a real staging user can invoke an allowed function with the project's JWT configuration.
- [ ] Deploy `deliver-notifications` and `purge-photos` individually using the same command with `--no-verify-jwt`. Each checks the cron secret itself. Verify all twelve names in the staging function list.
- [ ] Deploy `account-email-webhook` with `--no-verify-jwt`; Resend authenticates it with its Svix signature. Subscribe it to sent, delivered, bounced, failed, complained, and suppressed email events. SMTP sends remain pending because no SMTP delivery webhook is connected.
- [ ] Enable Cron, pg_net and Vault. Set the staging project ref and Vercel host in a local copy of `supabase/cron.sql` and run it once in the staging SQL editor. Verify the seven active `rw-` jobs, their schedules and their target project.
- [ ] Set the staging frontend's `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY` at build time. Run `npm run build`, verify the auth check passes, and host that `dist/` at the staging origin with SPA route fallback.

## 4. Record end-to-end results

For each row record pass, fail or untested, with a timestamp and a staging booking, import or function invocation ID where applicable. Use synthetic records and redact credentials and personal information from evidence.

After deploying the frontend and functions, use the administrator to create separate Registrar, Head of Department and Faculty users, including a second Faculty user from a different department. Set up a test term, a shared room, a department-owned room and its head and deputy.

| Workflow | Expected evidence |
| --- | --- |
| Accounts and roles | Admin creates and resets a test user. The link arrives by email, opens once and expires (30 minutes for a reset, 24 hours for a new account), the user chooses their own password, and each role sees its own workspace. Sign-in offers Forgot password. |
| Profile | A user edits their own name and uploads, replaces and removes a JPEG avatar. A second user cannot write into the first user's Storage folder. |
| Overlap and approvals | Two faculty users submit the same shared room and time concurrently. Exactly one reservation remains. An out-of-department request holds the slot while pending; approval confirms it and a separate declined request releases its hold. |
| QR and venues | Scan a printed room QR with a physical phone at the approved location. Confirm the walk-in and time limit. Check a venue reservation, overlap rejection and QR rotation. |
| Booking chat | Send English, Filipino and Taglish requests, inspect the parsed date and time in Asia/Manila, and confirm a selected room against the database. Record clarification or accuracy failures. |
| Schedule import | Upload a synthetic digital PDF and a schedule photo. Confirm the head can review, correct and approve. An unanswered review stays blocked. CSV and a non-schedule photo are rejected. Use the detailed import checklist for the comparison report. |
| Photo review and retention | Submit a post-use test photo, exercise flag, human review and contest. Use a disposable expired photo to confirm a scheduled purge returns success and removes both its Storage object and database row. Verify an unexpired control survives. |
| Delivery and layout | Confirm actual receipt of an email and a push on a subscribed device. Correlate the cron run with its HTTP result and function logs. Check the main workflows at 320, 390 and 430 pixels and on desktop. |

Record unresolved failures before promotion. Building-hours enforcement and the multilingual accuracy benchmark are subsequent work items.
