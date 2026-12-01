# Graph Report - roomwise  (2026-12-01)

## Corpus Check
- 278 files · ~238,711 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2381 nodes · 6172 edges · 133 communities (108 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 58 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `19cacde2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- FloorDialog.tsx
- RoomTimeline.tsx
- test-auth.mjs
- ImportReview
- ImportReview.tsx
- schedule.ts
- ImportReview.tsx
- bookings
- test-db.mjs
- Button
- test-import-questions.mjs
- pdfGrid.ts
- ai.ts
- submit-photo/index.ts
- public
- profiles
- nlp-booking/index.ts
- campus.ts
- Buildings.tsx
- Calendar.tsx
- App.tsx
- importMatch.ts
- nlp.ts
- BookConfirm.tsx
- roomQrExport.ts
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
- BuildingDetail.tsx
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- importCheck.ts
- handleSetActive
- templates.ts
- FormError
- Activity log
- test-room-timeline-browser.mjs
- test-ui.mjs
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- ui.tsx
- walk-in/index.ts
- import-accuracy.mjs
- AssistantChat.tsx
- CLAUDE.md: RoomWise
- Book
- room_utilization
- AppShell.tsx
- dependencies
- check-seed.mjs
- Notifications.tsx
- RegistrarDashboard.tsx
- compilerOptions
- usePhotos.ts
- ref_node_fs
- 0020_import_review.sql
- Campus3D.tsx
- Hero.tsx
- Buildings.tsx
- HeadDashboard.tsx
- test-import-report.mjs
- credentials.ts
- ProgramEditor
- ChangeDeps
- scripts
- DepartmentSchedules.tsx
- test-import-review-browser.mjs
- vite
- make-brand.mjs
- test-timetable-browser.mjs
- ResetDeps
- Schedule import: deploy checklist
- RoomDirectory.tsx
- test-ai-scheduling-browser.mjs
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- BuildingQrExportDialog
- useStaffData.ts
- password.ts
- react-router-dom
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
- Skeleton
- imports
- imports
- vercel.json
- test-print-browser.mjs
- ImportRoomsDialog.tsx
- lock_down_functions
- imports
- types.ts
- fit

## God Nodes (most connected - your core abstractions)
1. `Button()` - 96 edges
2. `cx()` - 87 edges
3. `RoomWise decisions` - 84 edges
4. `Skeleton()` - 71 edges
5. `react` - 68 edges
6. `bookings` - 63 edges
7. `profiles` - 62 edges
8. `Card()` - 61 edges
9. `rooms` - 58 edges
10. `@phosphor-icons/react` - 56 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-22 · Sidebar: navigation only, collapsible` --references--> `useApprovals()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useApprovals.ts
- `2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections)` --references--> `ImportCommand`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/import-chat.ts
- `2026-11-27 · Schedule import accuracy: Stage 8 (comparison report)` --references--> `renderPageImages()`  [INFERRED]
  docs/activity-log.md → src/lib/pdfRead.ts
- `2026-11-27 · After Stage 14: model, GA Complab, capacity 55` --references--> `diffImport()`  [INFERRED]
  docs/activity-log.md → src/lib/importDiff.ts
- `2026-11-22 · Department Head dashboard redesign` --references--> `useDecide()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts

## Import Cycles
- None detected.

## Communities (133 total, 25 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.02
Nodes (81): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+73 more)

### Community 1 - "FloorDialog.tsx"
Cohesion: 0.27
Nodes (9): save(), FloorDialog(), save(), save(), campusError(), floorName(), nextLevel(), deleteFloor() (+1 more)

### Community 2 - "RoomTimeline.tsx"
Cohesion: 0.19
Nodes (26): RoomTimeline(), TimelineDate(), usePhone(), DOW, heat(), RoomCards(), Sel, short() (+18 more)

### Community 3 - "test-auth.mjs"
Cohesion: 0.21
Nodes (9): activeDeps(), change(), changeDeps(), good, reset(), resetDeps(), setActive(), handleChangePassword() (+1 more)

### Community 4 - "ImportReview"
Cohesion: 0.07
Nodes (36): 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), mount(), ImportReportPrint(), ImportReview(), finish(), go(), printReport(), say() (+28 more)

### Community 5 - "ImportReview.tsx"
Cohesion: 0.09
Nodes (24): aliases, answers, auto, first, newRules, pages, refs, rooms (+16 more)

### Community 6 - "schedule.ts"
Cohesion: 0.08
Nodes (33): RFC-4180, 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), file(), cfg, client, rooms, cors, reply (+25 more)

### Community 7 - "ImportReview.tsx"
Cohesion: 0.07
Nodes (32): 2026-11-27 · Schedule import accuracy: Stage 9 (review screen), mount(), EDITABLE, Override, ReviewResult, Tab, ChatEntry, keyed() (+24 more)

### Community 8 - "bookings"
Cohesion: 0.07
Nodes (39): is_booking_approver(), approval_requests, audit(), audit_log, bookings, bookings_room_idx, bookings_user_idx, check_in() (+31 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "Button"
Cohesion: 0.08
Nodes (40): @phosphor-icons/react, react, addDays(), BookConfirm(), Props, ColumnChart(), FileDrop(), inputCls (+32 more)

### Community 11 - "test-import-questions.mjs"
Cohesion: 0.12
Nodes (15): caps, m, pages, qs, refs, rows, task, Action (+7 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.09
Nodes (23): Box, collectPage(), cx(), cy(), Day, DAY_WORDS, DAYS, ExtractedClass (+15 more)

### Community 13 - "ai.ts"
Cohesion: 0.08
Nodes (29): zod@^4.6.7, zod, cors, day, input, reply, cors, reply (+21 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.11
Nodes (29): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), anonymize() (+21 more)

### Community 15 - "public"
Cohesion: 0.11
Nodes (23): room_photos, walk_in(), rank_rooms(), send_reminders(), ai_check_and_log(), _head_dept(), rank_rooms(), record_photo() (+15 more)

### Community 16 - "profiles"
Cohesion: 0.07
Nodes (31): admin_users(), book_room(), can_book_now(), has_role(), my_department(), book_room(), departments, profiles (+23 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.10
Nodes (21): @supabase/supabase-js, cors, reply, cors, reply, cors, reply, cors (+13 more)

### Community 18 - "campus.ts"
Cohesion: 0.09
Nodes (37): dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), Designation, RoomStatusValue, useBusyBlocks() (+29 more)

### Community 19 - "Buildings.tsx"
Cohesion: 0.12
Nodes (14): ActionsMenu(), fmtHours(), sortBuildings(), statsFor(), summarize(), BuildingIdentity(), BuildingMetrics(), Buildings() (+6 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.14
Nodes (21): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), currentYear(), daysBetween(), Level (+13 more)

### Community 21 - "App.tsx"
Cohesion: 0.10
Nodes (35): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+27 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.13
Nodes (22): codes, rooms, buildImport(), cleanText(), DAY_NUM, importNorm(), ImportResult, IssueCode (+14 more)

### Community 23 - "nlp.ts"
Cohesion: 0.11
Nodes (25): q(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp(), hasAmbiguousClockTime(), iso() (+17 more)

### Community 24 - "BookConfirm.tsx"
Cohesion: 0.22
Nodes (12): 2026-11-22 · Find a room redesign, BookArgs, FindArgs, rpc(), SeriesResult, useBook(), useCancelBooking(), useEquipmentOptions() (+4 more)

### Community 25 - "roomQrExport.ts"
Cohesion: 0.24
Nodes (9): qrcode@^1.5.4, qrcode, generate(), roomQrLink(), allActiveRooms(), ExportRoom, loadBuildingQrExport(), RoomQrExport (+1 more)

### Community 26 - "rooms"
Cohesion: 0.13
Nodes (12): qr_token(), revoke_provisional(), revoke_room_qr(), room_qr_link(), room_scan(), head_dashboard(), photo_eligibility(), assign_building_campus (+4 more)

### Community 27 - "Analytics.tsx"
Cohesion: 0.17
Nodes (23): Analytics, AnalyticsScope, useAccountAnalytics(), Accounts(), Activity(), addDays(), Analytics(), Bars() (+15 more)

### Community 28 - "main.tsx"
Cohesion: 0.11
Nodes (4): react-dom@^18.3.1, react-dom, AuthProvider(), qc

### Community 29 - "0005_ai_features.sql"
Cohesion: 0.09
Nodes (19): academic_calendar, schedule_imports, ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), confirm_schedule_import(), contest_photo() (+11 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "importLayout.ts"
Cohesion: 0.11
Nodes (20): 2026-11-27 · Schedule import accuracy: Stage 6 (redraw in the original layout), pdfjs-dist@6.5.438, pdfjs-dist, badge(), badgeSvg(), clock(), DAY_COL, esc() (+12 more)

### Community 32 - "FloorPlan.tsx"
Cohesion: 0.06
Nodes (53): bound(), boxKind(), campusName(), containFurniture(), DragState, featureSeed, FloorPlanEditor(), addFeature() (+45 more)

### Community 33 - "Account.tsx"
Cohesion: 0.13
Nodes (22): PasswordInput(), apply(), media(), Palette, PALETTES, read(), readPalette(), ThemePref (+14 more)

### Community 34 - "buildings"
Cohesion: 0.12
Nodes (24): buildings, room_status_now(), rooms, book_room(), _building_code(), buildings_defaults(), buildings_defaults_t, floors (+16 more)

### Community 35 - "devDependencies"
Cohesion: 0.12
Nodes (23): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+15 more)

### Community 36 - "importCommand.ts"
Cohesion: 0.07
Nodes (37): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), open2, caps, caps50, m, pages, refs, rows (+29 more)

### Community 37 - "printRows.ts"
Cohesion: 0.12
Nodes (17): f3, f4, f9, fmtDate(), PrintColumn, PrintSheet(), buildingRows(), byCode() (+9 more)

### Community 38 - "BuildingDetail.tsx"
Cohesion: 0.18
Nodes (24): RoomDialog(), QrPanel(), ReferencePhoto(), upload(), RoomQrDialog(), useRefreshCampus(), Room, useBuildings (+16 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.11
Nodes (12): aiCalls, aiRow, errors, expectError(), expectPreview(), files, main, noOverflow() (+4 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "importCheck.ts"
Cohesion: 0.11
Nodes (12): rooms, CheckCode, checkImport(), CheckIssue, clashes(), DAY, fmt(), hours() (+4 more)

### Community 43 - "handleSetActive"
Cohesion: 0.27
Nodes (7): create(), createDeps(), ActiveDeps, handleCreateUser(), handleRecoverPassword(), handleSetActive(), reply()

### Community 44 - "templates.ts"
Cohesion: 0.21
Nodes (18): pathFor(), POST(), gmailMailer(), mailFailureReason(), json(), POST(), json(), POST() (+10 more)

### Community 45 - "FormError"
Cohesion: 0.14
Nodes (22): ConfirmButton(), FormError(), VenueReservations(), useMyWaitlist(), finalResult(), useMyPhotos(), refreshPeople(), sendAccountEmail() (+14 more)

### Community 46 - "Activity log"
Cohesion: 0.10
Nodes (19): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report) (+11 more)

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

### Community 53 - "ui.tsx"
Cohesion: 0.16
Nodes (22): @tanstack/react-query, Field(), SignOutButton(), photoData(), VenueEditor(), save(), printVenueQr(), readVenueSign() (+14 more)

### Community 54 - "walk-in/index.ts"
Cohesion: 0.17
Nodes (4): Note, cors, metres(), onCampus()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.09
Nodes (20): n(), checks, DAY, E, F, got, key(), m (+12 more)

### Community 56 - "AssistantChat.tsx"
Cohesion: 0.18
Nodes (15): EXAMPLES, Msg, Props, toWindow(), Props, BookingExtras, Focus, askAssistant() (+7 more)

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "Book"
Cohesion: 0.14
Nodes (24): AssistantChat(), extrasFor(), retime(), say(), search(), send(), CampusFloorPicker(), canReserve() (+16 more)

### Community 60 - "AppShell.tsx"
Cohesion: 0.08
Nodes (43): 2026-11-24 AI Scheduling floating assistant, AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor() (+35 more)

### Community 61 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, @fontsource-variable/inter@^5.3.0, nodemailer@6.9.16, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, react@^18.3.1, react-router-dom@^6.30.6, read-excel-file@^9.3.17 (+4 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.29
Nodes (5): boot, db, dev, secret, seed

### Community 63 - "Notifications.tsx"
Cohesion: 0.13
Nodes (24): ago(), dayKey(), NotificationPanel(), TONE, useNotifications(), useUnread(), action(), ATTENTION (+16 more)

### Community 64 - "RegistrarDashboard.tsx"
Cohesion: 0.17
Nodes (19): issues, liveRooms, rooms, useRegistrarDash(), useRoomUtilization(), activityTotal(), facilityIssues(), leastUsedRooms() (+11 more)

### Community 65 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+6 more)

### Community 66 - "usePhotos.ts"
Cohesion: 0.17
Nodes (18): SectionTitle(), canvasToJpegBase64(), MyPhoto, photoEligibility(), Result, ReviewRow, rpc(), useContestPhoto() (+10 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.23
Nodes (9): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule(), delete_import_alias() (+1 more)

### Community 69 - "Campus3D.tsx"
Cohesion: 0.33
Nodes (8): useVenues(), buildingStatusLabel(), BuildingStatus(), Campus3D(), defaultWindow(), hours(), Scene, toIso()

### Community 70 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 71 - "Buildings.tsx"
Cohesion: 0.21
Nodes (14): BuildingDialog(), Dialog(), ImportRoomsDialog(), run(), useBuildingPhotoUrls(), Building, useRoomList, BUILDING_STATUSES (+6 more)

### Community 72 - "HeadDashboard.tsx"
Cohesion: 0.17
Nodes (24): Panel(), Tone, HeadDash, useDeptRoomBookings(), useProvisional(), fmtDate(), Approvals(), Attention() (+16 more)

### Community 73 - "test-import-report.mjs"
Cohesion: 0.15
Nodes (10): before, before50, diffs, issues, m, pages, rooms, rooms50 (+2 more)

### Community 74 - "credentials.ts"
Cohesion: 0.18
Nodes (9): ActiveBody, ChangeBody, CreateBody, FORBIDDEN_ADMIN, RecoverBody, Reply, ResetBody, ROLES (+1 more)

### Community 75 - "ProgramEditor"
Cohesion: 0.48
Nodes (6): clean(), ProgramEditor(), addMany(), has(), rename(), restore()

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "DepartmentSchedules.tsx"
Cohesion: 0.24
Nodes (18): Empty(), InlineError(), Pill(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard() (+10 more)

### Community 79 - "test-import-review-browser.mjs"
Cohesion: 0.22
Nodes (3): clash, open(), rooms

### Community 80 - "vite"
Cohesion: 0.25
Nodes (6): vite@^8.3.8, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^6.3.0, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 81 - "make-brand.mjs"
Cohesion: 0.22
Nodes (6): CX, CY, inner, mask, R, seal

### Community 82 - "test-timetable-browser.mjs"
Cohesion: 0.22
Nodes (5): buildings, errors, floors, main, rooms

### Community 84 - "Schedule import: deploy checklist"
Cohesion: 0.25
Nodes (7): 1. Database (Supabase SQL editor), 2. Edge Functions, 3. App, 4. Check after deploying, 5. Tests before each release, Not covered by tests, Schedule import: deploy checklist

### Community 85 - "RoomDirectory.tsx"
Cohesion: 0.20
Nodes (16): Availability, AvailabilityLabel(), DirectoryRoom, DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel (+8 more)

### Community 86 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 87 - "test-import-report-browser.mjs"
Cohesion: 0.29
Nodes (5): errors, first, rooms, sizes, task

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "BuildingQrExportDialog"
Cohesion: 0.28
Nodes (6): BuildingQrExportDialog(), print(), sheet(), printDocument(), printRoomQr(), createRoomQrSheet()

### Community 90 - "useStaffData.ts"
Cohesion: 0.08
Nodes (30): load(), revoke(), AcademicLevel, AccountAnalytics, AdminDash, BuildingPurpose, BuildingStatus, BusyBlock (+22 more)

### Community 91 - "password.ts"
Cohesion: 0.24
Nodes (7): submit(), RecoverPassword(), submit(), COMMON, MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH, validateNewPassword()

### Community 92 - "react-router-dom"
Cohesion: 0.31
Nodes (6): qr-scanner, react-router-dom, routeFromQr(), venueToken, venueTypedCode, Scan()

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

### Community 121 - "Skeleton"
Cohesion: 0.10
Nodes (36): Action, DashboardFrame(), DashboardTile(), EmptyState(), ErrorState(), Skeleton(), StatusDot(), useApprovals() (+28 more)

### Community 122 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 127 - "test-print-browser.mjs"
Cohesion: 0.33
Nodes (4): B, depts, floors, rooms

### Community 128 - "ImportRoomsDialog.tsx"
Cohesion: 0.53
Nodes (6): read-excel-file, onFile(), detectFile(), readFile(), cellsToTable(), parseCsv()

### Community 129 - "lock_down_functions"
Cohesion: 0.47
Nodes (3): lock_down_functions(), lock_down_functions(), lock_down_functions()

### Community 130 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 131 - "types.ts"
Cohesion: 0.33
Nodes (6): AdminUser, Booking, FacultyDash, Profile, RoomNow, RoomStatus

### Community 132 - "fit"
Cohesion: 0.60
Nodes (5): down(), fit(), isFree(), minuteAt(), move()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 947 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `account-email-webhook/index.ts`, `devDependencies`, `schedule.ts`, `templates.ts`, `ai.ts`, `submit-photo/index.ts`, `SignIn.tsx`, `ui.tsx`, `dependencies`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.024390243902439025 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `FloorDialog.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `campus.ts`, `Buildings.tsx`, `Calendar.tsx`, `App.tsx`, `Analytics.tsx`, `main.tsx`, `importLayout.ts`, `FloorPlan.tsx`, `Account.tsx`, `devDependencies`, `printRows.ts`, `BuildingDetail.tsx`, `FormError`, `SignIn.tsx`, `ui.tsx`, `AssistantChat.tsx`, `AppShell.tsx`, `dependencies`, `Notifications.tsx`, `RegistrarDashboard.tsx`, `usePhotos.ts`, `Campus3D.tsx`, `Hero.tsx`, `Buildings.tsx`, `HeadDashboard.tsx`, `DepartmentSchedules.tsx`, `RoomDirectory.tsx`, `password.ts`, `react-router-dom`, `BookingActivityChart.tsx`, `Skeleton`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `ImportReview` be split into smaller, more focused modules?**
  _Cohesion score 0.07246376811594203 - nodes in this community are weakly interconnected._
- **Why does `Button()` connect `Button` to `FloorDialog.tsx`, `RoomTimeline.tsx`, `ImportReview`, `ImportReview.tsx`, `campus.ts`, `Buildings.tsx`, `Calendar.tsx`, `App.tsx`, `FloorPlan.tsx`, `Account.tsx`, `BuildingDetail.tsx`, `FormError`, `ui.tsx`, `AssistantChat.tsx`, `Book`, `AppShell.tsx`, `Notifications.tsx`, `usePhotos.ts`, `Buildings.tsx`, `RoomDirectory.tsx`, `BuildingQrExportDialog`, `react-router-dom`, `Skeleton`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `ImportReview.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08866995073891626 - nodes in this community are weakly interconnected._