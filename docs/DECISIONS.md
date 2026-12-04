# RoomWise decisions

Read at the start of every session. Append whenever a decision is made or the spec changes.

## A. Decisions the user made

| Date | Decision |
|---|---|
| 2026-12-04 | **Schedule-to-Faculty matching:** during schedule import, normalize each instructor name and match only a unique active Faculty account in the importing department. The Head of Department reviews the match before confirming and can leave a class unassigned. Ambiguous, unmatched, and missing names remain unassigned; do not create accounts. Save the instructor account separately from the importing Head so assigned Faculty see the class in My Bookings, their dashboard, and their room timeline. |
| 2026-12-04 | **Head of Department Analytics:** keep the existing Analytics route and show a department operations view with date range and academic-term date filters, Faculty status and per-Faculty bookings/classes/hours, confirmed class sessions by weekday, room utilization and use, and room-request outcomes/turnaround. Faculty names are visible only to a Head of Department for their own department through a role-checked database function. Registrar and Super Administrator analytics remain campus aggregates without personal names. |
| 2026-12-04 | **Department Head role alignment (amends the 2026-12-01 Users decision):** Registrar head/deputy assignments are the source of truth for `dept_head`. Assigning a person as a department head or deputy grants the role; removing their final assignment removes it. The Registrar picker offers active Faculty, including Super Administrators who also hold Faculty. Super Administrator can manage other roles, but cannot manually grant this managed role through user editing, account creation, or bulk import. |
| 2026-12-04 | **QR scan booking choices:** after scanning, Faculty and Heads see the scanned room's day/week timeline and choose Book now (existing presence-checked walk-in) or Book for later (existing booking confirmation). If the room cannot serve the requested interval, show alternatives from `assistant_find_rooms`/`find_rooms`, ranked by live availability and existing room-fit rules; the user confirms before any booking. Non-booking roles retain status-only access. |
| 2026-12-04 | **Floor plan import and 3D campus connection:** add Registrar import of PNG, JPEG, or WebP floor plan images (10 MB maximum) as a tracing underlay; provide geometric enclosed-area detection with manual review and top-to-bottom room assignment; publish the reviewed layout into the 3D campus model; show each room's existing reference photo in the 3D room detail. CAD conversion and room-label recognition are not included. |
| 2026-12-02 | **SMTP mailer behavior:** align RoomWise's Vercel mailer with the sibling `scheduling` app: require `SMTP_HOST`, default to port 587, cache the Nodemailer transport, and use SMTP authentication when both `SMTP_USER` and `SMTP_PASSWORD` are present. Permit no-auth only for a relay configured to allow it; preserve password emails and the existing verified Supabase Auth forgot-password flow. |
| 2026-12-01 | **Application email sending outside Supabase Functions:** Vercel API routes send account credentials, password-change notices and scheduled notification emails through Workspace Gmail SMTP. Supabase Functions retain account/password business logic and Web Push delivery, but send no application email. Supabase Auth recovery messages remain on Supabase Auth's configured SMTP. |
| 2026-12-01 | **Workspace Gmail delivery:** use the existing Vercel SMTP relay with Google Workspace Gmail (`smtp.gmail.com`, port 465), authenticated by the full Workspace mailbox and its App Password. Keep mailbox credentials in Vercel and the relay URL/shared secret in Supabase function secrets. Reject invalid SMTP ports and log safe failure categories so `Declined` attempts can be diagnosed without exposing credentials or message content. |
| 2026-12-01 | **Password recovery (amends the 2026-11-19 auth rule):** add a Forgot password action to Sign in, send a Supabase recovery email without revealing whether an account exists, and let the user set a new password only within a verified recovery session. Keep accounts admin-created and retain admin-issued temporary password resets; no registration, magic link or social login. |
| 2026-12-01 | **Fixed room capacity:** all existing rooms, including inactive/demo rooms, and all newly created or bulk-imported rooms must have capacity 55. The Registrar cannot override the fixed capacity in the room editor; a database migration updates existing records. |
| 2026-12-01 | **Booking outlook redesign:** show demand and no-show estimates in separate metric cards, explain sample thresholds in empty states, and isolate the AI summary action/result/error beneath them. Keep existing analytics calculations and summary endpoint; on AI failure, preserve the metrics and offer a retry. Stack the cards on narrow screens. |
| 2026-12-01 | **SMTP configuration:** read the existing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM` variables in the shared mailer for SMTP delivery. Production Edge Functions need the same values configured as Supabase secrets; Vite's `.env.local` does not populate deployed function secrets. SMTP provider acceptance remains Pending in delivery analytics without a delivery webhook. |
| 2026-12-01 | **Account name fields (amends the same-day Users redesign):** collect Last name and Given name as required fields, with an optional Middle initial, in single-account creation and the new bulk-import template. Store the existing `full_name` value as `Last, Given M.`; continue accepting legacy bulk-import files with a single Name column. |
| 2026-12-01 | **Users and account-email redesign:** make the Users directory the primary view; offer single-user creation and CSV/Excel bulk import; require each imported row's department, group results by department, and default missing roles to Faculty. Keep one ordinary Name field (middle initial optional), sort newly created accounts first, and show per-account email status. Track account credential email delivery as Success, Pending, or Declined; expose aggregate counts, success rate, and department breakdown in admin Analytics. Resend delivery events are signature-verified; SMTP/Gmail acceptance stays Pending because it has no delivery webhook integration. Temporary passwords from bulk-created accounts are available once in a private CSV download. |
| 2026-11-19 | The project folder was empty, so RoomWise is built from scratch (no existing stack, routes or auth to preserve). |
| 2026-11-19 | Stack: Vite + React + TypeScript SPA, React Router, TanStack Query, Zod, Tailwind (design tokens), Phosphor icons, Inter, `vite-plugin-pwa`; Supabase (Postgres + `btree_gist`, RLS, Auth, Storage, Edge Functions). All trusted logic and all Claude calls run server-side. No Next.js. |
| 2026-11-19 | Build order chosen by the user: QR walk-in, then role dashboards and screens, then auto-find / waitlist / recurrence / notification delivery, then the three AI features (NLP chat, schedule import, photo check). |
| 2026-11-19 | `CLAUDE.md` adopted as the binding project instructions (question protocol, spec-is-law, honest reporting). |
| 2026-11-19 | Replied "go" to the recommendations: (1) use a **real Supabase project** for the live check, (2) **approve** `qrcode`, `read-excel-file` (+ dev-only `write-excel-file`), `@anthropic-ai/sdk`, `imagescript`, and **add `qr-scanner`** (MIT) so iPhones can scan, (3) **keep defaults 1-14** in section B. |
| 2026-11-19 | Replied "go" to adding migration `0006` that locks down function access (anonymous visitors run nothing; internal helpers system-only). |
| 2026-11-19 | Chose **option B** for sign-in: a **developer-only sign-in page** (appears only under `npm run dev`, excluded from production builds) with a test account `superadmin@gsct.com`. This is a deliberate, narrow **amendment of the spec rule "never add authentication screens"** (also written into `CLAUDE.md` section 6). Questions 2 and 3 were not answered, so my recommendations apply: the test account has all four roles (head of Computer Science), and this project is treated as testing-only. The password is never stored in the repo. |
| 2026-11-19 | **Brand:** the Granby Colleges of Science and Technology seal (cut out of the campus photo you supplied; the two attachments were byte-identical) is now the app logo in the top bar, the browser-tab icon and the installed-app icons, next to the "RoomWise" wordmark. The hero illustration is unchanged (a photo hero would need a spec amendment). The 1.7 MB source photo is kept in `design/brand/` and is **not shipped**; regenerate the images with `node scripts/make-brand.mjs`. |
| 2026-11-19 | Answers on the open items: **(8)** yes, the test account `superadmin@gsct.com` will be deleted before real use. **(9)** yes, the school will supply the original seal file. **Design images:** yes, the two reference images will be supplied. **(5)** direction from the user: **the admin gives credentials to users and faculty** (no self-service accounts); a recommendation on the exact design was requested. **(7)** a recommendation on what each role may see was requested. Both recommendations are awaiting approval before any code. |
| 2026-11-19 | Replied "go" to both recommendations, item 7 first. **(5) Sign-in, spec amended:** exactly two auth screens, **Sign in** and **Change password** (forced at first sign-in); accounts are created by an admin with a generated temporary password shown once; the admin resets forgotten passwords; deactivating a user also blocks their Supabase login; still no registration or forgot-password screens. This **replaces** the earlier dev-only sign-in page. **(7) Privacy:** people see only what their job needs (own bookings; approvers/owning heads/registrar-for-shared-rooms see theirs; names only where needed; **email visible to the admin only**; admin sees no bookings; audit log split by role), and My Bookings now shows only your own. Implemented in migrations `0007` and `0008`. |
| 2026-11-27 | **Schedule import accuracy plan** (Stages 1 to 14): line-based PDF reader with `pdfjs-dist` in the browser plus the existing AI reader as a second opinion; extend the existing import (migration `0020_import_review.sql`: `extracted`, `import_issues`, `import_aliases`, `import_rules`); side-by-side review, comparison PDF and chat with the Head of Department. **Exemption to CLAUDE.md section 9 (option A):** instructor names and section codes are stored for import checking only, visible only to the importing head. The real PDF and expected result live in `scripts/fixtures/` and are git-ignored. |
| 2026-11-27 | **Schedule rooms added** (user: "Annex is the building"): GA Complab (`GA-COMPLAB`, Building A, floor 3), Annex Complab (`ANNEX-COMPLAB`) and Annex AVR (`ANNEX-AVR`, both Annex, floor 1), capacity 50, College of Informatics and Computing Sciences rooms; the Annex building is active again (its demo rooms stay off). Floors are placeholders for the Registrar to correct. Matching rule: instructor names that differ only by a middle initial are the same person; any non-exact subject match is shown in yellow for the head to confirm once. |
| 2026-11-27 | **Comparison report (Stage 8), option B:** the import comparison report is a `PrintSheet` (header, one numbered difference table grouped by section, footer) followed by side-by-side pages (original page with numbered marks, imported page redrawn with the same numbers) for sections with problems. Narrow exception to the one-table print rule, recorded in CLAUDE.md section 9. Output stays the browser print dialog (Save as PDF); no PDF library. Two versions: before review and after approval (with status and change log). |
| 2026-11-27 | **Schedule import sources (spec amended, CLAUDE.md feature 1):** Excel, CSV and manual entry are permanently removed from schedule import (CSV template, spreadsheet AI path and Add a class removed). Photos are read by the AI only when the AI judges the photo to be a class schedule; otherwise the server returns `not_schedule` and nothing is shown. Digital PDFs go to the new side-by-side review (Stage 9): third panel is a list of problems with answer buttons; phones use tabs (Problems, In the PDF, Imported), tablets stack, desktop shows three columns. Bulk room import (Buildings) keeps its CSV and Excel upload. |
| 2026-11-27 | **Typed corrections (Stage 11), user replied "go":** the AI (Edge Function `import-chat`, Dept. Heads only, 10 per minute and 200 per day, kind `import_chat`) receives only the typed sentence plus section codes, subject codes and titles, and room codes, never the instructor list; names typed by the head are matched in the browser against names already imported. Five actions (move room, same person, same subject, room rule for future imports, keep as printed), each previewed and applied only on Confirm. Changing days or times is refused. English, Filipino and Taglish understood; replies in English. If the AI is down, the answer buttons still work. |
| 2026-11-27 | **Learning loop (Stage 12):** saved aliases (rooms, subjects, instructors) and room rules are applied before matching; "keep as printed" answers on a subject's weekly hours or an unscheduled subject become rules (`accept_hours`, `accept_unscheduled`) that answer the same question next time. Clashes, capacity and TBA are never learned. Every reused answer is shown ("Used N saved answers", "Saved answer from Nov 27") and can be undone for that import. Heads manage saved answers in a collapsed Saved answers panel on the Schedule page (edit, forget, switch rules on or off); migration `0021_import_learning.sql` adds the audited, head-only `update_import_alias` and `delete_import_alias`. |
| 2026-11-27 | **Approve and save (Stage 13):** the database refuses to confirm an import whose saved review still has an open question (trigger `schedule_import_answered`, migration `0022_import_approval.sql`); the refusal rolls back every booking of that confirm, and `reviewed_at` is stamped on success. Confirm stays locked on screen until the review is saved (with Try again). After booking, the head can print the Approved comparison report (results, changes, dated change log with the head's name). Booking still runs only through `confirm_schedule_import` -> `book_room`. |
| 2026-11-27 | **Release checks (Stage 14):** `npm run test:import` runs every import suite plus the accuracy report (all fields 100% on the real PDF). Two stale tests fixed to match recorded decisions: the department test now expects the four colleges with programs (decision 2026-11-23), and the bulk QR browser test opens the QR export from the Export menu. The AI model question was answered the same day (next row). |
| 2026-11-27 | **Three answers from the user:** (1) AI model is `gemini-2.5-flash` (the code was right; this log and the two AI tests were stale and are fixed, 55 of 55 pass). (2) **"GA Complab" is room GA-310**, one room: the separate `GA-COMPLAB` room is removed, GA-310's name becomes "GA-310 Computer laboratory 1 (GA Complab)" so schedule imports match it, and the comparison does not count the mapping as a change. Annex Complab and Annex AVR stay as their own Annex rooms. (3) **Every room's capacity is 55** (supersedes 50 from 2026-11-26): BSIT-1A's 52 students now fit, so that problem is gone (46 known problems, 16 must fix and 30 to check). Existing databases get both through `supabase/real-rooms-update.sql` (capacity 30, 40 or 50 becomes 55; the GA-310 name, only if the Registrar has not renamed it). |

| 2026-11-29 | **AI model evaluation:** the key's model list includes `gemini-2.5-flash` and `gemini-3.1-flash-lite`. A minimal GenerateContent request returned HTTP 404 for `gemini-2.5-flash`; `gemini-3.1-flash-lite` passed access checks. On synthetic live benchmarks, `gemini-3.1-flash-lite` scored 54/105 exact for booking NLP (English 21/35, Filipino 22/35, Taglish 11/35; 51 accuracy mismatches, 0 final model/API failures), 2/2 for schedule-photo reading, and 2/2 for cleanliness assessment. One transient timeout was logged during NLP and recovered by the runner. The schedule and cleanliness fixtures are synthetic, and the cleanliness images are illustrations, so these results do not establish production accuracy. **Promotion target:** at least 90% exact date and start-time fields in each language, and at least 85% exact overall, with all cases scored and no model/API failures. **Keep the global fallback unchanged**: the accessible candidate is not accurate enough for NLP, while the existing fallback returns 404 for this key. Keep per-feature model overrides; `gemini-3.1-flash-lite` is only a promising vision candidate pending representative evaluation and staging verification. |
| 2026-11-29 | **Field-level NLP report and stronger-model trial:** a repeat run of `gemini-3.1-flash-lite` scored 56/105 exact (English 24/35, Filipino 21/35, Taglish 11/35; 49 accuracy mismatches, 0 model/API failures), versus 54/105 on the first run. Field exactness by language (English / Filipino / Taglish; 25 expected-query cases each): date 16/25, 14/25, 8/25; start 16/25, 13/25, 8/25; end 16/25, 13/25, 8/25; capacity 21/25, 20/25, 21/25; equipment 23/25, 22/25, 20/25; building 25/25, 24/25, 24/25. The critical date/start thresholds fail in every language. The key's model endpoint listed `gemini-3.5-flash`; its minimal access check passed with a larger output budget, but structured calls timed out and then returned repeated HTTP 429s. The 105-case trial was stopped before a usable accuracy score. `gemini-2.5-pro` also returned 404. No available candidate has passed the NLP promotion gate; do not promote or deploy based on the partial 3.5-flash result. |
| 2026-11-29 | **NLP prompt adjustment after field-level review:** clarified that explicit date and start time should not trigger clarification or requests for optional filters; added direct Filipino clock examples and specified that "mamayang gabi" needs an exact time. This is a prompt-only change; the recorded 3.1 field scores are the pre-change baseline. Re-run the live field benchmark before deciding whether deterministic parsing is still needed or promoting any model. |
| 2026-11-29 | **NLP benchmark diagnostics and holdout:** split the 35 booking scenarios into 23 tuning scenarios (69 language utterances) and 12 held-out scenarios (36 utterances, with 10 query scenarios per language). Live runs default to the held-out split; only held-out results count toward the promotion gate. Tuning runs use `--split=tune`; offline fixture validation can use `--split=all`. Accuracy mismatches now include expected and actual response types, and every clarify response prints the source text and exact question. Do not tune the prompt against held-out results. |
| 2026-11-29 | **Live `gemini-3.1-flash-lite` held-out run after the prompt adjustment:** 34/36 exact (English 12/12, Filipino 11/12, Taglish 11/12); date and start time were each 10/10 in all three languages. Two response-type mismatches: `ambiguous-hour` returned `query` rather than `clarify` in Filipino and Taglish. English clarified with “Is that 7 AM or 7 PM?” One transient API timeout was logged; all 36 cases were scored and there were no terminal model/API failures. The numerical promotion gate passed (94.4% exact, critical fields 100%), but do not promote on this result alone: the prompt had already been adjusted using the full fixture set before the split, and its ambiguity example overlaps the held-out scenario, so this is not a clean independent holdout. Do not tune against these results; establish a genuinely untouched evaluation set before making a promotion decision. |

## B. Defaults Claude chose without asking (ratified by the user on 2026-11-19; reverse any time)

These were made before `CLAUDE.md` existed. Each is easy to change.

| # | Default | Where |
|---|---|---|
| 1 | Email provider is **Resend** (HTTP API). | `supabase/functions/deliver-notifications` |
| 2 | Utilization is measured against **7:00 AM-7:00 PM, every day** (Sundays included, so Sunday reads low). | `0003_dashboards_admin.sql` |
| 3 | Recurring ad hoc bookings skip **holidays only**, not exam weeks. (Schedule import skips both.) | `book_recurring` |
| 4 | **Registrars can book** rooms (only Admin is barred). | `book_room` |
| 5 | The code fallback remains **`gemini-2.5-flash`** (Gemini REST client, secret `GEMINI_API_KEY`; confirmed by the user 2026-11-27, replacing the earlier `claude-opus-5-5` default); override with `AI_MODEL`, `AI_MODEL_NLP`, `AI_MODEL_VISION`. A live check for this key returned 404. `gemini-3.1-flash-lite` passed synthetic schedule and cleanliness checks but scored only 54/105 for booking NLP, so it is not approved as a global or NLP default. Keep staging on explicitly verified per-task overrides and require representative accuracy checks before promotion. | `_shared/ai.ts` |
| 6 | Photo window: from 10 min before the booking ends until **6 h after**, only for bookings you checked in to. Retention default **60 days** (clamped 30-90). | `0005_ai_features.sql`, `submit-photo` |
| 7 | Photos are sent to the AI **before** faces are blurred (the AI locates the faces); only the blurred copy is stored. | `submit-photo` |
| 8 | If the AI is down, photo submission is **refused** (nothing stored) rather than stored unblurred. | `submit-photo` |
| 9 | A class schedule **replaces ad hoc bookings** in its way (owners notified); it never replaces another class or event, and a request still needing approval never replaces anyone. | `confirm_schedule_import` |
| 10 | One approval decision covers a **whole recurring series** (and a whole imported class across the semester). | `decide_booking` |
| 11 | "Re-run when a room becomes unavailable / is released" = **notify + tap to re-run**, not an automatic silent re-search. | `room_unavailable` trigger, Notifications |
| 12 | AI rate limits: chat 10/min and 200/day; schedule 5/min and 40/day; photo 4/min and 30/day per user. | Edge Functions |
| 13 | Room types: classroom, lecture hall, laboratory, computer lab, conference room, auditorium, other. | `0005_ai_features.sql` |
| 14 | A new account starts with **no roles** ("awaiting a role"); an admin assigns them. | `0003_dashboards_admin.sql` |

## C. Spec deviations and open items (need a ruling)

| # | Item | Status |
|---|---|---|
| 1 | **Dependencies added without asking** (spec section 2): `qrcode` (room QR images), `read-excel-file` (+ `write-excel-file` dev-only, for tests), `@anthropic-ai/sdk` (removed 2026-11-29 after Gemini REST migration), `imagescript` (MIT option of its dual license). | Additions approved 2026-11-19; SDK removal approved 2026-11-29 |
| 2 | **QR scanning** now uses the `qr-scanner` library (MIT, loaded only on the scan screen), approved 2026-11-19. The scanned value is accepted only if `src/lib/qr.ts` recognises it as one of our own room links. | Resolved |
| 3 | **Design references:** the mobile layout reference was received on 2026-11-20; the written blue color tokens remain authoritative. On 2026-11-20 the faculty redesign was checked in Chrome at 320 / 390 / 430 / 768 / 1440px using browser-only data and authentication fixtures. Screenshots are in `artifacts/dashboard/`; the supplied mobile reference has since been used to refine the layout, with updated screenshots named `reference-*.png`. | Mobile reference implemented; separate palette image not supplied |
| 4 | **Live database and production AI accuracy remain unverified:** synthetic live checks for `gemini-3.1-flash-lite` scored NLP 54/105, schedule-photo 2/2, and cleanliness 2/2. The vision fixtures are synthetic (cleanliness images are illustrations); NLP accuracy is inadequate for promotion. `gemini-2.5-flash` returned 404 for this key. The user will provide a face-free, labeled room-photo set; it has not been uploaded. No live database call was run. | Open |
| 5 | **How real users sign in.** Decided and built: admin-issued temporary passwords, a Sign in screen, a forced Change password at first login, admin reset, login blocked on deactivation. | Resolved (code written and tested; needs deploy: `db push` + new functions) |
| 9 | **Seal quality:** in the supplied photo the seal is already a semi-transparent watermark over the sky, so the logo looks pale and the colours are muddy. Ask the school for the original seal file (a PNG with a transparent background, or a vector) and I will swap it in. | User will supply the file |
| 10 | **Existing sessions after a password reset or deactivation** stay valid until their access token expires (about an hour) or they sign out; new sign-ins are blocked immediately. Supabase has no "revoke all sessions for user X" call in the admin API. | Known limitation |
| 8 | **Delete the test account before real use:** `superadmin@gsct.com` holds every role and was given a weak, guessable password. Remove it (Authentication -> Users -> delete) before real staff use this project, or move to a fresh production project. | Confirmed by user: will be deleted before launch |
| 6 | **Function access hole (found 2026-11-19 by probing the live project):** anonymous visitors holding the public key could run every public database function, e.g. read all room availability, and `notify()`/`audit()` were never restricted. Also a possible duplicate `find_rooms` (HTTP 300). Fixed in migration `0006` plus the `lock_down_functions()` convention. | Written and tested (129 tests); **you must run `npx supabase db push`**, then I re-probe |
| 7 | **Privacy:** people now see only what they need (migration `0007`); emails admin-only; My Bookings fixed. | Resolved (code written and tested; needs `db push`) |
| 11 | **2026-11-20, merged Buildings + Rooms (user: "Go"):** one registrar section (nav Home, Buildings, Departments; `/rooms` redirects). New rooms start **Unassigned** and are not bookable until a designation is chosen. Built in two phases: A (data model, screens, edit/archive, floors, building photo, opening hours) and B (busy-times timetable, CSV import, CSV and print/PDF export). Opening hours currently only feed utilization; **enforcing them in booking and search is a deliberate follow-up.** Hazard: re-running the older 0006 restores its old `lock_down_functions` list, so re-run 0009's last lines afterwards. | Built; migration 0009 must be applied to the live project |
| 12 | **2026-11-20, Dept. Head gets Scan QR in the nav** (user noticed a head had no way to scan; the spec gives heads all Faculty abilities, and `/scan` already allowed them). Spec section 5 head nav is now Home, Approvals, Schedule, Book, Scan QR, Mine. | Done |

## 2026-11-20: Faculty dashboard redesign

The user requested the existing faculty dashboard be redesigned around the supplied mobile layout description and exact royal-blue design tokens. The attachment contains text only; neither reference image was attached. Implemented from that written specification, keeping the existing school seal, real Supabase queries, authentication screens, routes, and booking functions. No dependencies, migrations, or deployment added.

The mobile header now centers the full RoomWise wordmark even at 320px; workspace switching moves into the accessible mobile menu, while remaining in the desktop header. The menu reuses Dialog for focus containment, Escape dismissal, and focus restoration. The dashboard has a two-line greeting, a flat campus SVG, a linked floating booking card, two-column statistics, booking/scanning actions, compact current room statuses, and desktop columns. Errors show unavailable statistics instead of misleading zeros. A browser check uncovered PostgreSQL hour-only timezone offsets causing Invalid Date in the existing range formatter; those are normalized and covered by scripts/test-format.mjs.

Validation: production build (including TypeScript), 171 database tests, 31 authentication tests, 54 AI/QR logic tests, 20 campus UI-logic tests, and seven date-format cases (including unquoted booking-confirmation ranges). Chrome layout checks and navigation checks (search, QR, bookings, notifications, direct room booking) use test fixtures rather than live services. Actual camera scanning, live notifications, and production Supabase booking writes remain unverified. There is no lint script configured.

## 2026-11-20: Supplied mobile reference

The user supplied the first mobile reference (green illustrated university dashboard) and requested that appearance. Its structure and proportions now guide the faculty dashboard: curved hero top, angled campus facade on the right, left booking icon, tighter floating booking card, compact two-column statistics, and closely spaced actions. The original explicit instruction to use royal blue rather than the reference green remains in effect. Room availability remains below the actions as originally requested. The original illustration is retained for other role dashboards; the faculty dashboard uses its own reusable SVG export.

Validation for this visual refinement: `npm run build` (TypeScript and production assets), Chrome at 320 / 390 / 430 / 768 / 1440px, long-name/department wrapping at 320px, no horizontal overflow, booking-card overlap, two-column statistics, and no browser runtime errors. Screenshots: `artifacts/dashboard/reference-*.png`. Browser tests use isolated data/authentication fixtures; no live backend writes or camera checks were performed. Responses should remain in English per the user's language preference.

## 2026-11-20: Department Head redesign approved

The user replied "Go" to the recommended Department Head redesign: a shorter blue department header, aligned desktop grid, larger statistics with reporting periods, Review approvals / Manage schedule actions, pending approvals and schedule status before utilization, useful empty states, grouped desktop navigation, and the label My Bookings replacing Mine. This changes the Head presentation only; existing routes, role permissions, booking functions, and authentication remain intact.

Implementation: HeadDashboard uses a dedicated responsive layout scoped by `.head-*` styles. Its pending queue preview shares `src/hooks/useApprovals.ts` with the existing Approvals decision screen; the query and recurring-series grouping are preserved, with periodic refresh and a defensive null-relation check. The preview links to the existing review workflow; it does not bypass decision handling. Metrics use the existing head_dashboard RPC; no production figures are hardcoded. Zero utilization shows an explicit empty state. Department and personal booking links are grouped on desktop; all six mobile destinations remain available with readable wrapping labels.

Validation: `npm run build` (including TypeScript); 171 database, 31 authentication, 54 AI/QR, 20 campus logic, and seven date-format cases passed. Chrome checked 320 / 390 / 430 / 768 / 1280 / 1920px with isolated authentication/data fixtures: no horizontal overflow, aligned desktop columns, correct responsive statistics grid, empty/active/error/loading/queue-error/long-department/no-room states, recurring queue grouping, approving a series and refreshing the queue, and schedule/photo navigation. Screenshots are in `artifacts/head-dashboard/`. No live Supabase writes, camera tests, deployment, or new dependencies. No lint script is configured.

## 2026-11-20: Consistent sizing across all workspaces

The user requested the sizing update extend to Admin, Registrar, Department Head, and Faculty. Shared workspace sizing now uses 1600px maximum widths for dashboards and management screens, 1200px for task/list/form screens, and 800px for camera/photo tasks, with 16px mobile and 32px desktop horizontal padding. Admin and Registrar headers now share the content's width instead of spanning beyond a narrow floating content column. Faculty's desktop maximum width matches the other dashboards while preserving the supplied mobile reference structure.

Shared controls use 16px form text and at least 44px button height inside authenticated workspaces. Desktop body/supporting text, section headings, card padding, dashboard metric values, charts, role switcher, and dialogs have larger sizing. Building action groups wrap on mobile; explicit filter widths prevent conflicting full-width form styles from stretching desktop filters. Authentication screens were not redesigned; their shared components inherit the common control and heading styles.

Validation: production build/TypeScript and all 283 existing cases passed. Browser checks used isolated authentication/data fixtures for all four dashboards at 320, 390, 430, 768, 1280, and 1920px; supporting screens at 320 and 1440px; form font size, button heights, desktop header alignment, and dialog size/Escape dismissal. Supporting screens included Users, Buildings and building detail, Departments, Calendar, photo review, Approvals, Schedule, booking search/history, Notifications, and QR scanning. Screenshots are in `artifacts/workspace-sizing/`. No production data was hardcoded, no dependencies or migrations were added, and no live service writes or physical-camera checks were performed. No lint script is configured.

## 2026-11-20: Buildings campus directory approved

The user replied "Go" to the proposed campus directory redesign. Buildings now defaults to a compact desktop table with stacked mobile rows; an explicitly saved card preference remains respected. The card view is retained, with actual photos only and a small building icon when no photo is present. A quiet summary line replaces statistic tiles. Add building is the primary blue action. Import rooms, filtered spreadsheet export, and print/PDF are under More actions; labeled per-building disclosures expose Edit building and View floors and rooms. Search (including rooms), purpose/status filters, sorting, CRUD dialogs, import, export, and printing remain intact. Operational status uses plain labels and small meaningful dots. Loading/errors do not display misleading zero summaries; no-match results offer Clear filters.

Building detail omits its empty photo placeholder and adds live room status from the existing room_status_now RPC. Each room has direct View / Print QR code access. The shared QrPanel generates a higher-resolution QR with a four-module quiet zone, handles QR/typed-code loading errors and retry, and ignores superseded responses so an old read cannot overwrite a regenerated QR. QR creation and revocation continue through existing authorized RPCs. Printing creates an isolated A5 room sign using DOM text nodes for room details, includes the existing signed QR and typed code, and restores focus to the initiating button. No schema, permissions, booking rules, dependencies, or deployments changed.

Validation: production build/TypeScript and all 283 existing tests passed. Browser fixtures checked 320 / 390 / 430 / 768 / 1024 / 1280 / 1920px, empty/error/loading/long-name states, search/filter/reset, keyboard disclosure/Escape, saved view preference, CSV download, print stylesheet, add/edit/import dialogs, direct room QR, decoding the generated QR with the installed scanner, isolated print-sign contents, regeneration, QR error/retry, and a delayed stale QR response after regeneration. No browser runtime errors in the completed checks. Printing was intercepted for testing; physical printer/camera tests and live service writes remain unverified. Screenshots: `artifacts/buildings-directory/`.

## 2026-11-20: Bulk room QR export per building

The user requested bulk export of the QR codes for every room in a building. Building detail now has Export room QR codes. The dialog prepares all active rooms across every floor, regardless of the page's current search/status filters; archived rooms are explicitly excluded. Room data is refreshed and paginated with exact counts so a server page-size limit cannot silently truncate the export. Labels are sorted by floor and room code and include building, floor, room number/name, signed QR, and typed fallback code. Existing authorized room_qr_link RPCs generate the signed links; no new database functions or dependencies were added.

Exports: Download QR sheet saves a self-contained HTML file with embedded images that opens offline. Print / Save PDF renders an isolated A4 sheet with two columns and labels kept together across page breaks. Generation uses at most four concurrent room RPCs, shows progress, reports individual room failures, and blocks downloading/printing until the entire sheet is complete. Generate again refreshes the full sheet; closing the dialog discards late results. The shared printDocument helper waits for images and restores focus; single-room printing remains available.

Validation: production build/TypeScript, all 283 existing tests, existing directory/individual-QR browser regressions, and scripts/test-bulk-qr-browser.mjs passed. Bulk browser fixtures covered a nine-room building split across three server pages, building/active scoping, independence from page filters, concurrency limit, decoding all nine distinct QR images, standalone HTML contents, A4 PDF rendering, isolated print contents and focus, preview at 320/390/430/768/1440px, partial failure and retry, empty/API-error states, and closing during generation. Screenshots and a fixture PDF are in artifacts/bulk-room-qr/. Physical printing/camera use and live service writes remain unverified.

## 2026-11-21: Buildings readability and navigation improvements

The user approved the proposed interface recommendations with "Go do that". Buildings now uses the available content width, larger typography, a four-metric campus summary with an operational overview, and a responsive card grid. This supersedes the earlier quiet-summary-line and plain-status-label presentation decisions. Building cards and list rows expose a direct View floors & rooms link; editing uses a compact, labeled overflow menu. Missing locations offer Add location through the existing edit dialog. Directory tools retains import, filtered CSV export, and printing, while active filters can be cleared from the toolbar. The existing default list view and saved card/list preference remain respected.

The shared sidebar has larger navigation targets and a grouped account area with the signed-in user's name and current workspace. Existing routes, data fetching, authorization, booking behavior, and database schema are preserved. No dependencies or deployment were added.

Validation: production build (including TypeScript) and all 20 campus UI logic tests passed. Browser fixtures checked list layouts at 320/390/430/768/1024/1280/1920px; card layouts at 320/390/768/1024/1280/1920px; direct building navigation; Add location editing; and compact menus, including visibility of the last table row's edit menu. Screenshots are in artifacts/buildings-directory/cards-redesign-*.png. Browser fixtures use mocked authentication and campus data, with no live service writes.

## 2026-11-21: Enterprise administration overview redesign

The user's complete redesign brief authorizes the compact administrative overview and shared visual system. The facility dashboard is the existing Registrar workspace used by the Super Admin profile: Home, Buildings, and Departments remain its navigation items. Admin-only accounts retain their Users workspace and permissions. No authorization, routing destinations, database schema, or API contracts changed.

RegistrarDashboard now has a compact Overview heading, current date (Asia/Taipei), role indicator, four linked inventory metrics, supported facility alerts, building utilization with live occupancy, an accessible 24-hour booking activity chart, and an ID-joined least-used-room table. Uses the existing registrar_dashboard, room_utilization, room_status_now, buildings, rooms, and departments reads. Facility checks additionally identify active buildings without active rooms, rooms missing required setup details, and departments without assigned active rooms. Reference-data errors or incomplete inventories cannot produce an all-clear state. Chart tooltips support hover, focus, touch, and Escape. Room utilization refreshes every minute on this dashboard through an optional existing-hook argument; other callers retain their prior refresh behavior.

The existing analytics support a fixed 30-day window, so there is no nonfunctional range selector. Existing APIs do not supply historical per-room booking counts, so the Bookings column explicitly shows unavailable rather than inferring counts from percentages or restricted booking records. Empty/missing hourly data produces an honest unavailable/no-activity state, and absent room readings are never coerced to 0%. Utilization and occupancy are labeled separately. No scheduling-conflict alert is fabricated from insufficient data.

AppShell has a 240px sidebar, restrained active states, route breadcrumbs, existing workspace switcher or role indicator, unread notifications, and a functional profile dropdown. The existing mobile menu and role-specific navigation remain available. Both administrative overview screens use the compact OverviewHeader. The palette, borders, card/button radii, and shared surfaces follow the requested institutional visual direction. No dependencies, images, or live service writes were introduced.

Validation: production build/TypeScript, campus logic tests, overview data-safety tests, and isolated browser fixtures. New scripts: scripts/test-overview.mjs and scripts/test-overview-browser.mjs. Browser coverage includes 320/390/768/1024/1280/1440/1920px, chart interactions, real navigation, profile menu/Escape, refresh, notifications, mobile menu, duplicate room names joined by ID, unavailable/zero/missing analytics, partial API errors, long names, loading, and admin-only permissions. Screenshots: artifacts/overview-redesign/. Fixtures mock all authentication and API responses; live database writes are not part of this verification.

## 2026-11-21: Professional Buildings directory composition

The user supplied the Professional Buildings Dashboard Redesign brief and requested implementation in the existing project. The Buildings page now has a compact cohesive metric strip with Total buildings, Total floors, Total rooms, and Total seat capacity, followed by a unified two-row directory toolbar. The operational summary remains a supporting line. Existing totals and per-building metrics are derived from the original hooks and campus helpers; the supplied sample values are used only in isolated browser fixtures.

Cards are structured property entries: neutral 40px building icons, prominent names, restrained codes/location metadata, compact contextual edit menus, plain operational status with a meaningful dot, purpose text, separated floor/room/seat columns, and a consistent operating-hours/navigation footer. Shared BuildingMetrics and OperatingHours components keep card and mobile-list formatting consistent. List view remains available, and the original default and saved view preferences are unchanged. Card grids use available width with compact padding, thin borders, eight-pixel radii, and no hover shadows. Search/filter/sort/view controls share a 44px height. Mobile layouts stack entries and wrap controls without viewport overflow.

The existing Phosphor icons are retained for consistency and to avoid an unnecessary dependency. The shared logo presentation, active navigation accent, and workspace-selector alignment were refined. Breadcrumbs, notifications, profile/account controls, and role-specific navigation are preserved. No API calls, hooks, database rules, permissions, route destinations, or interaction handlers changed. Add/edit/import/export/print/QR functionality is retained.

Validation: production build/TypeScript and all 20 campus logic tests passed. Existing directory/individual-room-QR browser regressions passed. scripts/test-buildings-design-browser.mjs checks card layouts at 320/390/430/768/1024/1280/1440/1920px, sample totals and building metrics, consistent control heights, deliberate section spacing, card editing, sorting, purpose filtering, room search/reset, direct building navigation, long names, missing-location editing, and hidden print controls. Browser fixtures reported no runtime errors and performed no live service writes. Screenshots: artifacts/buildings-refined/.

## 2026-11-21: Five-priority Buildings refinement

Applied the user's five follow-up priorities to the existing implementation. The desktop statistics remain one horizontal panel with inline label/value pairs and a quiet operational line; mobile retains a readable two-by-two layout. Building names are larger, the structured metrics remain intact, and card spacing is tighter. The sidebar is reduced from 240px to 224px with compact profile sizing. The page uses 16px section gaps and a 12px controls-to-directory gap. Shared CSS variables now establish the spacing scale, control height, control/panel radii, UI text size, and page-title size, with the Buildings controls and shared cards/buttons using these tokens. No application data, endpoints, routes, or event handlers changed.

Validation: production build/TypeScript and the existing Buildings design browser suite passed across 320/390/430/768/1024/1280/1440/1920px. The spacing assertion now checks the intentional 16px minimum rhythm. Screenshots were refreshed in artifacts/buildings-refined/. Existing view preferences are preserved.

## 2026-11-21: Operational overview follow-up

Applied the user's additional dashboard recommendations. The existing compact header now includes the signed-in administrator's name, workspace role, and date. Needs attention is a semantic table with issue, affected-item count, next step, and functional review links; mobile keeps descriptions with their issue and retains visible counts/actions. Least-used rooms remains a table. Building utilization has a campus-wide live occupancy summary, separate from historical utilization. Peak hours includes a factual busiest-start-hour summary and handles tied peaks without selecting an arbitrary winner.

All summaries use the existing authorized reads. The occupancy helper rejects missing, duplicate, and unknown readings, excludes inactive rooms, and distinguishes measured zero from unavailable data. Per-building occupancy uses the same helper. No booking counts, occupancy, comparison values, or chart activity are invented; historical per-room booking counts remain unavailable under the existing API contracts. No permissions, API endpoints, database schema, or routing changed.

Validation: production build/TypeScript and overview data tests passed. Browser tests cover responsive layouts, operational-alert row counts and navigation, occupancy/peak summaries, chart tooltips, profile controls, and empty/missing/error states. Updated screenshots: artifacts/overview-redesign/.

## 2026-11-22 · Campus timetable redesign

Faculty home leads with the next booking and room search. Department heads see the oldest pending requests first. Room search opens on the time and seats form, with the multilingual assistant available as a secondary action. Campus navy and warm paper are the shared palette. The existing Inter typeface and college seal remain.

## 2026-11-22 · Department Head dashboard redesign

User answers: (1) Use the brief's palette (#2453D4 / #F6F8FB / #17243A / #E5EAF1 / #16865B / #C58A25 / #DC5050), scoped to the Dept Head workspace only via `.workspace-shell--dept_head` in `src/styles/dept-head.css`; other roles keep the global tokens. (2) Keep Phosphor icons (the brief asked for Lucide; the spec says Phosphor only). (3) Inline Approve/Decline on the dashboard, using the existing `decide_booking` RPC through `useDecide`.

Layout: header (department, date, room count, Review approvals / Manage schedule) → four-stat strip (pending approvals, confirmed bookings in department rooms over the next 7 days, 30-day utilization, scheduled classes) → Needs attention / Pending approvals / Schedule status → Department activity / Room utilization (weekday bars plus confirmed bookings per room) → Recent activity (the user's own notifications). Every figure comes from existing reads: `head_dashboard`, `approval_requests`, provisional bookings, department-room bookings (new client hook `useDeptRoomBookings`, existing RLS), and notifications. No schema, RPC, route or permission changes. Per-room historical utilization (most/least used) is not available to dept heads under the current API, so the panel shows upcoming confirmed bookings per room instead.

## 2026-11-22 · Registrar dashboard redesign

The Dept Head answers from earlier the same day apply here too, without asking again: the brief's palette is scoped to the Registrar workspace (`dept-head.css` selectors now cover `.workspace-shell--registrar`), and icons stay Phosphor. Shared dashboard primitives (Panel, Empty, InlineError, Pill) moved to `src/components/dash.tsx`.

Layout: header (Refresh, Academic calendar, Find buildings and rooms) → four-stat strip (same four metrics, same meaning) → Needs attention (count, severity, review link) beside Campus readiness (rooms bookable with complete records, occupied now, maintenance, incomplete) → Building utilization table (live occupancy kept separate from 30-day utilization; sort by most utilized, least utilized or name; buildings with no reading always sort last) beside Peak hours (hour columns with tooltips, busiest-hour summary, ties reported) → Least-used rooms table. All existing data guards were kept: utilization is matched only to a unique building name; setup checks run only when the lists match server totals; no ranking without activity. Per-room booking counts are not exposed by the existing API, so that column was dropped rather than shown as "—". No schema, RPC, route or permission changes.


## 2026-11-22 · Shared dashboard reference

The supplied screenshot defines a shared dashboard composition for admin, registrar, department head, and faculty. Each uses a navy sidebar, the existing Granby campus photo, a greeting with a serif heading, four summary tiles, and an interactive academic calendar. Role-specific work and permissions determine the figures and actions below this shared layout. The screenshot's slate background, blue actions, gold active-navigation accent, and white panels supersede the warm-paper dashboard palette.

## 2026-11-22 · Shared dashboard frame for all roles

The user supplied a reference screenshot (dark campus-photo hero, tinted-icon stat tiles) and asked for admin, registrar, dept head and faculty to share one dashboard view, with Campus activities removed. Answers: (1) 4 tiles in one row on desktop, 2×2 below 1024px, with each role's main queue full-width below. (2) A compact campus-photo hero (~130px) for every role. This replaces the Faculty "blue hero with illustration" rule, and CLAUDE.md §5 is amended. (3) The next holiday or exam week appears as one line in the hero, read from `academic_calendar`. Registrars get an Academic calendar action by default.

`DashboardFrame` no longer renders the calendar panel and takes an optional `secondary` action: Dept Head gets Manage schedule, Faculty gets Scan QR, Registrar gets Academic calendar, Admin gets none. The `campus-*` calendar styles were removed. A backup of the previous stylesheet is in the session scratchpad only. No data, route or permission changes.

## 2026-11-22 · Find a room redesign

Answers: (1) A two-pane workspace: search on the left (360–380px, stays in view while you scroll), rooms on the right. (2) A segmented control, "Search by time | Ask in your own words", with the form as the default. In chat mode the assistant takes the wider left pane and keeps its own results and confirmation flow. (3) Before a search, the right pane shows **Free right now** from `room_status_now`, filtered by the seats and building chosen in the form. Picking a room opens the existing direct-booking flow (`?room=`).

The form is grouped into When and Room needs, with equipment chips and the accessibility checkbox. Booking confirmation and results now appear in the right pane, so the form stays visible. `useFindRooms`, `RoomResults`, `BookConfirm`, direct mode and the notification auto-search are unchanged. No data, route or permission changes.

## 2026-11-22 · Buildings list and building detail redesign

Answers: (1) Rooms are shown as one table per floor, not cards. (2) The building toolbar is now one Export menu (room QR codes, Print/PDF, CSV) plus a solid Add floor button, and Edit building moved into the header. (3) The Buildings list goes full width with small polish: a missing location shows as muted "No location set" instead of an "Add location" link, and the whole row opens the building (links and menus keep their own behaviour).

Building detail: a compact header (photo, code, name, location, and a facts strip with status, purpose, rooms, floors, seats and hours). The toolbar holds search, an assignment filter, a status segmented control and Show archived. Each floor panel has a collapse toggle, room and seat counts, Add room, and a ⋯ menu (Rename, Delete). Room rows show code and name, assignment tag, seats, live status, and 30-day utilization (a 0% reading shows "No bookings yet", no reading shows "—"), then QR, Edit and ⋯ (Timetable, Archive/Restore). On phones the rows stack. The archive confirmation, floor-delete guard, dialogs and data hooks are unchanged. No data, route or permission changes.

## 2026-11-22 · Find a room: assistant first, form as fallback (amends the entry above)

The user asked for Find a room to contain only the assistant. This conflicts with CLAUDE.md §3 ("If AI is down, the normal form still works"). Chosen option: **assistant first, form as fallback**. The page opens on a redesigned assistant card with an intro, a single composer field (Enter sends, Shift+Enter adds a new line), suggestion chips, a languages and "searches only" footer, a chat thread with a typing indicator, and Start over. Free right now cards sit below it. The time form is no longer a tab. It opens from a "Search by date and time instead" button in the header, and from the assistant's outage alert, which now has its own button. The form view keeps the two-pane layout and an "Ask the assistant instead" button. The spec rule still holds. The assistant's parsing, clarify, confirm and booking flow is unchanged.

## 2026-11-22 · Dept Head: Needs attention and Schedule status merged

The user asked to merge the two panels because they repeated each other. There is now one full-width "Needs your attention" panel: actionable issues on the left, and Schedule status on the right (status, last confirmed import, upcoming classes, Upload). It stacks below 900px. The separate "Department schedule not imported" issue row was removed, because the schedule section shows it. The item count in the panel header still counts a missing schedule.

## 2026-11-22 · Sidebar: navigation only, collapsible

Answers: (1) The brand area is navy and part of the sidebar (seal, "Granby Colleges", "RoomWise"), with no white block. (2) The profile block, Change password and Sign out were **removed from the sidebar** and replaced by a **Collapse** toggle. The sidebar shrinks to a 68px icon rail (labels become tooltips, and section labels become a divider), and the choice is remembered per browser (`rw-sidebar-collapsed`). Account actions remain in the top-bar profile menu and the mobile menu. (3) Dept Head "Approvals" shows a gold count badge (a dot on the rail) from the same `useApprovals` queue. It is hidden at 0. Nav rows are now 38px. No route or permission changes.

## 2026-11-22 · Merged the room-booking rules into CLAUDE.md

The user pasted a CLAUDE.md from another project, with the classroom-scheduling parts removed, and asked for it to be merged here. Conflicts were decided as follows: RoomWise's auth rule wins (no Student accounts or /student pages); the Admin role keeps its narrow powers and is displayed as "Super Administrator"; conflict handling stays priority-based with notification (no silent auto-moves). Adopted: no abbreviations in displayed text, light and dark modes (not built yet), the full institution name in the header, the strict Light Text Rule, the general, code-quality, version-control and AI rules, `docs/activity-log.md`, and new features 7 to 10 (calendar views and dynamic adjustment are planned; analytics and bulk room entry are partly built). Existing UI labels ("Dept. Head", "Admin", the "Granby Colleges" header) do not yet follow the new rules.

## 2026-11-22 · Applied the merged CLAUDE.md rules to the app

Answers: dark mode is token-based across all screens (follows the device by default, with a Light/Dark/System choice in the profile menu); light text is trimmed to one line at most; the full institution name appears in the sidebar brand, the mobile top bar, the dashboard hero eyebrow and Sign in.
- Labels: "Head of Department" and "Super Administrator" replace "Dept. Head" and "Admin" (`viewLabel`, Users roles, admin tiles). Dates use one long format (weekday and month names in full). "min/hr ago", "e.g.", "7a" and weekday abbreviations are written out.
- Dark mode: Tailwind colours now read `rgb(var(--rgb-*))` channels; hard-coded hex colours in the five stylesheets map to tokens (`--surface`, `--surface-subtle`, `--surface-muted`, `--text-primary`, `--text-secondary`, `--text-faint`, `--border`); `src/styles/theme.css` defines the dark values and tints; an inline script in `index.html` sets `data-theme` before first paint; `src/lib/theme.ts` stores `rw-theme`. The navy sidebar and photo hero are the same in both themes.
- Light text: about 60 helper lines shortened or removed (page subtitles, panel descriptions, empty states, dialog hints); stat notes that repeated their label were removed.
No data, route or permission changes. A backup of the stylesheets before the colour mapping is in the session scratchpad only.

## 2026-11-22 · Registrar dashboard: Campus status and compact analytics

The Refresh dashboard button was removed, since data already refreshes every minute and error states keep their own Retry. Needs attention and Campus readiness are merged into one full-width **Campus status** panel: readiness metrics across the top (Ready to book with a bar, Occupied now, Maintenance, Incomplete records), then the issue list, or one green line when all clear. Until booking activity exists, Building utilization is full width (no sort control), and a single slim notice replaces the empty Peak hours and Least-used rooms panels. Both appear automatically once data exists. Occupancy reads "0 of 3" on one line. A table-header rule was also capitalising building names in row headers; it is now limited to `thead`.

## 2026-11-22 · Full-width pages and Buildings list header

The page width cap (1480/1600/1440px) is removed everywhere (dashboards, Find a room, Buildings, building detail, staff pages); pages fill the available width with side padding. The narrow look came from browser zoom combined with the cap. Buildings list: the totals box became one line under the title ("2 buildings · 4 floors · 9 rooms · 375 seats"), with warning chips only when buildings aren't fully operational or rooms are closed to booking. The results bar merged into the toolbar (sort and List/Cards on the right; the count is read out to screen readers). Table: "Capacity" became "Seats" without the repeated unit; purpose is a chip beside the status; an empty location is hidden; "View floors & rooms" was replaced by a › arrow, since the row and the name link already open the building (the ⋯ menu stays).

## 2026-11-22 · Analytics for Super Administrator, Registrar and Head of Department

Answers: (1) a new migration `0010_analytics.sql` with summary-only, security-definer functions, `analytics(from, to, scope, department)` and `account_analytics()`, plus 5 database tests (176 in total, all passing); (2) a new `/analytics` page and sidebar item for the three roles; (3) the Super Administrator gets account analytics **plus campus booking totals**. This amends the spec (CLAUDE.md §3 Admin row): counts and percentages only, no individual booking details or names.
- Head of Department (department scope, forced server-side to their own department): summary (Utilization Rate, bookings and hours, approval requests with median decision time, no-show rate), booked hours per day, day-by-hour heatmap, Utilization Rate per room, requests from other departments, approvals (approved, declined, pending, overdue, escalated, median), room operations (check-ins, no-shows, walk-ins, cleanliness flags), booking sources and types.
- Registrar (campus scope, department filter): the same summary, trend and heatmap, plus Utilization Rate by building, most-used and least-used rooms, booking sources and types, approval turnaround by department, and waitlist demand.
- Super Administrator: accounts (active and deactivated, waiting for a role, temporary passwords pending, departments without a head, accounts by role, multi-role, new accounts and role changes over 12 months) and campus booking totals (summary, trend, heatmap, sources and types).
Periods: last 7, 30 or 90 days, or a custom range. If 0010 isn't applied, the page says "Database update needed" instead of showing numbers. **Migration 0010 must be applied to the live Supabase project.**

## 2026-11-22 · Notification dropdown

Following the user's reference screenshot, the bell now opens a dropdown panel instead of going to `/notifications`. It has a header with a "N new" pill and close button; All updates and Unread tabs; Today and Earlier groups; items with a tone icon (Attention, Reminder or Update), relative time, a New badge, the title, a two-line body, View details (the type's own link, approval requests to /approvals, otherwise the full list) and mark-as-read on hover; and a footer with Mark all as read and View all notifications. It closes on outside click or Escape and is full width on phones. The reference's subtitle line was left out (Light Text Rule). Mark-all updates only the user's own unread rows (RLS `nt_upd`). The type-to-link mapping moved to `src/lib/notify.ts`, shared with the Notifications page. No data or permission changes.

## 2026-11-22 · Buildings list: stat tiles

The user chose "big number tiles only" over per-building shortcut tiles. The one-line totals under the title became four dashboard-style tiles (Buildings, Floors, Rooms, Seats) using the shared `DashboardTile`. Warnings appear as tile notes only when relevant ("N not fully operational" on Buildings, "N closed to booking" on Rooms). The tiles aren't links, because they would only point to this same page.

## 2026-11-22 · Registrar dashboard: department schedules

Answers: registrars may see **class subject titles** (room and time too; never faculty names; ad-hoc and event bookings excluded). This amends the spec (CLAUDE.md §3 Registrar row), and the layout is cards plus a timetable dialog. Migration `0011_department_schedules.sql` adds the registrar-only `department_schedules(week)` and `department_timetable(department, week)`, plus 1 database test (177 in total, all passing; seed check OK). A new "Department schedules" section sits above Campus status: one card per department with the Head of Department (or a "No head" tag), schedule status (imported date or "Not imported"), classes this week, rooms owned, and a Monday-to-Saturday strip of classes per day. Clicking a card opens a weekly timetable (rooms by days, class blocks with time and subject, pending ones marked "Needs approval") with previous, next and this-week navigation. Also fixed: "0 of 3" wrapping in the building table, and misaligned row borders. **Migration 0011 must be applied to the live Supabase project** (after 0010).

## 2026-11-22 · Banner: next holiday line removed

At the user's request, the "Next: <holiday or exam week>" line was removed from the shared dashboard banner for every role. CLAUDE.md §5 is updated.

## 2026-11-22 · Academic calendar redesign with automatic terms

The user's reference showed academic levels and per-course semesters from another system. Answers: (1) **one campus calendar**, with no levels or courses (they stay excluded under CLAUDE.md §9); (2) the **active term is fully automatic by date**, with no manual "Set as active". The page now shows an "Academic Year 2026–2027" header with an Active, Upcoming or Completed badge and previous/next year arrows. School years run July to June (`src/lib/academic.ts` `yearOf`), so a June Summer stays in its year. Term cards (or a Table view, remembered per browser) show dates, an automatic status ("Active", "Starts in N days", "Upcoming" or "Completed"), scheduled classes (migration `0012_term_class_counts.sql`, registrar-only counts), the holidays and exam weeks inside the term, and Edit dates / Delete. "Create missing semesters" adds First, Second and Summer with editable suggested dates. Dates outside any term appear under "Between terms". An add/edit dialog replaces the old inline form. The date is re-checked every minute, so statuses switch at midnight (Philippine time). Schedule import already defaults to the semester containing today. Tests: academic logic 7/7 (`scripts/test-academic.mjs`), database 178/178, seed check OK. **Migration 0012 must be applied to the live Supabase project** (after 0010 and 0011).

## 2026-11-22 · Academic year page

The user supplied a reference with academic levels and courses. Chosen: **academic year and terms only**, so the CLAUDE.md section 9 decision against levels and courses stands. The active term is decided **fully by date**, with no "Set as active" button. `/calendar` became "Academic Year 2026–2027": the year is worked out from term dates (June to May), with previous and next year navigation, an "Active academic year" tag, and "Go to current year". Term cards show dates, Active, Next or Ended, days left or days until start, and a progress bar for the active term, with Edit dates and two-step Delete. Missing standard terms (First Semester, Second Semester, Summer) show as "Add dates" cards. Holidays and exam weeks are in a collapsible list, with past ones faded. No database change: the year is derived from dates. Logic is in `src/lib/academic.ts`, tested by `scripts/test-academic.mjs` (10 of 10 pass). Nav and banner label: "Academic year".

## 2026-11-22 · Academic levels on the Academic Year page

The user asked for terms per level, and **CLAUDE.md section 9 is amended** to allow levels for academic-year terms only. Answers: holidays apply to every level; **exam weeks are removed from the page** (the user said examinations aren't part of the system; existing rows stay in the database, and schedule import still skips them); levels show as cards on top, with terms below. Migration `0013_academic_levels.sql` adds the `academic_level` enum and `academic_calendar.level`, backfills existing semesters as College, and adds a check that terms need a level and holidays must not have one (seed updated). The page has five level cards (College: semesters and summer; Senior High School, Junior High School, Elementary, Pre-elementary: first to fourth quarter), each showing its term count and active or next term; the selected level's term cards, with the active term by date per level (re-checked every minute) and scheduled-class counts from migration 0012; and a holiday list marked "All levels". Schedule import labels each term with its level. Tests: database 179/179, academic logic 13/13, seed check OK. Context: another session's version of this page (July to June years, a Table view, a Between-terms list) was overwritten at 17:20; the June-to-May boundary was kept. **Apply migrations 0010 to 0013 to live Supabase in order.**

## 2026-11-22 · College departments and Senior High School strands

The user listed the college programs and the Senior High School strands. Answers: BSA means Accountancy; strands are stored inside a single "Senior High School" department; they go in the seed plus a live script. All names are written in full (no-abbreviation rule): Bachelor of Science in Information Technology, Computer Science, Criminology, Industrial Security Management, Business Administration and Accountancy, Bachelor of Secondary Education, Bachelor of Elementary Education, Bachelor of Science in Tourism Management; Senior High School strands: Science, Technology, Engineering and Mathematics; Accountancy, Business and Management; Humanities and Social Sciences; General Academic Strand; Information and Communications Technology; Technical-Vocational-Livelihood. Migration `0014_department_programs.sql` adds `departments.programs`, and `department_schedules` now returns it. `supabase/departments.sql` is safe to rerun: it adds missing departments and never renames or deletes. The seed keeps the old demo departments (Computer Science, Education, Engineering), since demo rooms and the dev superadmin depend on them, so 13 in total. The strands show as chips on the Departments page, and as "6 strands" on the dashboard department card. Tests: database 180/180, seed check OK. **Live: apply migrations 0010 to 0014 in order, then run `supabase/departments.sql`.**


## 2026-11-22 · Academic calendar workspace layout

Applied the approved recommendation to the existing level-based calendar. The header now reads Academic calendar with year navigation. Education levels use keyboard-accessible tabs. A single active-term summary shows dates, remaining days, and elapsed progress above a responsive term table. Missing standard terms have Set dates actions. Add term supports custom names. Delete actions live in row menus and open a confirmation dialog, with failure feedback and retry. Holidays use a compact collapsible section for all levels. Existing date-derived term selection, year boundaries, level assignments, class counts, and database write paths are retained.

Verified the production build, all 180 database tests, 13 academic logic tests, and isolated browser workflows at 320, 390, 430, 768, 1024, 1440, and 1920 pixels. Light and dark previews are in artifacts/calendar-redesign/.


## 2026-11-22 · Department dashboard work area

Applied the approved layout recommendation to the department head dashboard below its shared summary tiles. Schedule setup is a full-width action row. Imported schedules retain their date, upcoming reservations, and management link. Pending decisions follow the action area. A compact status row represents a clear queue, with loading and query failures kept visible. Department activity is a three-column summary of pending requests, cleanliness flags, and no-show rate. Utilization has a compact empty state, a reported percentage with its chart when available, and retry for invalid usage readings. Upcoming room bookings remain visible when historical usage is empty. Recent activity shows the latest five events.

Verified the production build, all 180 database tests, and isolated browser workflows at 320, 390, 430, 768, 1024, 1440, and 1920 pixels. Browser checks cover schedule navigation, approval submission and feedback, chart data, query errors, missing rooms, loading, and dark mode. Previews are in artifacts/head-workspace/.

## 2026-11-22 · Head of Department dashboard width fix

The content under the stat tiles was capped at 1200px and centered (a `.campus-dashboard .dh-workspace` rule), so it looked narrower than the tiles. It is now full width, matching the tiles and the no-width-cap decision. The workspace switcher widened from 10rem to 14rem so "Head of Department" no longer truncates.

## 2026-11-22 · Building cards (photo-led)

Following the user's reference, the Buildings Cards view is now photo-led: a 16:9 photo (or icon placeholder) with the building code tag top-left and a ⋯ menu top-right (Edit details, Change or Add photo, Archive building); then the name in blue, location with a pin (hidden when empty), purpose and status tags, rooms, floors and seats, a closed-to-booking warning when relevant, and a footer with opening hours and an arrow. The whole body opens the building. The reference's "Delete building" became **Archive building** (user's choice): a confirmation dialog, then `active = false`, so it is hidden from the directory and room search, with rooms and history kept. No database change. There is no restore control in the UI yet.

## 2026-11-22 · Building add/edit dialog redesign

The dialog is wider. A photo panel on the left shows the current photo, or the newly chosen one as a live preview, with the code tag; a photo can be dropped onto it, or chosen with "Upload photo" / "Change photo"; "Discard new photo" clears it. The plain browser file input is hidden. On the right, the fields are grouped as Details (name, code, location, purpose, status) and Opening hours. The location example is now a placeholder (Light Text Rule). The button reads "Save changes" or "Add building" and is disabled without a name. Save and upload logic is unchanged.

## 2026-11-22 · Mobile top bar

Following the user's reference, below 1024px the top bar shows only the search field (full width, "Search pages…"), the notification bell, a light/dark toggle, and a two-letter green avatar. The hamburger, breadcrumb, institution name and workspace switcher are hidden there. The workspace switcher moved into the avatar menu on mobile, alongside Theme, Change password and Sign out; the Head of Department "More" button in the bottom nav still opens the full menu. The theme toggle also shows on desktop, and the System option stays in the profile menu.

## 2026-11-23: Registrar Departments page redesign (steps 1 and 2)
- Departments page is a status list: summary line, banner when any department has no head, departments without a head sorted first, status dot and badge (No head / No deputy / Fully set up).
- Head and deputy are chosen with a searchable picker limited to active Head of Department accounts; deputy is disabled until a head is set; picking the deputy as head clears the deputy.
- Deferred: room and waiting-request counts, add dialog, row menu with archive, moving Academic calendar into the sidebar.

## 2026-11-23: New accounts get their temporary password by email (option A)
- admin-create-user emails the temporary password through Resend (RESEND_API_KEY, MAIL_FROM, APP_URL secrets); response adds `emailed`. Users page says "Emailed to ..." or "Not emailed".
- Password is still shown to the admin once as a fallback. No new auth screens: sign-in then forced Change password, so spec section 6 is unchanged. Verify-email link (option B) was rejected because it needs a new screen.
- Not done: reset-user-password still does not email.

## 2026-11-23: College programs grouped into four colleges
- College of Informatics and Computing Sciences (Information Technology, Computer Science); College of Education (Secondary Education, Elementary Education); College of Business and Accountancy (Business Administration, Accountancy, Tourism Management); College of Criminal Justice Education (Criminology, Industrial Security Management). Basic education stays as Senior High School, Junior High School, Elementary, Pre-elementary (8 departments).
- Programs reuse the departments.programs column. Names shown in full; no "COICS" abbreviation (section 5).
- supabase/merge-departments.sql moves people, rooms, bookings, imports, head and deputy, then deletes the old departments; it also covers the old demo names, so remove-demo-departments.sql was deleted.

## 2026-11-23: Email goes through Gmail; password resets are emailed too
- The school has no own domain (staff use @gmail.com), so Resend cannot deliver; mail now uses a school Gmail account with an App Password (GMAIL_USER, GMAIL_APP_PASSWORD) over port 465 via npm:nodemailer@6.9.16, loaded only inside Edge Functions. Resend stays as fallback.
- reset-user-password now emails the new temporary password (still shown once as a backup). Notifications use the same mail helper.

## 2026-11-24: Department programs editable inline
- Registrar edits programs inside the expanded program list on Departments: add (comma or multi-line paste), double-click to rename, remove with 5-second Undo. Duplicates (case-insensitive) blocked, 80-character limit.
- Stays on the existing `departments.programs` text array; a separate programs table only if schedules later need to reference programs. Write access is the existing Registrar RLS policy.

## 2026-11-24: Registrar department schedules panel redesigned
- Card grid kept (user preference); day columns replaced by a Utilization Rate bar (booked hours in the department's own rooms ÷ building opening hours × 6 days, whole Monday to Saturday week including upcoming classes). Yellow at 85% or above, grey under 15%, per-day hours on hover.
- Summary line above the cards; zero counts hidden; not-imported cards sort last. Head names removed from this panel (Registrar view never shows names). Day columns rejected by the user.
- Migration 0015_department_schedule_utilization.sql adds `hours_by_day` and `utilization_pct`; until it is applied, rows show without the bar.

## 2026-11-24: Find a room becomes a room timeline (step 1 of 3)
- User approved ("Go, ok"): the assistant stays on top; "Free right now" cards are replaced by a room × time day timeline. Click (one hour) or drag (custom range, 30-minute steps) a free gap, then Continue opens the existing confirmation, so every booking still goes through `book_room`.
- Privacy: other people's bookings show only Class, Event or Booked; titles appear only on the viewer's own bookings. No Examination colour (exam weeks are not shown) and no "Urgent booking" type. Holidays show a banner.
- Migration 0016_room_day.sql adds `room_day(p_date)` for any signed-in user.
- Demo rooms (Main Building, Annex) are deactivated, not deleted, by `supabase/remove-demo-rooms.sql`.
- Next: step 2 (assistant drives the timeline), step 3 (week heat grid and mobile room cards).

## 2026-11-24: Assistant drives the room timeline (step 2 of 3)
- After the assistant's search, the timeline jumps to the requested day, lists the ranked rooms first (Show all rooms restores the full list), highlights the requested time in every row and pre-selects the best room that is free for the whole time.
- Continue carries the assistant's title, repeat, end date, attendees and `nlp` source into the existing confirmation. Availability is still decided by the database (`find_rooms`, then `book_room`).
- The chat's own result list remains only when there are no matches (relaxed building and alternative times) or the request spans more than one day.

## 2026-11-24: Week view and phone layout for the room timeline (step 3 of 3)
- Day | Week switch. Desktop week: rooms by Monday to Saturday (Sunday only when it has bookings), each cell the share of that room's opening hours booked; yellow when nearly full, hatched for holidays or unavailable rooms; clicking a cell opens that day.
- Phone (640px and below), day view: one card per room with a full-width day strip and tappable "free until" chips (one hour or up to the next booking); the assistant's requested time appears as its own chip when it fits. No dragging on phones.
- Phone week view: one row per day with full day names and a booked-share progress bar (day abbreviations and cut-off labels avoided per the no-abbreviations rule and the user's earlier feedback).
- Week data reuses room_day per day; no new migration. Shared helpers live in src/lib/roomDay.ts.

## 2026-11-24 AI Scheduling floating assistant
- Named "AI Scheduling" (not "RoomWise Copilot"). Launcher in the lower-right corner opens a docked, non-blocking panel (`role="dialog"`, `aria-modal="false"`); full-width bottom sheet below 1024px, above the bottom nav.
- Reuses `AssistantChat`, so it searches only; every booking still ends in `BookConfirm` and the shared booking function.
- Shown only in Faculty and Head of Department views (roles that can book); hidden on `/book`, which already has the assistant inline.
- `Ctrl+K` toggles, `Esc` closes; open state remembered per browser (localStorage, try/catch).
- Step 1 of 3. Next: room-card replies with Review hand-off to `/book`, then page- and role-aware suggestions.
- Step 2 (2026-11-24): in the AI Scheduling panel, results are compact room cards (name, building, seats, Instant / Needs approval), top 5. "Review" closes the panel and opens `/book?room=&start=&end=`, so confirmation happens in the existing Book flow. The Book page keeps its inline results unchanged (`onReview` is only passed by the panel). Title and repeat details from the chat are not carried over yet.
- Step 3 (2026-11-24): the panel shows one "Book <room> again" chip from the person's own latest non-cancelled, non-declined booking (real data via `useMyBookings`); it opens `/book?room=`. Launcher is hidden only on exactly `/book` (not `/bookings`). Browser test: `scripts/test-ai-scheduling-browser.mjs`.

## 2026-11-26: Import auto-detects the file type
- Every import uses one drop zone (`FileDrop`); the type is detected from the file's first bytes (`src/lib/fileKind.ts`), never from the name or a user choice.
- Schedule: CSV and .xlsx matching the template are read in the browser; PDF, photo, and spreadsheets that do not match the template go to the AI reader (`parse-schedule` now also accepts `{ text }`, 200,000 characters max). The human preview is still required.
- Old .xls files: a "save as .xlsx" message (no new library; the AI cannot read that binary format).
- Rooms import: same drop zone, Excel or CSV only; AI reading for rooms is deferred.

## 2026-11-26: Account settings page and selectable colour palettes
The user supplied two profile-settings references (purple mobile settings, desktop tabbed account settings) and approved the recommendations. (1) Section 5 colour lock amended: Navy stays the default; each person may pick Violet, Emerald or Crimson in Account settings > Appearance. A palette swaps only primary, secondary and accent tokens and the sidebar tint (`src/styles/palettes.css`); success, warning and danger never change. Each palette has light and dark values. (2) No new profile fields (no photo, phone, bio or address); initials avatar; name stays read-only because only the Super Administrator may update `profiles` (RLS `prof_admin`). (3) Palette is stored per browser in `rw-palette` and applied as `html[data-palette]` before first paint. New route `/account` (tabs: My profile, Password and security, Notifications, Appearance); `/account/password` is kept.

## 2026-11-26: Profile pictures, full-width account page, profile menu redesign
User asked for upload, delete and take-a-photo profile pictures, a full-width Account settings page, and approved the profile-menu defaults. Migration 0017 adds `profiles.avatar_path`, RPC `set_avatar` (own row, path must be `<uid>/<digits>.jpg`) and a private `avatars` bucket (2 MB, JPEG; read = signed in, write/update/delete = own folder only). Photos are resized to 512px client-side; front camera capture is cropped square. Profile menu: photo, name, email and workspace badge, then My profile / Appearance / Notifications / Password and security links and a red Sign out; the in-menu theme switch was removed (top-bar toggle and Appearance cover it); the workspace switcher stays in the menu below 1024px only. The mobile menu uses the same links.

## 2026-11-26: Account page redesign (third reference)
User supplied a profile and security reference and said go, excluding Two-factor authentication and Sessions and devices (not built). Layout: left profile card (palette-coloured banner, photo, name, role chips, email, last sign-in from the auth session, Change photo menu, Edit profile) plus side menu Account / Password / Appearance; Notifications moved under Account; old `?tab=` links still work. Users may now edit their own name through RPC `set_full_name` (migration 0018, 2 to 80 characters; `prof_admin` still governs every other profile change). Password form gained show/hide eyes and a live checklist of only the server rules (10+ characters, a letter, a number, different from current). Profile menu links: My account, Password, Appearance.

## 2026-11-26: Real buildings and rooms
User supplied the school's real room tables (Buildings A to D, 56 rooms: 11, 6, 20 and 19) and approved the defaults. `supabase/real-rooms.sql` (re-runnable, rooms matched by code, existing rows never overwritten) adds Building A to D, floors via the existing trigger, and the rooms with codes such as GA-302 and typed short codes such as A302. Department short forms map to full names: I.T to College of Informatics and Computing Sciences; Educ to College of Education; BSBA and BSTM to College of Business and Accountancy; BSCRIM to College of Criminal Justice Education; ELEM to Elementary; JUNIOR HS to Junior High School; N.K.P. to Pre-elementary (assumed Nursery, Kindergarten and Preparatory, to be confirmed). Blank department and the two faculty rooms (GC-303, GC-403) are Shared. Capacity is a placeholder (40 lecture rooms and classrooms, 30 laboratories) for the Registrar to correct. Demo Main Building and Annex are switched off, not deleted.

Update, same day: every room starts at capacity 50 (school figure is 50 to 60; lower end chosen for safe seat matching); N.K.P. confirmed as Pre-elementary; GC-303 and GC-403 are Not assigned (not bookable until the Registrar designates them). `supabase/real-rooms-update.sql` applies these to a database that already ran the first version.

## 2026-11-26: Academic calendar in the sidebar
User asked for the Academic calendar link to live in the sidebar instead of the Departments page. Registrar nav is now Home, Buildings, Departments, Academic calendar, Analytics (CLAUDE.md section 5 amended); the button on the Departments page was removed.

## 2026-11-26: Holidays removed (option B), rooms follow Department Incharge
User chose to remove the whole holiday feature. The Holidays section and dialog are gone from the Academic calendar page, room timelines no longer show holiday banners, and booking and schedule wording no longer mentions holidays. Migration 0019 deletes stored holidays, restricts `academic_calendar.kind` to semester and exam_week, and redefines `book_recurring`, `schedule_analyze`, `confirm_schedule_import` and `room_day` without holiday handling. Exam weeks are still skipped by repeat bookings and schedule imports. CLAUDE.md features 1 and 7 updated. Rooms: the Department Incharge is the room's designation; a blank one means Not assigned (GA-302, GA-304, GC-303, GC-403, GD-201), so `real-rooms.sql` marks those five Not assigned (not Shared) and `real-rooms-update.sql` converts any still marked Shared.

## 2026-11-26: Print and PDF use one table layout
User found the printed building page showed empty boxes and asked for a table list everywhere. Cause: print hid every button (floor headers are buttons) and collapsed floors render no table. Fix: `PrintSheet` (portal on body, hidden on screen, replaces the app only when printing, other pages print as before) with the institution name, title, filter note, print date, one table with a repeating header, and a footer. Building page prints rooms grouped by floor with floor subtotals and a total, honouring the screen filters and archived toggle; the Buildings list prints one row per building; the Room QR codes sheet gets a table list as page 1 before the cut-out labels. Utilization bars and the live status dot are not printed. Users and Departments have no print option today, so nothing was added there.

## 2026-11-29 · Git baseline, local test coverage and staging preparation

The user approved a local baseline commit followed by a separate commit for migration coverage, production auth checks and the staging checklist. The two allowed screens are Sign in and Change password. Forgotten passwords use administrator-issued temporary passwords. Staging creation and deployment require a confirmed target and separate authorization.

## 2026-11-29 · Staging, building hours and booking language tests

The first hosted deployment is authorized for a dedicated free staging project through migration `0026`. Supabase declined creation because the account has reached its active free-project limit. Migration `0027` stays on the local review branch until approved. Room bookings must fit the building's Manila operating day, including the opening and closing boundaries. The multilingual booking fixture runs with simulated responses first and live Gemini once staging exists. Use Graphify and the project's Obsidian vault for ongoing work.

## 2026-11-30: Floating booking prompt on Find a room

Replace the Faculty and Head of Department `Ask the assistant` launcher and dialog with a floating prompt near the lower center of the available workspace. Start collapsed as a single composer at the bottom; focusing it expands the non-modal panel upward, and its subtle header chevron collapses it again. Use a white surface and neutral border, with brand blue reserved for focus and the right-arrow send action. Keep the composer at the bottom of the expanded panel, below a single-column set of four selectable example requests and the conversation/results area. Examples must match supported assistant actions; the standard date-and-time form, room views, availability checks and confirmation flow remain available. The AI still only parses and searches; it does not book or check arbitrary booking status. No backend or permission change.

## 2026-11-30: Single-frame booking prompt

Keep the floating booking prompt to one outer frame. The composer has no nested border; focus styling moves to the outer panel so the right-arrow action and keyboard focus remain clear.

## 2026-11-30: Campus and floor plan navigation

Room discovery starts with a campus, building, and floor hierarchy, then shows an interactive 2D plan with live room availability. Keep a directory/list alternative. Registrar can edit room positions and sizes, add corridors, entrances, and stair markers, save a private draft, preview it in the editor, and publish it. Drafts are Registrar-only; published layouts are readable to signed-in users. Layouts link existing room records and never store availability or booking data. Do not add a 3D model in this phase.

## 2026-11-30: Semantic floor-plan editor

Use one shared SVG renderer for published room search plans and Registrar editing. Draw joined room walls, door gaps and swing arcs, windows, stairs, entrances, corridors, and equipment symbols. Keep snapping, 90-degree rotation, selection handles, and object controls in the editor; save the semantic layout as a Registrar draft before publishing. The plan describes existing room records and does not hold booking state.

## 2026-11-30: Expandable Registrar floor-plan editor

The floor-plan authoring surface should open inline and offer a maximize/minimize control. Expanded mode fills the viewport so the canvas is the main work area while the element palette stays beside it on desktop. Escape exits expanded mode, and the editor restores the page scroll state when closed.

## 2026-11-30: Floor-plan keyboard controls

Make core floor-plan editing usable from the keyboard: focus canvas elements, nudge with arrows, fine-nudge with Shift plus arrows, rotate with R, remove with Delete/Backspace, save a draft with Ctrl/Cmd+S, and clear selection with Escape. Show the shortcuts in the editor and keep native text and select inputs unaffected.

## 2026-11-30: Floor-plan object placement behavior

Every structural element remains selectable from a placed-elements list so it can be moved or resized even when it sits beneath room shapes. Use smooth pointer movement with nearby grid/edge snapping. Furniture is constrained to its host room; moving or resizing a room carries its furniture from the original drag positions and clamps each object inside the updated room bounds.

## 2026-11-30: Floor-plan openings, stairs, and archived rooms

Doors and windows should be repositionable directly with the mouse by dragging them along or between the host room walls; retain inspector controls for wall, position, width, and swing. Stair symbols show a direction arrow and support Up or Down. Archived rooms and their room-attached objects must be excluded from floor-plan editing and published map rendering; publishing coverage counts active rooms only.

## 2026-11-30: Duplicate floor-plan objects and floating inspector

Allow duplication of placed structure, wall openings, furniture, and equipment while keeping room records unique. Show selected element properties in a compact floating panel on the left side of the drawing canvas, not in the bottom of the tool palette.

## 2026-11-30: Conversational booking copilot

Reframe the room prompt as a booking copilot. Keep the conversation, availability results, selected room, and unsubmitted booking draft together; follow-up messages can refine the request and trigger a fresh availability search. Keep the composer at the bottom of the expanded floating panel. The user chooses a room and confirms through the existing `BookConfirm` flow; the copilot does not create or modify bookings on its own. No schema, permission, or Gemini model change.

## 2026-11-30: Dock booking copilot on the room-search page

Supersedes the lower-center floating prompt on `/book`: remove that overlay and use the existing side chat launcher to open a right-docked booking copilot. Keep room filters and results on the page, and keep the conversation, editable search, and unsubmitted booking confirmation inside the side panel. The panel is non-modal and preserves chat state when closed. Mobile uses the existing bottom-sheet adaptation. No backend or model change.

## 2026-11-30: Compact booking copilot results

Keep the dock readable at chat width: use compact room rows instead of the full-width three-column result grid, show three matches before offering more, avoid repeating the room count, and keep the composer hint short enough for a single line. Results scroll independently while the composer stays visible.

## 2026-12-01: Find a room redesign (Head of Department and Faculty)

Removed the Floor directory and Room list views; Floor plan (default) and Timeline remain. Search stays on the Floor plan with a one-line free count, and campus and floor cards show "N free of M". Filters sit on one row, the 3D campus and court or stage links became header buttons, and the page uses a wider layout. The non-compact view and the assistant are unchanged.

## 2026-12-01: Assistant panel redesign reverted

A "Find with text" redesign of the assistant panel was tried and reverted at the user's request. The original "AI Scheduling" and "Booking copilot" panel is back unchanged.

## 2026-12-01: One assistant panel on every page

The "Booking copilot" dock now opens from the launcher on every page and replaces the separate "AI Scheduling" panel. Drafts and confirmation stay in the dock; no hand-off to /book. The "Book {room} again" chip sits under the header while the box is empty and uses the person's latest booking that was not cancelled or declined (no model involved).

## 2026-12-01: Mobile bar for Faculty and Head of Department

Phone bar is Dashboard, Find a room, Scan QR (raised, always in the middle), My Bookings, More. More opens a sheet with the pages that do not fit (Head of Department: Approvals with its pending dot, Schedule, Analytics), the account pages, and a profile card with sign out. Registrar and Super Administrator keep their own tabs. The top-bar hamburger menu is unchanged.

## 2026-12-01: Book from the 3D campus view

In Find a room mode, picking a room (list or 3D window) shows a "Book this room" bar ("Request approval" for rooms that need it); rooms not free show their status instead. The button opens the normal Reserve dialog over the 3D view with date and times editable, defaulting to the next half hour for one hour. It uses BookConfirm and the shared booking function, so the double-booking check and approval hold apply as everywhere else.

## 2026-12-01: Email structure

Mailer follows a core plus templates split: `_shared/mail.ts` sends (SMTP, then Resend; never throws; `[mail:dev]` console log when unconfigured, body shown on a local stack only), `_shared/templates.ts` builds subject, HTML and plain text. New "password changed" email after change-password and recover-password (ignores the notification opt-out). Account emails keep the tracked success, pending, declined status. Not adopted: verification tokens, resend cooldowns, queues (no registration; Supabase Auth owns recovery links).

## 2026-12-01: Mail relay on Vercel

Supabase Edge Functions block outbound SMTP ports 25 and 587, so mail goes through `api/send-mail.ts`, a Vercel Node route using nodemailer over Gmail. `_shared/mail.ts` posts to it when `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET` are set, and otherwise falls back to direct SMTP, then Resend. Passwords, permissions and delivery tracking stay in the Edge Functions; the route only sends and checks a shared secret. Amends section 3.5: this one route runs outside Supabase, and `nodemailer` is the new dependency.

## 2026-12-01: Edge Functions no longer send SMTP or Resend mail

Supersedes the direct SMTP and Resend paths: `_shared/mail.ts` now only posts to the Vercel relay (`MAIL_RELAY_URL`, `MAIL_RELAY_SECRET`) and logs `[mail:dev]` when it is not set. Gmail credentials (`SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`) live on Vercel, not in Supabase secrets. Edge Functions still decide when to send, because password creation, permissions and the notification schedule stay in Supabase. Delivery rows keep provider `smtp`; the Resend webhook function is left in place, unused.

## 2026-12-02: Password links replace temporary passwords

Approved by the user ("go"). Supersedes the 2026-11-19 temporary-password and Supabase recovery-session decisions. Forgot password asks for an email and sends a single-use link to `/reset-password?token=` (30 minutes). A new account gets a 24 hour setup link and a random password nobody sees; an administrator can send a reset link instead of issuing a password. Only the SHA-256 of a token is stored (`password_reset_tokens`, migration 0032, service role only). Completing a link signs the person out everywhere and sends the password-changed notice. Mail goes only through Vercel SMTP; Supabase Auth recovery emails are no longer used. Removed: `recover-password` and `reset-user-password` functions, `/api/send-account-email`, the temporary password card and credentials CSV. Password rules stay at 10 to 72 bytes with a letter and a number. Needs `SUPABASE_SERVICE_ROLE_KEY` and `APP_URL` on Vercel.

## 2026-12-02: Import review answers

Approved by the user ("go"). The schedule review lists every open question in the file, grouped by kind of problem (with a section filter), instead of one section at a time. Answers are buttons inside each card; tapping the question only shows it on the page. One answer settles every identical question in the file (same printed room text, same subject and hours, same name spelling) and says how many it reached; Undo takes the group back. Clashes, overlaps, capacity, missing rooms and TBA rooms are never answered in bulk. Answers are still saved as aliases and rules for later imports.

## 2026-12-02: Import review as decisions

Approved by the user ("go"). Supersedes the question list from earlier the same day. Identical questions are one card with the affected classes listed under it, and the review counts decisions (for example 6) beside classes (for example 63). Layout: questions are the main column; the PDF and imported pages are one side preview with an In the PDF / Imported switch (a Preview tab on phones). The section chips became a Section dropdown with a By problem / By section switch. Each grouped card has "It's different for some classes" for per-class answers. Bulk answers show a banner with Undo.

## 2026-12-03: Temporary password by email

Approved by the user (option 2). Supersedes the 2026-12-02 rule that no password is ever emailed, for admin actions only. New accounts, bulk import and the Super Administrator's "Send a temporary password" button call `/api/send-temp-password`: it sets a random password, flags `must_change_password`, records a 24 hour expiry (`temp_password_expires_at`, migration 0033), ends old sessions and emails it. Never shown on screen or returned to the browser (my defaults, not objected to). After 24 hours `change-password` refuses it. Forgot password keeps the single-use link. Removed: `/api/send-reset-link`. Needs migration 0033 applied and `change-password` redeployed.

## 2026-12-04: Confirmed class timetable for Heads and Faculty

Approved: keep the Head's timetable in the existing Schedule page; add a Faculty Schedule entry showing only confirmed classes linked to that Faculty account. Both roles can use Day and Week views. Heads can print or save a PDF generated from persisted confirmed schedule rows. Dashboard cards show the next confirmed class for the user's department or Faculty account. Scope is enforced by database access and the `my_next_class` RPC; timetable queries also rely on RLS. The term selector filters by calendar dates because class booking rows do not store a term ID. Faculty-to-account synchronization comes from confirmed import instructor links. This approval supersedes the earlier exclusion of class timetables for these operational views; it does not add student accounts or expose instructor details to the Registrar.

## 2026-12-04: User directory filtering and sorting

The Super Administrator's Users directory filters by department, access state, and email delivery state, and sorts by newest, oldest, name, or department. Access status and delivery status remain separate: an active account does not prove that a credential email was delivered, so the Email delivery column continues to use provider-confirmed delivery records.

## 2026-12-04: Floor-plan label extraction and real-world scale

Approved: extend the Registrar floor-plan import with printed-label reading through the existing server-side Gemini vision client, alongside enclosed-area detection. Labels and catalog-room matches are suggestions; the Registrar reviews the highlighted regions and explicitly applies selected room matches. Uncertain or unreadable regions remain unassigned. Add optional building width and length, entered in meters or feet and stored in meters. Add two-point per-floor calibration for a known image distance; save horizontal and vertical meters per plan unit with the floor-plan draft and published layout. Use building dimensions or calibrated floor extents for the 3D footprint, with entered building dimensions taking precedence. No new AI vendor or client-side AI key; the Edge Function is Registrar-only and rate-limited. The image is sent to Gemini for label reading; no image content is saved by that function.

Amendment: remove the Plan scale / two-point calibration panel from the floor-plan editor, along with its calibration interaction and the explanatory room-detection helper copy. Keep building width and length inputs and continue honoring any existing saved scale metadata in dimensions and 3D views.

Follow-up: redesign detected-area review with concise fallback messaging, matched/unmatched progress, canvas-to-list selection highlighting, and a sticky review action area. Keep manual room assignment and the explicit apply step.

Follow-up: detected areas can be assigned to a catalog room, saved as a named non-bookable Storage room or Office architectural feature, left unassigned, or removed from review before applying. Non-bookable spaces remain outside the room catalog and booking flow and are represented in the published 2D and 3D floor plans.

Follow-up: redesign the Registrar floor-plan editor with a larger canvas, zoom/fit controls, collapsible and resizable tools, grouped tool sections, a contextual inspector in the tools panel, and persistent save/publish actions with nearby status and error feedback.
