# Graph Report - roomwise  (2026-12-02)

## Corpus Check
- 279 files · ~239,030 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2381 nodes · 6171 edges · 128 communities (101 shown, 27 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 58 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `426e10ee`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- ImportReview
- Book
- test-auth.mjs
- test-import-report.mjs
- ImportReview.tsx
- schedule.ts
- ImportReview.tsx
- bookings
- test-db.mjs
- Button
- test-import-review.mjs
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
- Departments.tsx
- cx
- rooms
- Analytics.tsx
- main.tsx
- 0005_ai_features.sql
- test-nlp-accuracy.mjs
- importLayout.ts
- FloorPlan.tsx
- useAuth
- buildings
- devDependencies
- ImportReview.tsx
- BuildingDetail.tsx
- Dialog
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
- Skeleton
- walk-in/index.ts
- import-accuracy.mjs
- Book.tsx
- CLAUDE.md: RoomWise
- import-chat.ts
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
- Hero.tsx
- HeadDashboard.tsx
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
- test-ai-scheduling-browser.mjs
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- BuildingQrExportDialog.tsx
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
- @phosphor-icons/react
- imports
- imports
- vercel.json
- test-print-browser.mjs
- ImportRoomsDialog.tsx
- lock_down_functions
- imports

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
- `2026-11-24 AI Scheduling floating assistant` --references--> `useMyBookings()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts
- `2026-11-27 · Schedule import accuracy: Stage 8 (comparison report)` --references--> `renderPageImages()`  [INFERRED]
  docs/activity-log.md → src/lib/pdfRead.ts
- `2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching)` --references--> `matchRoom()`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/schedule.ts
- `2026-11-22 · Sidebar: navigation only, collapsible` --references--> `useApprovals()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useApprovals.ts
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts

## Import Cycles
- None detected.

## Communities (128 total, 27 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.02
Nodes (81): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+73 more)

### Community 1 - "ImportReview"
Cohesion: 0.10
Nodes (20): 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), 2026-11-27 · Schedule import accuracy: Stage 9 (review screen), react-dom@^18.3.1, pdfjs-dist, react-dom, mount(), mount(), ImportReview() (+12 more)

### Community 2 - "Book"
Cohesion: 0.07
Nodes (67): AssistantChat(), extrasFor(), retime(), say(), search(), send(), toWindow(), Availability (+59 more)

### Community 3 - "test-auth.mjs"
Cohesion: 0.21
Nodes (9): activeDeps(), change(), changeDeps(), good, reset(), resetDeps(), setActive(), handleChangePassword() (+1 more)

### Community 4 - "test-import-report.mjs"
Cohesion: 0.06
Nodes (35): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, before, before50, diffs, issues, m, pages, rooms (+27 more)

### Community 5 - "ImportReview.tsx"
Cohesion: 0.08
Nodes (23): aliases, answers, auto, first, newRules, open2, pages, refs (+15 more)

### Community 6 - "schedule.ts"
Cohesion: 0.12
Nodes (24): RFC-4180, decodeBase64(), MAX_SCHEDULE_BYTES, MAX_SHEET_CHARS, rowsFromParsed(), ScheduleKind, sniffScheduleFile(), cellToString() (+16 more)

### Community 7 - "ImportReview.tsx"
Cohesion: 0.10
Nodes (25): DAYS, keyed(), Kind, Row, ScheduleImport(), begin(), onFile(), ai() (+17 more)

### Community 8 - "bookings"
Cohesion: 0.07
Nodes (39): is_booking_approver(), approval_requests, audit(), audit_log, bookings, bookings_room_idx, bookings_user_idx, check_in() (+31 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "Button"
Cohesion: 0.09
Nodes (30): react, addDays(), BookConfirm(), Props, Field(), FormError(), inputCls, ReviewTyping() (+22 more)

### Community 11 - "test-import-review.mjs"
Cohesion: 0.15
Nodes (9): caps, caps50, m, pages, refs, rows, start, start50 (+1 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.07
Nodes (29): caps, m, pages, refs, rows, task, Box, collectPage() (+21 more)

### Community 13 - "ai.ts"
Cohesion: 0.10
Nodes (22): cfg, client, rooms, cors, day, input, reply, AiClient (+14 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.10
Nodes (31): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), AiConfig (+23 more)

### Community 15 - "public"
Cohesion: 0.11
Nodes (23): room_photos, walk_in(), rank_rooms(), send_reminders(), ai_check_and_log(), _head_dept(), rank_rooms(), record_photo() (+15 more)

### Community 16 - "profiles"
Cohesion: 0.07
Nodes (31): admin_users(), book_room(), can_book_now(), has_role(), my_department(), book_room(), departments, profiles (+23 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.08
Nodes (24): @supabase/supabase-js, cors, reply, cors, reply, cors, reply, cors (+16 more)

### Community 18 - "campus.ts"
Cohesion: 0.09
Nodes (38): FloorPlanSceneProps, DirectoryRoom, dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), BuildingStatus (+30 more)

### Community 19 - "Buildings.tsx"
Cohesion: 0.10
Nodes (27): ActionsMenu(), BuildingDialog(), save(), upload(), useBuildingPhotoUrls(), Building, BUILDING_STATUSES, buildingCampus() (+19 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.13
Nodes (22): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), currentYear(), daysBetween(), Level (+14 more)

### Community 21 - "App.tsx"
Cohesion: 0.10
Nodes (35): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+27 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.10
Nodes (26): savedAliases, codes, rooms, words(), aliasesFromRules(), buildImport(), cleanText(), DAY_NUM (+18 more)

### Community 23 - "nlp.ts"
Cohesion: 0.11
Nodes (25): q(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp(), hasAmbiguousClockTime(), iso() (+17 more)

### Community 24 - "Departments.tsx"
Cohesion: 0.21
Nodes (8): usePeople(), Departments(), Person, PersonPicker(), RANK, Status, STATUS_LABEL, statusOf()

### Community 25 - "cx"
Cohesion: 0.29
Nodes (9): ColumnChart(), day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown() (+1 more)

### Community 26 - "rooms"
Cohesion: 0.13
Nodes (12): qr_token(), revoke_provisional(), revoke_room_qr(), room_qr_link(), room_scan(), head_dashboard(), photo_eligibility(), assign_building_campus (+4 more)

### Community 27 - "Analytics.tsx"
Cohesion: 0.16
Nodes (25): Analytics, AnalyticsScope, useAccountAnalytics(), useAnalytics(), Accounts(), Activity(), addDays(), Analytics() (+17 more)

### Community 29 - "0005_ai_features.sql"
Cohesion: 0.09
Nodes (19): academic_calendar, schedule_imports, ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), confirm_schedule_import(), contest_photo() (+11 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "importLayout.ts"
Cohesion: 0.14
Nodes (17): 2026-11-27 · Schedule import accuracy: Stage 6 (redraw in the original layout), ImportReportPrint(), badge(), badgeSvg(), clock(), DAY_COL, esc(), FILL (+9 more)

### Community 32 - "FloorPlan.tsx"
Cohesion: 0.06
Nodes (54): bound(), boxKind(), CampusFloorPicker(), campusName(), containFurniture(), DragState, featureSeed, FloorPlanEditor() (+46 more)

### Community 33 - "useAuth"
Cohesion: 0.11
Nodes (25): CameraDialog(), initials(), PhotoMenu(), PasswordInput(), SignOutButton(), Ctx, useAuth(), useAvatarActions() (+17 more)

### Community 34 - "buildings"
Cohesion: 0.12
Nodes (24): buildings, room_status_now(), rooms, book_room(), _building_code(), buildings_defaults(), buildings_defaults_t, floors (+16 more)

### Community 35 - "devDependencies"
Cohesion: 0.12
Nodes (23): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+15 more)

### Community 36 - "ImportReview.tsx"
Cohesion: 0.07
Nodes (46): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), qs, EDITABLE, answer(), finish(), undo(), Override, Tab (+38 more)

### Community 37 - "BuildingDetail.tsx"
Cohesion: 0.10
Nodes (31): f3, f4, f9, PrintSheet(), usePublishFloorPlan(), useSaveFloorPlanDraft(), buildingsCsv(), buildingStatusLabel() (+23 more)

### Community 38 - "Dialog"
Cohesion: 0.15
Nodes (23): Dialog(), FileDrop(), FloorDialog(), save(), ImportRoomsDialog(), run(), RoomDialog(), save() (+15 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.09
Nodes (15): aiCalls, aiRow, errors, expectError(), expectPreview(), file(), files, main (+7 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "importCheck.ts"
Cohesion: 0.12
Nodes (11): rooms, CheckCode, checkImport(), CheckIssue, clashes(), DAY, fmt(), hours() (+3 more)

### Community 43 - "handleSetActive"
Cohesion: 0.27
Nodes (7): create(), createDeps(), ActiveDeps, handleCreateUser(), handleRecoverPassword(), handleSetActive(), reply()

### Community 44 - "templates.ts"
Cohesion: 0.21
Nodes (18): pathFor(), POST(), gmailMailer(), mailFailureReason(), json(), POST(), json(), POST() (+10 more)

### Community 45 - "FormError"
Cohesion: 0.18
Nodes (22): ConfirmButton(), Card(), EmptyState(), SectionTitle(), VenueReservations(), rpc(), useCancelBooking(), useLeaveWaitlist() (+14 more)

### Community 46 - "Activity log"
Cohesion: 0.11
Nodes (18): 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report), 2026-11-27 · Schedule import accuracy: Stages 1 and 2 (+10 more)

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

### Community 53 - "Skeleton"
Cohesion: 0.13
Nodes (31): @tanstack/react-query, ErrorState(), Skeleton(), VenueEditor(), printVenueQr(), readVenueSign(), VenueQr(), VenueQrDialog() (+23 more)

### Community 54 - "walk-in/index.ts"
Cohesion: 0.17
Nodes (4): Note, cors, metres(), onCampus()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.13
Nodes (15): checks, DAY, E, F, got, key(), m, ms (+7 more)

### Community 56 - "Book.tsx"
Cohesion: 0.13
Nodes (23): 2026-11-22 · Find a room redesign, EXAMPLES, Msg, Props, Props, RoomResults(), BookingExtras, Focus (+15 more)

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "import-chat.ts"
Cohesion: 0.24
Nodes (9): 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), zod, cleanText(), ChatContext, chatSystem(), ImportCommand, MAX_CHAT_TEXT, readChatBody() (+1 more)

### Community 60 - "AppShell.tsx"
Cohesion: 0.06
Nodes (46): 2026-11-22 · Sidebar: navigation only, collapsible, AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor() (+38 more)

### Community 61 - "dependencies"
Cohesion: 0.12
Nodes (16): dependencies, @fontsource-variable/inter@^5.3.0, nodemailer@6.9.16, pdfjs-dist@6.5.438, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1 (+8 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.13
Nodes (10): boot, db, dev, n(), secret, seed, BROWSER, failed (+2 more)

### Community 63 - "Notifications.tsx"
Cohesion: 0.25
Nodes (13): useDecide(), action(), disablePush(), enablePush(), getPushState(), KEY, pushConfigured, PushState (+5 more)

### Community 64 - "RegistrarDashboard.tsx"
Cohesion: 0.16
Nodes (20): issues, liveRooms, rooms, Department, useRegistrarDash(), useRoomUtilization(), activityTotal(), facilityIssues() (+12 more)

### Community 65 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 66 - "usePhotos.ts"
Cohesion: 0.15
Nodes (19): canvasToJpegBase64(), MyPhoto, photoEligibility(), Result, ReviewRow, rpc(), useContestPhoto(), useReviewPhoto() (+11 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.23
Nodes (9): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule(), delete_import_alias() (+1 more)

### Community 70 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 72 - "HeadDashboard.tsx"
Cohesion: 0.20
Nodes (24): InlineError(), Panel(), Pill(), Tone, useDeptRoomBookings(), useProvisional(), fmtDate(), Attention() (+16 more)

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
Nodes (17): Empty(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard(), hrs(), localDay() (+9 more)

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

### Community 86 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 87 - "test-import-report-browser.mjs"
Cohesion: 0.29
Nodes (5): errors, first, rooms, sizes, task

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "BuildingQrExportDialog.tsx"
Cohesion: 0.15
Nodes (16): BuildingQrExportDialog(), generate(), print(), sheet(), roomQrLink(), csvCell(), downloadText(), printDocument() (+8 more)

### Community 90 - "useStaffData.ts"
Cohesion: 0.08
Nodes (32): load(), revoke(), AcademicLevel, AccountAnalytics, AdminDash, BuildingPurpose, BusyBlock, CalendarEntry (+24 more)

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

### Community 121 - "@phosphor-icons/react"
Cohesion: 0.13
Nodes (23): @phosphor-icons/react, Action, DashboardFrame(), DashboardTile(), StatusDot(), rpc(), useBookingLocation(), useFacultyDash() (+15 more)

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

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 947 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Button` to `Book`, `test-import-report.mjs`, `ImportReview.tsx`, `campus.ts`, `Buildings.tsx`, `Calendar.tsx`, `App.tsx`, `Departments.tsx`, `Analytics.tsx`, `main.tsx`, `importLayout.ts`, `FloorPlan.tsx`, `useAuth`, `devDependencies`, `ImportReview.tsx`, `BuildingDetail.tsx`, `Dialog`, `FormError`, `SignIn.tsx`, `Skeleton`, `Book.tsx`, `AppShell.tsx`, `dependencies`, `Notifications.tsx`, `RegistrarDashboard.tsx`, `usePhotos.ts`, `Hero.tsx`, `HeadDashboard.tsx`, `DepartmentSchedules.tsx`, `BuildingQrExportDialog.tsx`, `password.ts`, `react-router-dom`, `BookingActivityChart.tsx`, `@phosphor-icons/react`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.024390243902439025 - nodes in this community are weakly interconnected._
- **Why does `RoomWise decisions` connect `RoomWise decisions` to `Book.tsx`, `Calendar.tsx`, `AppShell.tsx`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Should `ImportReview` be split into smaller, more focused modules?**
  _Cohesion score 0.10080645161290322 - nodes in this community are weakly interconnected._
- **Why does `cx()` connect `cx` to `ImportReview`, `Book`, `ImportReview.tsx`, `Button`, `campus.ts`, `Buildings.tsx`, `Analytics.tsx`, `FloorPlan.tsx`, `ImportReview.tsx`, `BuildingDetail.tsx`, `Dialog`, `FormError`, `Skeleton`, `Book.tsx`, `AppShell.tsx`, `Notifications.tsx`, `RegistrarDashboard.tsx`, `usePhotos.ts`, `HeadDashboard.tsx`, `DepartmentSchedules.tsx`, `@phosphor-icons/react`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `Book` be split into smaller, more focused modules?**
  _Cohesion score 0.07192982456140351 - nodes in this community are weakly interconnected._