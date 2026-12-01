# Graph Report - roomwise  (2026-12-01)

## Corpus Check
- 275 files · ~238,052 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2381 nodes · 6175 edges · 127 communities (102 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 59 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `172a5867`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- BuildingDetail.tsx
- RoomTimeline.tsx
- test-auth.mjs
- test-import-report.mjs
- ImportReview.tsx
- schedule.ts
- ScheduleImport.tsx
- bookings
- test-db.mjs
- Skeleton
- test-import-questions.mjs
- pdfGrid.ts
- ai.ts
- submit-photo/index.ts
- public
- profiles
- nlp-booking/index.ts
- Buildings.tsx
- TimetableDialog.tsx
- Calendar.tsx
- App.tsx
- importMatch.ts
- nlp.ts
- FormError
- VenueQr.tsx
- rooms
- Analytics.tsx
- main.tsx
- 0005_ai_features.sql
- test-nlp-accuracy.mjs
- importLayout.ts
- FloorPlan.tsx
- Account.tsx
- buildings
- devDependencies
- importCommand.ts
- printRows.ts
- test-import-review.mjs
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- Notifications.tsx
- handleSetActive
- mail.ts
- importReport.ts
- Activity log
- test-room-timeline-browser.mjs
- test-ui.mjs
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- supabase.ts
- auth.tsx
- import-accuracy.mjs
- Scan.tsx
- CLAUDE.md: RoomWise
- Book
- room_utilization
- useAuth
- dependencies
- check-seed.mjs
- Notifications.tsx
- RegistrarDashboard.tsx
- compilerOptions
- 0001_core.sql
- ref_node_fs
- 0020_import_review.sql
- AssistantChat.tsx
- Hero.tsx
- Button
- HeadDashboard.tsx
- image.ts
- credentials.ts
- ProgramEditor
- ChangeDeps
- scripts
- DepartmentSchedules.tsx
- test-import-review-browser.mjs
- assistant_suggestions
- make-brand.mjs
- test-timetable-browser.mjs
- ResetDeps
- Schedule import: deploy checklist
- view.tsx
- test-ai-scheduling-browser.mjs
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- SchedulingCopilot.tsx
- useStaffData.ts
- password.ts
- ErrorBoundary.tsx
- test-import-expected.mjs
- CreateDeps
- RecoverDeps
- account-email-webhook/index.ts
- imports
- imports
- imports
- imports
- imports
- imports
- imports
- imports
- imports
- BookingActivityChart.tsx
- merge-departments.sql
- react-router-dom
- imports
- imports
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `Button()` - 96 edges
2. `cx()` - 87 edges
3. `RoomWise decisions` - 81 edges
4. `Skeleton()` - 71 edges
5. `react` - 68 edges
6. `bookings` - 63 edges
7. `profiles` - 62 edges
8. `Card()` - 61 edges
9. `rooms` - 58 edges
10. `@phosphor-icons/react` - 56 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts
- `2026-11-22 · Sidebar: navigation only, collapsible` --references--> `useApprovals()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useApprovals.ts
- `2026-11-27 · Schedule import accuracy: Stage 8 (comparison report)` --references--> `renderPageImages()`  [INFERRED]
  docs/activity-log.md → src/lib/pdfRead.ts
- `2026-11-22 · Academic calendar redesign with automatic terms` --references--> `yearOf()`  [INFERRED]
  docs/DECISIONS.md → src/lib/academic.ts
- `2026-11-24 AI Scheduling floating assistant` --references--> `useMyBookings()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts

## Import Cycles
- None detected.

## Communities (127 total, 25 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.03
Nodes (78): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+70 more)

### Community 1 - "BuildingDetail.tsx"
Cohesion: 0.11
Nodes (37): BuildingDialog(), save(), FloorDialog(), save(), run(), RoomDialog(), save(), ReferencePhoto() (+29 more)

### Community 2 - "RoomTimeline.tsx"
Cohesion: 0.11
Nodes (47): Availability, AvailabilityLabel(), DirectoryRoom, DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel (+39 more)

### Community 3 - "test-auth.mjs"
Cohesion: 0.24
Nodes (8): activeDeps(), change(), changeDeps(), good, reset(), resetDeps(), setActive(), handleChangePassword()

### Community 4 - "test-import-report.mjs"
Cohesion: 0.09
Nodes (23): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, before, before50, diffs, issues, m, pages, rooms (+15 more)

### Community 5 - "ImportReview.tsx"
Cohesion: 0.06
Nodes (49): aliases, answers, auto, first, newRules, open2, pages, refs (+41 more)

### Community 6 - "schedule.ts"
Cohesion: 0.09
Nodes (32): RFC-4180, 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), cfg, client, rooms, cors, reply, decodeBase64() (+24 more)

### Community 7 - "ScheduleImport.tsx"
Cohesion: 0.11
Nodes (23): DAYS, keyed(), Kind, Row, ScheduleImport(), begin(), onFile(), ai() (+15 more)

### Community 8 - "bookings"
Cohesion: 0.08
Nodes (19): decide_booking(), release_no_shows(), waitlist, book_recurring(), bookings_freed(), bookings_freed_t, can_book_now(), cancel_booking() (+11 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "Skeleton"
Cohesion: 0.14
Nodes (30): ColumnChart(), day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown() (+22 more)

### Community 11 - "test-import-questions.mjs"
Cohesion: 0.12
Nodes (15): caps, m, pages, qs, refs, rows, task, Action (+7 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.07
Nodes (23): rooms, Box, collectPage(), cx(), cy(), Day, DAY_WORDS, DAYS (+15 more)

### Community 13 - "ai.ts"
Cohesion: 0.09
Nodes (27): zod@^4.6.7, zod, cors, day, input, reply, cors, reply (+19 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.11
Nodes (28): cases, cfg, client, rectangle(), syntheticRoom(), AiConfig, anonymize(), Anonymized (+20 more)

### Community 15 - "public"
Cohesion: 0.10
Nodes (21): lock_down_functions(), send_reminders(), ai_check_and_log(), _head_dept(), record_photo(), lock_down_functions(), lock_down_functions(), delete_import_alias() (+13 more)

### Community 16 - "profiles"
Cohesion: 0.11
Nodes (26): admin_users(), book_room(), can_book_now(), has_role(), is_booking_approver(), my_department(), approval_requests, book_room() (+18 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.09
Nodes (24): @supabase/supabase-js@^2.119.1, @supabase/supabase-js, cors, reply, cors, reply, cors, reply (+16 more)

### Community 18 - "Buildings.tsx"
Cohesion: 0.07
Nodes (49): ActionsMenu(), ImportRoomsDialog(), Designation, RoomStatusValue, useRoomList, BlockBox, BUILDING_STATUSES, buildingCampus() (+41 more)

### Community 19 - "TimetableDialog.tsx"
Cohesion: 0.24
Nodes (15): dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), useBusyBlocks(), addDaysKey(), hhmm() (+7 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.14
Nodes (21): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), currentYear(), daysBetween(), Level (+13 more)

### Community 21 - "App.tsx"
Cohesion: 0.13
Nodes (32): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+24 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.11
Nodes (22): codes, rooms, buildImport(), cleanText(), DAY_NUM, ImportResult, IssueCode, jaroWinkler() (+14 more)

### Community 23 - "nlp.ts"
Cohesion: 0.12
Nodes (24): q(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp(), hasAmbiguousClockTime(), iso() (+16 more)

### Community 24 - "FormError"
Cohesion: 0.12
Nodes (28): 2026-11-24 AI Scheduling floating assistant, VenueReservations(), BookArgs, FindArgs, rpc(), SeriesResult, useBook(), useCancelBooking() (+20 more)

### Community 25 - "VenueQr.tsx"
Cohesion: 0.12
Nodes (23): qrcode, BuildingQrExportDialog(), generate(), print(), sheet(), ConfirmButton(), QrPanel(), load() (+15 more)

### Community 26 - "rooms"
Cohesion: 0.17
Nodes (11): qr_token(), revoke_room_qr(), room_qr_link(), room_scan(), walk_in(), photo_eligibility(), assign_building_campus, can_book_now() (+3 more)

### Community 27 - "Analytics.tsx"
Cohesion: 0.17
Nodes (24): Analytics, AnalyticsScope, useAccountAnalytics(), Accounts(), Activity(), addDays(), Analytics(), Approvals() (+16 more)

### Community 29 - "0005_ai_features.sql"
Cohesion: 0.09
Nodes (18): academic_calendar, schedule_imports, ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), confirm_schedule_import(), contest_photo() (+10 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "importLayout.ts"
Cohesion: 0.12
Nodes (18): 2026-11-27 · Schedule import accuracy: Stage 6 (redraw in the original layout), badge(), badgeSvg(), clock(), DAY_COL, esc(), FILL, layoutSheet() (+10 more)

### Community 32 - "FloorPlan.tsx"
Cohesion: 0.06
Nodes (53): bound(), boxKind(), campusName(), containFurniture(), DragState, featureSeed, FloorPlanEditor(), addFeature() (+45 more)

### Community 33 - "Account.tsx"
Cohesion: 0.13
Nodes (21): ThemeToggle(), apply(), media(), Palette, PALETTES, read(), readPalette(), ThemePref (+13 more)

### Community 34 - "buildings"
Cohesion: 0.10
Nodes (33): bookings, buildings, faculty_dashboard(), room_photos, room_status_now(), rooms, head_dashboard(), registrar_dashboard() (+25 more)

### Community 35 - "devDependencies"
Cohesion: 0.09
Nodes (29): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+21 more)

### Community 36 - "importCommand.ts"
Cohesion: 0.09
Nodes (33): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), answer(), CheckCode, checkImport(), CheckIssue, clashes(), DAY, fmt() (+25 more)

### Community 37 - "printRows.ts"
Cohesion: 0.15
Nodes (12): f3, f4, f9, buildingRows(), byCode(), floorGroups(), plural(), PrintBuilding (+4 more)

### Community 38 - "test-import-review.mjs"
Cohesion: 0.15
Nodes (9): caps, caps50, m, pages, refs, rows, start, start50 (+1 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.10
Nodes (13): aiCalls, aiRow, errors, expectError(), expectPreview(), file(), files, main (+5 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "Notifications.tsx"
Cohesion: 0.30
Nodes (10): disablePush(), enablePush(), getPushState(), KEY, pushConfigured, PushState, pushSupported(), toKey() (+2 more)

### Community 43 - "handleSetActive"
Cohesion: 0.25
Nodes (8): create(), createDeps(), ActiveDeps, handleCreateUser(), handleRecoverPassword(), handleResetPassword(), handleSetActive(), reply()

### Community 44 - "mail.ts"
Cohesion: 0.09
Nodes (28): Note, deliver(), Env, isLocal(), mailConfigured(), providerOf(), sendMail(), sendNotification() (+20 more)

### Community 45 - "importReport.ts"
Cohesion: 0.08
Nodes (27): 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), react-dom@^18.3.1, pdfjs-dist, react-dom, mount(), mount(), ImportReportPrint(), printReport() (+19 more)

### Community 46 - "Activity log"
Cohesion: 0.10
Nodes (20): 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report), 2026-11-27 · Schedule import accuracy: Stage 9 (review screen) (+12 more)

### Community 47 - "test-room-timeline-browser.mjs"
Cohesion: 0.13
Nodes (18): allRooms(), at(), bookings, buildings, catalog(), clickAt(), day(), errors (+10 more)

### Community 48 - "test-ui.mjs"
Cohesion: 0.18
Nodes (5): buildings, ctx, D, floors, rooms

### Community 49 - "SignIn.tsx"
Cohesion: 0.28
Nodes (11): CalI(), DoorI(), EyeI(), FEATURES, friendly(), LockI(), MailI(), ShieldI() (+3 more)

### Community 50 - "AGENTS.md: RoomWise"
Cohesion: 0.11
Nodes (17): 0. Read first, every session, 10. Known open items (see `docs/DECISIONS.md` section C), 1. Working agreement, 2. Stack (keep it), 3. Product rules that must never break, 4. Hard nevers, 5. Database conventions, 6. Design system (locked) (+9 more)

### Community 51 - "Setting up RoomWise on your own Supabase project"
Cohesion: 0.11
Nodes (16): 1. Create the project and note three values, 2. Apply the database, 3. First admin (and optional demo data), 4. Authentication settings, 5. Run the app, 6. Edge Functions (needed for QR walk-in, account management, AI, notifications), 7. Background jobs, 8. What the live check will cover (+8 more)

### Community 52 - "test-ai.mjs"
Cohesion: 0.09
Nodes (13): base, cfgOpus, ctx, fakeClient(), parsed, reason(), rooms, Schema (+5 more)

### Community 53 - "supabase.ts"
Cohesion: 0.09
Nodes (36): react-router-dom, @tanstack/react-query, Field(), FormError(), inputCls, PasswordInput(), SignOutButton(), photoData() (+28 more)

### Community 54 - "auth.tsx"
Cohesion: 0.27
Nodes (9): AuthState, Ctx, configured, AdminUser, Booking, FacultyDash, Profile, Role (+1 more)

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.13
Nodes (15): checks, DAY, E, F, got, key(), m, ms (+7 more)

### Community 56 - "Scan.tsx"
Cohesion: 0.33
Nodes (5): qr-scanner, routeFromQr(), venueToken, venueTypedCode, Scan()

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "Book"
Cohesion: 0.19
Nodes (15): CampusFloorPicker(), FloorPlanView(), canReserve(), useEquipmentOptions(), Book(), chooseFloor(), clearSearch(), inspectRoom() (+7 more)

### Community 59 - "room_utilization"
Cohesion: 0.38
Nodes (3): send_photo_reminders(), room_utilization(), set_avatar()

### Community 60 - "useAuth"
Cohesion: 0.20
Nodes (18): AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor(), NavItem (+10 more)

### Community 61 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, @fontsource-variable/inter@^5.3.0, pdfjs-dist@6.5.438, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1, react-router-dom@^6.30.6 (+3 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.13
Nodes (10): boot, db, dev, n(), secret, seed, BROWSER, failed (+2 more)

### Community 63 - "Notifications.tsx"
Cohesion: 0.21
Nodes (14): ago(), dayKey(), NotificationPanel(), TONE, useNotifications(), useUnread(), useAuth(), action() (+6 more)

### Community 64 - "RegistrarDashboard.tsx"
Cohesion: 0.14
Nodes (22): issues, liveRooms, rooms, Department, rpc(), useAnalytics(), useRegistrarDash(), activityTotal() (+14 more)

### Community 65 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+6 more)

### Community 66 - "0001_core.sql"
Cohesion: 0.12
Nodes (18): audit(), audit_log, bookings_room_idx, bookings_user_idx, check_in(), escalate_overdue(), has_role(), notifications (+10 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.15
Nodes (7): allowed, assets, entry, B, depts, floors, rooms

### Community 68 - "0020_import_review.sql"
Cohesion: 0.24
Nodes (8): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule(), update_import_alias()

### Community 69 - "AssistantChat.tsx"
Cohesion: 0.13
Nodes (31): AssistantChat(), extrasFor(), retime(), say(), search(), send(), EXAMPLES, Msg (+23 more)

### Community 70 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 71 - "Button"
Cohesion: 0.08
Nodes (33): @phosphor-icons/react, react, read-excel-file, CameraDialog(), PhotoMenu(), Dialog(), FileDrop(), onFile() (+25 more)

### Community 72 - "HeadDashboard.tsx"
Cohesion: 0.15
Nodes (31): 2026-11-22 · Department Head dashboard redesign, InlineError(), Panel(), Pill(), Tone, ApprovalRow, useApprovals(), useDecide() (+23 more)

### Community 73 - "image.ts"
Cohesion: 0.38
Nodes (4): upload(), useAvatarActions(), useAvatarUrl(), toJpeg()

### Community 74 - "credentials.ts"
Cohesion: 0.22
Nodes (8): ActiveBody, ChangeBody, CreateBody, FORBIDDEN_ADMIN, RecoverBody, Reply, ResetBody, ROLES

### Community 75 - "ProgramEditor"
Cohesion: 0.48
Nodes (6): clean(), ProgramEditor(), addMany(), has(), rename(), restore()

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "DepartmentSchedules.tsx"
Cohesion: 0.24
Nodes (17): Empty(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard(), hrs(), localDay() (+9 more)

### Community 79 - "test-import-review-browser.mjs"
Cohesion: 0.22
Nodes (3): clash, open(), rooms

### Community 80 - "assistant_suggestions"
Cohesion: 0.39
Nodes (5): assistant_find_rooms(), assistant_outcomes, assistant_suggestions, assistant_suggestions_owner, book_suggestion()

### Community 81 - "make-brand.mjs"
Cohesion: 0.18
Nodes (8): imagescript@^3.20.4, imagescript, CX, CY, inner, mask, R, seal

### Community 82 - "test-timetable-browser.mjs"
Cohesion: 0.22
Nodes (5): buildings, errors, floors, main, rooms

### Community 84 - "Schedule import: deploy checklist"
Cohesion: 0.25
Nodes (7): 1. Database (Supabase SQL editor), 2. Edge Functions, 3. App, 4. Check after deploying, 5. Tests before each release, Not covered by tests, Schedule import: deploy checklist

### Community 85 - "view.tsx"
Cohesion: 0.28
Nodes (8): Ctx, read(), View, viewLabel, ViewProvider(), setView(), ViewState, write()

### Community 86 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 87 - "test-import-report-browser.mjs"
Cohesion: 0.29
Nodes (5): errors, first, rooms, sizes, task

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "SchedulingCopilot.tsx"
Cohesion: 0.60
Nodes (4): readOpen(), saveOpen(), SchedulingCopilot(), toggle()

### Community 90 - "useStaffData.ts"
Cohesion: 0.07
Nodes (31): AcademicLevel, AccountAnalytics, AdminDash, BuildingPurpose, BuildingStatus, BusyBlock, CalendarEntry, ClassRow (+23 more)

### Community 91 - "password.ts"
Cohesion: 0.33
Nodes (3): COMMON, generateTempPassword(), MAX_PASSWORD_BYTES

### Community 92 - "ErrorBoundary.tsx"
Cohesion: 0.40
Nodes (3): describeError(), ErrorBoundary, httpErrors

### Community 93 - "test-import-expected.mjs"
Cohesion: 0.33
Nodes (3): DAYS, E, rooms

### Community 97 - "imports"
Cohesion: 0.40
Nodes (4): imports, imagescript, @supabase/supabase-js, zod

### Community 98 - "imports"
Cohesion: 0.40
Nodes (4): imports, imagescript, @supabase/supabase-js, zod

### Community 99 - "imports"
Cohesion: 0.40
Nodes (4): imports, imagescript, @supabase/supabase-js, zod

### Community 100 - "imports"
Cohesion: 0.40
Nodes (4): imports, imagescript, @supabase/supabase-js, zod

### Community 101 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 102 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 103 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 104 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 105 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 121 - "react-router-dom"
Cohesion: 0.21
Nodes (15): Action, DashboardFrame(), DashboardTile(), rpc(), useBookingLocation(), useFacultyDash(), useLatestFlaggedPhoto(), useRoomsNow() (+7 more)

### Community 122 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 944 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `account-email-webhook/index.ts`, `devDependencies`, `schedule.ts`, `ai.ts`, `submit-photo/index.ts`, `SignIn.tsx`, `supabase.ts`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.02531645569620253 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `BuildingDetail.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `ScheduleImport.tsx`, `Skeleton`, `Buildings.tsx`, `TimetableDialog.tsx`, `Calendar.tsx`, `App.tsx`, `FormError`, `VenueQr.tsx`, `Analytics.tsx`, `main.tsx`, `importLayout.ts`, `FloorPlan.tsx`, `Account.tsx`, `devDependencies`, `Notifications.tsx`, `importReport.ts`, `SignIn.tsx`, `supabase.ts`, `auth.tsx`, `Scan.tsx`, `Book`, `useAuth`, `dependencies`, `Notifications.tsx`, `RegistrarDashboard.tsx`, `AssistantChat.tsx`, `Hero.tsx`, `HeadDashboard.tsx`, `DepartmentSchedules.tsx`, `view.tsx`, `SchedulingCopilot.tsx`, `useStaffData.ts`, `ErrorBoundary.tsx`, `BookingActivityChart.tsx`, `react-router-dom`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `BuildingDetail.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `Button()` connect `Button` to `BuildingDetail.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `ScheduleImport.tsx`, `Skeleton`, `Buildings.tsx`, `TimetableDialog.tsx`, `Calendar.tsx`, `App.tsx`, `FormError`, `VenueQr.tsx`, `FloorPlan.tsx`, `Account.tsx`, `Notifications.tsx`, `supabase.ts`, `Scan.tsx`, `Book`, `AssistantChat.tsx`, `HeadDashboard.tsx`, `useStaffData.ts`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `RoomTimeline.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10957910014513789 - nodes in this community are weakly interconnected._