# RoomWise project map

Last updated 2026-11-19. Project root: `roomwise/`.

## Stack
Vite 8 + React 18 + TypeScript (SPA) · React Router 6 · TanStack Query 5 · Zod 4 · Tailwind 3 (tokens in `src/styles/index.css`, `tailwind.config.js`) · `@phosphor-icons/react` · Inter · `vite-plugin-pwa` (+ `public/push-sw.js` for Web Push) · `qr-scanner` (lazy-loaded on `/scan`) · `qrcode` (registrar QR images) · `read-excel-file` (Excel import).
Backend: Supabase (Postgres + `btree_gist`, RLS, Auth, Storage, Edge Functions on Deno). No Next.js.

## Commands
| Command | What |
|---|---|
| `npm run dev` / `npm run build` / `npm run typecheck` | dev server / production build / `tsc -b` (works from `roomwise/` or from the parent folder, which has a small forwarding `package.json`) |
| `node scripts/test-auth.mjs` | Tests for password rules, the password-link handlers (request, check, complete), the link email, and the create / change / activate handlers |
| `node scripts/test-db.mjs` | 152 database tests on embedded Postgres (PGlite, stubbed `auth` schema, copies Supabase's default function grants) |
| `node scripts/test-ai.mjs` | 54 AI-logic and QR-link tests (simulated Gemini client; no network, no key) |
| `node scripts/check-seed.mjs` | checks `supabase/seed.sql` and `bootstrap.sql` run cleanly and repeatably |

## Routes (`src/App.tsx`; UI guards are cosmetic, the server enforces access)
Auth screens: `src/pages/SignIn.tsx`, the Forgot password form inside the Sign in card (`src/components/ForgotForm.tsx`, also reachable at `/forgot-password`), `src/pages/ResetPassword.tsx` (opened from the emailed link, `/reset-password?token=`), and `src/pages/ChangePassword.tsx` (signed-in password change). Logic: `supabase/functions/_shared/passwordReset.ts`; Vercel routes `api/request-password-reset.ts`, `api/complete-password-reset.ts`, `api/send-temp-password.ts` (Super Administrator only, emails a temporary password; migration 0033 adds `temp_password_expires_at`); table `password_reset_tokens` (migration 0032, hashed tokens, service role only).
`/` (dashboard by active role) · `/book` · `/bookings` · `/scan` · `/r/:code` · `/notifications` · `/photo/:bookingId` ·
Head of Department: `/approvals` `/schedule` `/photos` `/analytics` · Registrar: `/buildings` `/rooms` `/departments` `/calendar` `/photos` `/analytics` · Super Administrator: `/users` `/analytics` (analytics scope enforced by `analytics()` / `account_analytics()`, migrations 0010 and 0043; Registrar campus analytics adds a building filter and room-hour comparisons, while Head-only Faculty details use `department_operations_analytics()`, migration 0037). Registrar Departments manages normalized programs and safely archived departments (migration 0045); Head and Deputy assignments remain in Super Administrator > Department leadership. The Registrar Operations Copilot is on the Registrar Dashboard and Analytics (migration 0044).
Nav per role (spec section 5): Faculty = Home, Schedule, Book, Scan QR, My Bookings · Head = Home, Approvals, Schedule, Book, Scan QR, My Bookings · Registrar = Home, Buildings (rooms live inside each building; `/rooms` redirects), Departments · Admin = Home, Users. A user with several roles switches workspace in the top bar (`src/lib/view.tsx`).

## Data model (`supabase/migrations/0001`-`0008`)
Tables: `buildings` `departments` `profiles` (roles[] stack) `rooms` (owner dept or Shared, `qr_secret`, `room_type`, `reference_photo_path`) `academic_calendar` `bookings` (class `instructor_id` link, **exclusion constraint** `no_double_booking` on `room_id` + `time_range` for live statuses) `waitlist` `approval_requests` `room_photos` `notifications` `audit_log` `schedule_imports` `push_subscriptions` `ai_usage`.

Schedule imports match instructor names to a unique active Faculty profile in the importing department. The Head reviews the match, and ambiguous or unmatched names remain unassigned. Confirmed instructor links appear in the Faculty member's personal schedule separately from the importing account.

The Head of Department Schedule page groups confirmed imports by program and section for the selected term. Print / Save produces one combined A4 landscape PDF with one timetable page per section. Import review captures program, year, adviser, student count, course code, and units alongside each schedule.

Every booking path calls **`book_room()`**: form, NLP (`source=nlp`), QR walk-in, schedule import (`source=schedule`), and `book_recurring()`.

Key database functions: `book_room` `book_recurring` `decide_booking` `cancel_booking` `find_rooms`/`rank_rooms` `join_waitlist` `walk_in` (service role only) `room_scan` `revoke_provisional` `release_no_shows` `escalate_overdue` `send_reminders` `send_photo_reminders` · `faculty_dashboard` `head_dashboard` `registrar_dashboard` `admin_dashboard` `room_status_now` · `create/update/confirm/cancel_schedule_import` `schedule_analyze` · `photo_eligibility` `record_photo` (service role only) `review_photo` `contest_photo` `can_review_room` · `ai_check_and_log` · `room_qr_link` `revoke_room_qr`.

## Edge Functions (`supabase/functions/`, server-side only; secrets listed in `.env.example`)
`walk-in` (presence check) · `admin-create-user` (random password nobody sees; the person sets their own by emailed link) · `account-email-webhook` (signature-verified Resend events) · `set-user-active` (also blocks the login) · `change-password` (the only thing that clears `must_change_password`) · `deliver-notifications` (email + push) · `nlp-booking` · `parse-schedule` · `submit-photo` · `purge-photos`. Migration `0030_account_email_delivery.sql` stores delivery state and aggregate analytics by department. Shared, tested logic in `_shared/` (`ai.ts` Gemini REST client, `nlp.ts`, `schedule.ts` (also used by the browser), `schedule-ai.ts`, `photo.ts`, `blur.ts`, `http.ts`). Scheduler: `supabase/cron.sql` (run once in the SQL editor).

## Key front-end files
`src/components/` AppShell, ui, form, charts, Hero, RoomResults, BookConfirm, AssistantChat, ScheduleImport · `src/hooks/` useData, useBooking, useStaffData, useSchedule, usePhotos, useAssistant · `src/lib/` supabase, auth, view, format, push, functions, qr (scanned-link rules).

Brand images: `public/brand/seal.png` (header logo), `public/favicon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`; made by `scripts/make-brand.mjs` from `design/brand/campus-photo-source.png` (source only, not shipped). Install icons are kept out of the offline pre-cache.

Setup for a real project: `docs/SETUP.md`; dev data `supabase/seed.sql`; first admin `supabase/bootstrap.sql`.

## Privacy (migrations 0007-0008)
Bookings: own, ones you approve, rooms you review (owning head/deputy; registrar for Shared rooms), and a Dept. Head's department classes. Profiles: own row + people behind bookings/photos you may see; **email column hidden from everyone, admin gets it via `admin_users()`**. Audit log: admin = account events, registrar = the rest. While `profiles.must_change_password` is true, `has_role()`, `can_book_now()` and `book_room()` refuse. Keep every new query consistent with this.

## Database function access (migration 0006)
Anonymous visitors can run NO function; browsers can run only the reviewed `USER_FACING` list in `scripts/test-db.mjs`; helpers/triggers/scheduler are system-only. **End every migration that adds a function with `select public.lock_down_functions();`** (PostgreSQL makes new functions runnable by everyone, and that cannot be turned off per schema). The test suite fails if a function is left open or a new browser-callable one is not reviewed.

## Hard invariants to protect
No double booking (DB constraint) · permissions enforced server-side · pending requests hold the slot and are never auto-approved · AI never writes data, only returns validated JSON · no secrets in `VITE_*` · photos blurred before storage and purged in 30-90 days.

## Faculty dashboard refresh (2026-11-20)

Faculty home uses the existing dashboard and availability RPCs to show the next booking, room search, available rooms, and personal activity. Scoped reads supply the booking location and flagged photo link. The booking form opens first at `/book`. Both search modes share the results and receipt components. The mobile department head menu keeps personal booking routes under More.

`scripts/test-timetable-browser.mjs` covers the timetable, search modes, instant and pending bookings, repeating requests, and mobile navigation with local fixtures. Preview images are in `artifacts/timetable/`.

## Department Head dashboard (2026-11-20)

`src/pages/HeadDashboard.tsx` has a short department header, four metric cards, primary management actions, pending request preview, schedule status, and utilization. `.head-*` styles in `src/styles/index.css` provide a full desktop grid and stacked mobile panels. `src/hooks/useApprovals.ts` is shared by the dashboard preview and `src/pages/Approvals.tsx`, keeping the same RLS-protected query, recurring grouping, and decision path. `AppShell.tsx` groups Head desktop links into Department / Personal booking and calls the personal history My Bookings. Browser fixture screenshots: `artifacts/head-dashboard/`.

## Workspace sizing (2026-11-20)

Shared `.workspace-*` sizing lives in `src/styles/index.css`. Page variants: `workspace-page--wide` (1600px, management), `--form` (1200px, task/list/form), and `--focused` (800px, scanning/photo). Admin/Registrar use `workspace-dashboard`, the shared Hero and Page components, and `workspace-metric` cards. Head retains `.head-*`; Faculty retains its mobile layout and uses the same 1600px desktop maximum. Shared UI Card/Button/SectionTitle classes, form `inputCls`, charts, AppShell switcher, and Dialog sizing propagate across role workspaces. `.workspace-filter` keeps building filter selects at their natural width. QA screenshots: `artifacts/workspace-sizing/`.

## Buildings directory and room QR signs (2026-11-20)

`src/pages/Buildings.tsx`: compact table default, stacked mobile directory, retained photo/card option, summary line, search/filters/sort, and grouped actions. `.directory-*` styles in `src/styles/index.css` include responsive and print layouts. `src/components/ActionsMenu.tsx` is a native disclosure with Tab navigation, outside-click dismissal, and Escape focus restoration.

`src/components/RoomQrDialog.tsx` opens the existing QrPanel directly from each room in BuildingDetail. `src/components/RoomExtras.tsx` handles signed QR loading, revocation, retry, high-resolution rendering, and stale-response guards. `src/lib/print.ts` prints a standalone A5 room sign through an isolated iframe and restores focus; it does not print application controls or edit forms. Existing room_qr_link/revoke_room_qr authorization remains unchanged. BuildingDetail reads current room availability from useRoomsNow.

`node scripts/test-directory-browser.mjs` is an optional browser regression suite. It requires the dev server at `http://127.0.0.1:5173`, configured public Supabase environment values, Chrome, and a Playwright installation available to Node. Set `PLAYWRIGHT_MODULE` to an external Playwright module file URL if it is not installed locally; `PLAYWRIGHT_CHANNEL` defaults to `chrome`. The suite mocks authentication, API responses, and print calls in the browser, so it makes no live service writes. It checks directory interactions and decodes real generated QR images; printing hardware is not tested. QA screenshots: `artifacts/buildings-directory/`.

## Building bulk QR export (2026-11-20)

`src/components/BuildingQrExportDialog.tsx` is opened from BuildingDetail's Export room QR codes action. `src/lib/roomQrExport.ts` loads all active rooms for that building with pagination, prepares signed QR labels in batches of four, and builds a self-contained A4 HTML document with embedded QR images and safely escaped text. Downloads use the existing downloadText helper with an HTML MIME type. `src/lib/print.ts` now exposes printDocument, shared by the bulk sheet and existing single-room printRoomQr.

`node scripts/test-bulk-qr-browser.mjs` uses the same dev-server/Chrome/PLAYWRIGHT_MODULE setup as test-directory-browser.mjs. It mocks API/auth/printing, verifies pagination and full-building scope, decodes every generated QR image, checks downloaded HTML, renders a fixture PDF, and tests failure/retry/cancellation and responsive previews. No live backend writes or printer hardware are exercised. Artifacts: artifacts/bulk-room-qr/.

## Administrative overview (2026-11-21)

RegistrarDashboard now uses `.operations-overview` / `.overview-*` styles with `OverviewHeader`, `BookingActivityChart`, and pure `lib/overview.ts` data guards. It retains existing dashboard RPCs and adds cached reference/live-status reads to enrich operational checks, building rows, and least-used room metadata. Historic per-room booking counts are unavailable in the existing contracts and are explicitly marked as such. The range remains the supported 30-day period. AdminDashboard also uses the compact header while retaining account-only behavior.

Shared shell styles are `.shell-*`; ActionsMenu accepts a React node label for the profile dropdown and retains its existing dismissal/focus behavior. Palette tokens are aligned between index.css and tailwind.config.js.

Run `node scripts/test-overview.mjs` for pure data checks. Run `node scripts/test-overview-browser.mjs` with the dev server and an installed Playwright/Chrome for isolated browser QA; `BASE_URL` defaults to http://localhost:5173, and `PLAYWRIGHT_MODULE` can point to an external Playwright module URL. Screenshots: artifacts/overview-redesign/. No live backend writes occur in these fixtures.

## Refined Buildings presentation (2026-11-21)

Buildings.tsx retains its existing state, hooks, actions, and routing. The directory-browser section groups the toolbar and display controls. BuildingMetrics and OperatingHours share the card/mobile entry layout. The main .directory-* stylesheet block defines the updated responsive presentation; AppShell's shell-brand and active navigation styles provide the matching shared polish. No additional icon or UI dependency is required.

Run scripts/test-buildings-design-browser.mjs with the same external PLAYWRIGHT_MODULE/Chrome setup as the directory regression suite, against http://localhost:5173. Its supplied campus fixture is isolated from production data. It validates both the requested example totals and the responsive card composition. Screenshots: artifacts/buildings-refined/cards-*.png and long-name.png.


## Shared dashboard composition

All four dashboard pages use `src/components/DashboardFrame.tsx`. It supplies the campus greeting, metric/calendar layout, and calendar date navigation using `useCalendar`. Each dashboard supplies its existing authorized metrics and work sections. `src/styles/shared-dashboard.css` is imported after the existing role styles and supplies the common theme. `scripts/test-shared-dashboard-browser.mjs` verifies role reads, responsive layouts, calendar selection/month navigation, page search, and calendar error recovery. Preview screenshots are in `artifacts/shared-dashboard/`.


## Academic calendar workspace

The registrar's Calendar.tsx uses academic.css for a centered layout with education-level tabs, the active-term summary, a responsive terms table, and holidays. Existing academic.ts functions determine year grouping and automatic term status. ActionsMenu opens row actions, and Dialog confirms deletion. scripts/test-calendar-browser.mjs covers layout, keyboard tabs, year navigation, isolated term and holiday mutations, error recovery, and dark mode. Screenshots are in artifacts/calendar-redesign/.


## Department dashboard work area

HeadDashboard.tsx orders the lower dashboard as department tasks, pending approvals, activity summary, utilization, and recent activity. Scoped dh-workspace styles in shared-dashboard.css size panels to their contents. scripts/test-head-workspace-browser.mjs verifies isolated workflows and responsive states, with previews in artifacts/head-workspace/.

`node scripts/test-room-timeline-browser.mjs` checks Find a room's timeline with mocked auth and API (same dev-server/Chrome/PLAYWRIGHT_MODULE setup as the other browser suites): 320 to 1440px in light and dark with no sideways page scroll, privacy of other people's bookings, click/drag/clamp selection, blocked past/busy/unavailable slots, holiday banner, hand-off to the confirmation, and the assistant jumping to the day, ranking, highlighting and carrying its title. Also covers phone room cards and free-time chips, the phone week list and the desktop week grid. No live writes. Screenshots: artifacts/room-timeline/.

`node scripts/test-ai-scheduling-browser.mjs` checks the AI Scheduling floating panel (open/close, Ctrl+K, Escape, remembered state, book-again chip, room cards, Review hand-off to `/book`, no sideways scroll at 320/390/430/1440). Same dev-server/Chrome/PLAYWRIGHT_MODULE setup as the other browser suites; mocks auth and API, no live writes. Screenshots: artifacts/ai-scheduling/.

`node scripts/test-import-browser.mjs` checks the single import drop zone (same dev-server/Chrome/PLAYWRIGHT_MODULE setup as the other browser suites): CSV, Excel, PDF and photo are detected from file contents by choosing and by drag-and-drop, template files skip the AI, non-template spreadsheets go to the AI as text, .xls and unsupported files are refused, and rooms import accepts Excel or CSV only. Widths 320, 390, 430 and 1440. The parse-schedule function is mocked; no live writes.

`node scripts/test-print-rows.mjs` checks the printed table rows (floor grouping, subtotals, totals). `node scripts/test-print-browser.mjs` uses the same dev-server/Chrome/PLAYWRIGHT_MODULE setup as the other browser tests and checks that print mode shows the table for a building (collapsed floors in full, filters respected) and the Buildings list, and leaves other pages untouched.

## Schedule PDF reader (2026-11-27)
`src/lib/pdfGrid.ts` (pure grid reader, shared by app and tests) and `src/lib/pdfRead.ts` (browser loader, lazy `pdfjs-dist`). Migration `0020_import_review.sql` holds extracted data, issues, aliases and rules. Tests: `scripts/test-pdf-reader.mjs`, `scripts/test-pdf-reader-browser.mjs`, `scripts/test-import-expected.mjs`; real fixtures in git-ignored `scripts/fixtures/`.

## Schedule import (2026-11-27)
PDF or photo only. Digital PDF: `pdfGrid.ts` (reader) -> `importMatch.ts` (cleaning, matching, saved answers) -> `importCheck.ts` (checks) -> `ImportReview.tsx` (original and imported pages via `importLayout.ts`, questions from `importQuestions.ts` in `ReviewChat.tsx`, typed corrections via `import-chat` Edge Function and `importCommand.ts` in `ReviewTyping.tsx`) -> existing Check and Confirm. Comparison report: `importDiff.ts`, `importReport.ts`, `ImportReportPrint.tsx`. Learning: `importLearning.ts`, `SavedAnswers.tsx` on the Schedule page. Migrations 0020 to 0022. Tests: `npm run test:import`. Deploy steps: `docs/schedule-import-deploy.md`.

## Confirmed class timetable (2026-12-04)
`src/pages/Schedule.tsx` is shared by Heads and Faculty: Heads query their department's confirmed classes; Faculty query classes linked to their account. Day/Week views, term calendar-date filtering, and a print/PDF view use confirmed persisted bookings. `useNextClass` / `my_next_class` powers the role-scoped dashboard card. Migration `0038_schedule_timetable.sql` enforces scope and prevents the Faculty personal-booking card from duplicating the class card. Academic terms are calendar date filters because confirmed class records do not store a term ID.

## Interactive campus floor plans (2026-11-30)

src/components/FloorPlan.tsx provides campus-to-building-to-floor navigation, published room plans, and the Registrar draft editor. The booking map uses the existing room catalog and live room-day availability. Migration 0029_floor_plan_layouts.sql stores published layouts separately from Registrar-only drafts; save and publish RPCs validate room ownership, geometry, semantic object types, hosted openings and furnishings, and complete floor coverage. The shared SVG scene draws architectural walls, door swings, windows, corridors, stairs, entrances, and room equipment. No room or booking data is duplicated in layout JSON.

## Floor plan images and 3D room interiors (2026-12-04)

Registrar uploads PNG/JPEG/WebP floor plan images (10 MB maximum) from `FloorPlan.tsx`; they are private in the `floor-plans` Storage bucket and appear as a tracing underlay in the editor and booking map. `lib/floorPlanDetect.ts` detects enclosed regions, while the Registrar-only `detect-floor-plan` Edge Function uses the existing Gemini vision client to read printed labels. Region-label and exact catalog matches are suggestions shown in a review panel; each area can be assigned to a catalog room, added as a named non-bookable Storage room or Office, left unassigned, or removed before applying. Migration `0040_floor_plan_spaces.sql` validates and stores named non-bookable features in the layout without creating bookable room records. Registrar can enter building width and length in meters or feet; values are normalized to meters and feed the 3D footprint. The editor no longer shows the Plan scale / two-point calibration panel; existing saved scale metadata remains supported. Migrations `0034_floor_plan_sources.sql` and `0039_floor_plan_dimensions.sql` store source images, dimensions, and scale metadata separately from layout JSON and carry them from draft to publish. `Campus3D.tsx` sends published room rectangles, non-bookable office/storage features, scale metadata, signed room reference photos, and the source-image link to `public/campus-3d.html`; its Three.js scene uses real footprint dimensions for building shells and room plates, and the room detail panel shows its reference photo. CAD/DWG parsing remains unsupported.
Registrar uploads PNG/JPEG/WebP floor plan images (10 MB maximum) from `FloorPlan.tsx`; they are private in the `floor-plans` Storage bucket and appear as a tracing underlay in the editor and booking map. `lib/floorPlanDetect.ts` detects enclosed regions, while the Registrar-only `detect-floor-plan` Edge Function uses the existing Gemini vision client to read printed labels. Region-label and exact catalog matches are suggestions shown in a review panel; each area can be assigned to a catalog room, added as a named non-bookable Storage room or Office, left unassigned, or removed before applying. Migration `0040_floor_plan_spaces.sql` validates and stores named non-bookable features in the layout without creating bookable room records. The Registrar editor has a larger canvas, zoom/fit controls, collapsible/widenable tools, grouped panels, a contextual inspector, and persistent save/publish actions. Registrar can enter building width and length in meters or feet; values are normalized to meters and feed the 3D footprint. The editor no longer shows the Plan scale / two-point calibration panel; existing saved scale metadata remains supported. Migrations `0034_floor_plan_sources.sql` and `0039_floor_plan_dimensions.sql` store source images, dimensions, and scale metadata separately from layout JSON and carry them from draft to publish. `Campus3D.tsx` sends published room rectangles, non-bookable office/storage features, scale metadata, signed room reference photos, and the source-image link to `public/campus-3d.html`; its Three.js scene uses real footprint dimensions for building shells and room plates, and the room detail panel shows its reference photo. CAD/DWG parsing remains unsupported.

## QR room booking (2026-12-04)

`src/pages/RoomScan.tsx` shows status-only to non-bookers. Faculty and Heads see the scanned room's day/week timeline from `room_day`, with Book now using the existing location/Wi-Fi checked `walk-in` Edge Function and Book for later using `RoomTimeline` free-slot selection plus `BookConfirm`. Busy intervals can request alternatives through `useFindRooms(true)` / `assistant_find_rooms`; PostgreSQL availability and room ranking decide the candidates, and `BookConfirm` still requires the user's confirmation. `RoomTimelineViews.tsx` exposes busy interval choices on phones so users can request alternatives there too. No booking or schedule is bypassed or auto-saved.
