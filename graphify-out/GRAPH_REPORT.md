# Graph Report - roomwise  (2026-12-01)

## Corpus Check
- 265 files · ~231,560 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2307 nodes · 5996 edges · 119 communities (102 shown, 17 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 56 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `28031bea`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- BuildingDetail.tsx
- RoomTimeline.tsx
- credentials.ts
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
- campus.ts
- Calendar.tsx
- App.tsx
- importMatch.ts
- nlp.ts
- FormError
- useStaffData.ts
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
- schedule-ai.ts
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- test-print-browser.mjs
- SavedAnswers
- deliver-notifications/index.ts
- ImportReview
- Activity log
- test-room-timeline-browser.mjs
- Users.tsx
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- react
- schedule_imports
- import-accuracy.mjs
- publish_floor_plan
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
- Book.tsx
- Button
- HeadDashboard.tsx
- ImportRoomsDialog.tsx
- useBooking.ts
- vite
- RoomDirectory.tsx
- scripts
- DepartmentSchedules.tsx
- test-import-review-browser.mjs
- assistant_suggestions
- make-brand.mjs
- test-timetable-browser.mjs
- RoomPhoto.tsx
- Schedule import: deploy checklist
- view.tsx
- test-ai-scheduling-browser.mjs
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- SchedulingCopilot.tsx
- Departments.tsx
- pg_roles
- ErrorBoundary.tsx
- test-import-expected.mjs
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

## God Nodes (most connected - your core abstractions)
1. `Button()` - 95 edges
2. `cx()` - 85 edges
3. `RoomWise decisions` - 76 edges
4. `Skeleton()` - 71 edges
5. `react` - 67 edges
6. `bookings` - 63 edges
7. `Card()` - 61 edges
8. `profiles` - 60 edges
9. `rooms` - 58 edges
10. `@phosphor-icons/react` - 56 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-27 · After Stage 14: model, GA Complab, capacity 55` --references--> `diffImport()`  [INFERRED]
  docs/activity-log.md → src/lib/importDiff.ts
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts
- `2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections)` --references--> `ImportCommand`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/import-chat.ts
- `2026-11-22 · Sidebar: navigation only, collapsible` --references--> `useApprovals()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useApprovals.ts
- `2026-11-22 · Department Head dashboard redesign` --references--> `useDecide()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts

## Import Cycles
- None detected.

## Communities (119 total, 17 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.03
Nodes (72): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+64 more)

### Community 1 - "BuildingDetail.tsx"
Cohesion: 0.12
Nodes (30): BuildingDialog(), FloorDialog(), save(), run(), RoomDialog(), save(), RoomQrDialog(), campusError() (+22 more)

### Community 2 - "RoomTimeline.tsx"
Cohesion: 0.15
Nodes (34): RoomTimeline(), down(), fit(), isFree(), minuteAt(), move(), TimelineDate(), TimelineScope (+26 more)

### Community 3 - "credentials.ts"
Cohesion: 0.05
Nodes (31): activeDeps(), change(), changeDeps(), create(), createDeps(), good, reset(), resetDeps() (+23 more)

### Community 4 - "test-import-report.mjs"
Cohesion: 0.09
Nodes (19): before, before50, diffs, issues, m, pages, rooms, rooms50 (+11 more)

### Community 5 - "ImportReview.tsx"
Cohesion: 0.07
Nodes (45): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), aliases, answers, auto, first, newRules, open2, pages (+37 more)

### Community 6 - "schedule.ts"
Cohesion: 0.08
Nodes (27): RFC-4180, 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), buildings, ctx, D, floors, rooms, onFile() (+19 more)

### Community 7 - "ScheduleImport.tsx"
Cohesion: 0.07
Nodes (34): 2026-11-27 · Schedule import accuracy: Stage 9 (review screen), mount(), ReviewResult, DAYS, keyed(), Kind, Row, ScheduleImport() (+26 more)

### Community 8 - "bookings"
Cohesion: 0.10
Nodes (16): decide_booking(), release_no_shows(), waitlist, book_recurring(), bookings_freed(), bookings_freed_t, can_book_now(), cancel_booking() (+8 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "Skeleton"
Cohesion: 0.14
Nodes (27): qr-scanner, react-router-dom, Card(), EmptyState(), ErrorState(), SectionTitle(), Skeleton(), useDecide() (+19 more)

### Community 11 - "test-import-questions.mjs"
Cohesion: 0.12
Nodes (15): caps, m, pages, qs, refs, rows, task, Action (+7 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.05
Nodes (33): pdfjs-dist, rooms, caps, caps50, m, pages, refs, rows (+25 more)

### Community 13 - "ai.ts"
Cohesion: 0.10
Nodes (23): zod, cors, day, input, reply, cors, reply, AiClient (+15 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.10
Nodes (30): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), AiConfig (+22 more)

### Community 15 - "public"
Cohesion: 0.10
Nodes (23): walk_in(), rank_rooms(), send_reminders(), ai_check_and_log(), _head_dept(), rank_rooms(), record_photo(), send_photo_reminders() (+15 more)

### Community 16 - "profiles"
Cohesion: 0.09
Nodes (26): admin_users(), book_room(), can_book_now(), has_role(), is_booking_approver(), my_department(), approval_requests, book_room() (+18 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.11
Nodes (18): @supabase/supabase-js, cors, reply, cors, reply, cors, reply, cors (+10 more)

### Community 18 - "Buildings.tsx"
Cohesion: 0.12
Nodes (21): Building, BUILDING_STATUSES, buildingCampus(), filterBuildings(), fmtHours(), PURPOSES, sortBuildings(), statsFor() (+13 more)

### Community 19 - "campus.ts"
Cohesion: 0.09
Nodes (38): dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), Designation, RoomStatusValue, useBusyBlocks() (+30 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.14
Nodes (21): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), currentYear(), daysBetween(), Level (+13 more)

### Community 21 - "App.tsx"
Cohesion: 0.12
Nodes (32): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+24 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.10
Nodes (26): savedAliases, codes, rooms, words(), aliasesFromRules(), buildImport(), cleanText(), DAY_NUM (+18 more)

### Community 23 - "nlp.ts"
Cohesion: 0.11
Nodes (26): cleanText(), readChatBody(), strs(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp() (+18 more)

### Community 24 - "FormError"
Cohesion: 0.16
Nodes (20): ConfirmButton(), FormError(), VenueReservations(), useMyWaitlist(), finalResult(), MyPhoto, photoEligibility(), Result (+12 more)

### Community 25 - "useStaffData.ts"
Cohesion: 0.06
Nodes (42): qrcode, save(), BuildingQrExportDialog(), generate(), print(), sheet(), QrPanel(), load() (+34 more)

### Community 26 - "rooms"
Cohesion: 0.13
Nodes (12): qr_token(), revoke_provisional(), revoke_room_qr(), room_qr_link(), room_scan(), head_dashboard(), photo_eligibility(), assign_building_campus (+4 more)

### Community 27 - "Analytics.tsx"
Cohesion: 0.18
Nodes (24): Panel(), useAccountAnalytics(), useAnalytics(), Accounts(), Activity(), addDays(), Analytics(), Approvals() (+16 more)

### Community 29 - "0005_ai_features.sql"
Cohesion: 0.14
Nodes (11): room_photos, ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), contest_photo(), create_schedule_import(), photo_recipients() (+3 more)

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
Nodes (20): ThemeToggle(), apply(), media(), Palette, PALETTES, read(), readPalette(), ThemePref (+12 more)

### Community 34 - "buildings"
Cohesion: 0.13
Nodes (24): bookings, buildings, room_status_now(), rooms, no_show_pct(), registrar_dashboard(), util_by_dow(), util_pct() (+16 more)

### Community 35 - "devDependencies"
Cohesion: 0.12
Nodes (23): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+15 more)

### Community 36 - "importCommand.ts"
Cohesion: 0.13
Nodes (18): 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), Applied, cap(), clock(), Ctx, DAY, DAY_NUM, findPages() (+10 more)

### Community 37 - "printRows.ts"
Cohesion: 0.12
Nodes (16): f3, f4, f9, fmtDate(), PrintColumn, PrintSheet(), buildingRows(), byCode() (+8 more)

### Community 38 - "schedule-ai.ts"
Cohesion: 0.13
Nodes (15): file(), cfg, client, rooms, cors, reply, decodeBase64(), MAX_SCHEDULE_BYTES (+7 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.11
Nodes (12): aiCalls, aiRow, errors, expectError(), expectPreview(), files, main, noOverflow() (+4 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.11
Nodes (18): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+10 more)

### Community 42 - "test-print-browser.mjs"
Cohesion: 0.33
Nodes (4): B, depts, floors, rooms

### Community 43 - "SavedAnswers"
Cohesion: 0.23
Nodes (11): ColumnChart(), day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown() (+3 more)

### Community 44 - "deliver-notifications/index.ts"
Cohesion: 0.12
Nodes (10): Note, Env, esc(), INSTITUTION, mailConfigured(), sendMail(), sendTemporaryPassword(), cors (+2 more)

### Community 45 - "ImportReview"
Cohesion: 0.07
Nodes (36): 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report), mount(), ImportReportPrint(), ImportReview(), go(), printReport(), say() (+28 more)

### Community 46 - "Activity log"
Cohesion: 0.11
Nodes (17): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stages 1 and 2, 2026-11-29 · Local release checks (+9 more)

### Community 47 - "test-room-timeline-browser.mjs"
Cohesion: 0.13
Nodes (18): allRooms(), at(), bookings, buildings, catalog(), clickAt(), day(), errors (+10 more)

### Community 48 - "Users.tsx"
Cohesion: 0.19
Nodes (15): refreshPeople(), useAdminUsers(), useCreateUser(), useDepartments, useResetPassword(), useSetActive(), useUpdateProfile(), callFunction() (+7 more)

### Community 49 - "SignIn.tsx"
Cohesion: 0.32
Nodes (11): CalI(), DoorI(), EyeI(), FEATURES, friendly(), LockI(), MailI(), ShieldI() (+3 more)

### Community 50 - "AGENTS.md: RoomWise"
Cohesion: 0.11
Nodes (17): 0. Read first, every session, 10. Known open items (see `docs/DECISIONS.md` section C), 1. Working agreement, 2. Stack (keep it), 3. Product rules that must never break, 4. Hard nevers, 5. Database conventions, 6. Design system (locked) (+9 more)

### Community 51 - "Setting up RoomWise on your own Supabase project"
Cohesion: 0.11
Nodes (16): 1. Create the project and note three values, 2. Apply the database, 3. First admin (and optional demo data), 4. Authentication settings, 5. Run the app, 6. Edge Functions (needed for QR walk-in, account management, AI, notifications), 7. Background jobs, 8. What the live check will cover (+8 more)

### Community 52 - "test-ai.mjs"
Cohesion: 0.11
Nodes (10): base, cfgOpus, ctx, fakeClient(), parsed, q(), reason(), rooms (+2 more)

### Community 53 - "react"
Cohesion: 0.15
Nodes (26): react, @tanstack/react-query, Dialog(), Field(), inputCls, photoData(), VenueEditor(), save() (+18 more)

### Community 54 - "schedule_imports"
Cohesion: 0.27
Nodes (6): academic_calendar, confirm_schedule_import(), schedule_analyze(), term_class_counts(), confirm_schedule_import(), schedule_analyze()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.13
Nodes (15): checks, DAY, E, F, got, key(), m, ms (+7 more)

### Community 56 - "publish_floor_plan"
Cohesion: 0.36
Nodes (4): floor_plan_drafts, floor_plan_layouts, publish_floor_plan(), save_floor_plan_draft()

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "Book"
Cohesion: 0.19
Nodes (12): CampusFloorPicker(), canReserve(), Book(), chooseFloor(), clearSearch(), inspectRoom(), pickSlot(), run() (+4 more)

### Community 60 - "useAuth"
Cohesion: 0.12
Nodes (25): 2026-11-22 · Sidebar: navigation only, collapsible, ActionsMenu(), AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), navFor() (+17 more)

### Community 61 - "dependencies"
Cohesion: 0.12
Nodes (16): dependencies, @fontsource-variable/inter@^5.3.0, pdfjs-dist@6.5.438, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1, react-dom@^18.3.1 (+8 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.13
Nodes (10): boot, db, dev, n(), secret, seed, BROWSER, failed (+2 more)

### Community 63 - "Notifications.tsx"
Cohesion: 0.13
Nodes (23): ago(), dayKey(), NotificationPanel(), TONE, useUnread(), action(), ATTENTION, noticeLink() (+15 more)

### Community 64 - "RegistrarDashboard.tsx"
Cohesion: 0.18
Nodes (18): issues, liveRooms, rooms, useRegistrarDash(), activityTotal(), facilityIssues(), leastUsedRooms(), occupancySummary() (+10 more)

### Community 65 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+6 more)

### Community 66 - "0001_core.sql"
Cohesion: 0.16
Nodes (14): audit(), audit_log, bookings_room_idx, bookings_user_idx, check_in(), faculty_dashboard(), has_role(), notifications (+6 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.20
Nodes (12): departments, schedule_imports, department_schedules(), department_schedules(), import_aliases, import_issues, import_issues_open, import_rules (+4 more)

### Community 69 - "AssistantChat.tsx"
Cohesion: 0.17
Nodes (17): AssistantChat(), extrasFor(), retime(), say(), search(), send(), EXAMPLES, Msg (+9 more)

### Community 70 - "Book.tsx"
Cohesion: 0.15
Nodes (19): addDays(), BookConfirm(), Props, Hero(), BuildingIllustration(), RoomResults(), Slot, SeriesResult (+11 more)

### Community 71 - "Button"
Cohesion: 0.22
Nodes (9): @phosphor-icons/react, PasswordInput(), KIND_LABEL, TempPasswordCard(), BtnProps, Button(), Status, Tone (+1 more)

### Community 72 - "HeadDashboard.tsx"
Cohesion: 0.17
Nodes (25): 2026-11-22 · Department Head dashboard redesign, InlineError(), Pill(), Tone, useNotifications(), useDeptRoomBookings(), useHeadDash(), fmtDate() (+17 more)

### Community 73 - "ImportRoomsDialog.tsx"
Cohesion: 0.23
Nodes (10): FileDrop(), ImportRoomsDialog(), useBuildings, useFloors, useRoomList, ROOM_IMPORT_TEMPLATE, downloadText(), Campus3D() (+2 more)

### Community 74 - "useBooking.ts"
Cohesion: 0.24
Nodes (12): Props, BookArgs, FindArgs, FindResult, FoundRoom, rpc(), useCancelBooking(), useEquipmentOptions() (+4 more)

### Community 75 - "vite"
Cohesion: 0.25
Nodes (6): vite@^8.3.8, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^6.3.0, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 76 - "RoomDirectory.tsx"
Cohesion: 0.27
Nodes (11): Availability, AvailabilityLabel(), DirectoryRoom, DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel (+3 more)

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "DepartmentSchedules.tsx"
Cohesion: 0.23
Nodes (18): Empty(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard(), hrs(), localDay() (+10 more)

### Community 79 - "test-import-review-browser.mjs"
Cohesion: 0.22
Nodes (3): clash, open(), rooms

### Community 80 - "assistant_suggestions"
Cohesion: 0.36
Nodes (6): assistant_find_rooms(), assistant_outcomes, assistant_suggestions, assistant_suggestions_owner, book_suggestion(), rank_rooms()

### Community 81 - "make-brand.mjs"
Cohesion: 0.22
Nodes (6): CX, CY, inner, mask, R, seal

### Community 82 - "test-timetable-browser.mjs"
Cohesion: 0.22
Nodes (5): buildings, errors, floors, main, rooms

### Community 83 - "RoomPhoto.tsx"
Cohesion: 0.31
Nodes (5): canvasToJpegBase64(), useSubmitPhoto(), FunctionError, RoomPhoto(), send()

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
Cohesion: 0.43
Nodes (6): 2026-11-24 AI Scheduling floating assistant, readOpen(), saveOpen(), SchedulingCopilot(), toggle(), useMyBookings()

### Community 90 - "Departments.tsx"
Cohesion: 0.12
Nodes (17): ok(), usePeople(), useWrite(), EntryDialog(), clean(), Departments(), Person, PersonPicker() (+9 more)

### Community 91 - "pg_roles"
Cohesion: 0.47
Nodes (3): lock_down_functions(), lock_down_functions(), lock_down_functions()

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
Cohesion: 0.13
Nodes (25): Action, DashboardFrame(), DashboardTile(), StatusDot(), rpc(), useBookingLocation(), useFacultyDash(), useLatestFlaggedPhoto() (+17 more)

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 915 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Button()` connect `Button` to `BuildingDetail.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `ScheduleImport.tsx`, `Skeleton`, `Buildings.tsx`, `campus.ts`, `Calendar.tsx`, `App.tsx`, `FormError`, `useStaffData.ts`, `FloorPlan.tsx`, `Account.tsx`, `SavedAnswers`, `ImportReview`, `Users.tsx`, `react`, `Book`, `useAuth`, `Notifications.tsx`, `AssistantChat.tsx`, `Book.tsx`, `ImportRoomsDialog.tsx`, `useBooking.ts`, `RoomDirectory.tsx`, `RoomPhoto.tsx`, `Departments.tsx`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.0273972602739726 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `BuildingDetail.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `ScheduleImport.tsx`, `Skeleton`, `Buildings.tsx`, `campus.ts`, `Calendar.tsx`, `App.tsx`, `FormError`, `useStaffData.ts`, `Analytics.tsx`, `main.tsx`, `importLayout.ts`, `FloorPlan.tsx`, `Account.tsx`, `devDependencies`, `printRows.ts`, `Users.tsx`, `SignIn.tsx`, `useAuth`, `dependencies`, `Notifications.tsx`, `RegistrarDashboard.tsx`, `AssistantChat.tsx`, `Book.tsx`, `Button`, `HeadDashboard.tsx`, `ImportRoomsDialog.tsx`, `useBooking.ts`, `RoomDirectory.tsx`, `DepartmentSchedules.tsx`, `RoomPhoto.tsx`, `view.tsx`, `SchedulingCopilot.tsx`, `Departments.tsx`, `ErrorBoundary.tsx`, `BookingActivityChart.tsx`, `react-router-dom`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `BuildingDetail.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12100840336134454 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `devDependencies`, `schedule-ai.ts`, `ai.ts`, `submit-photo/index.ts`, `SignIn.tsx`, `react`, `dependencies`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `RoomTimeline.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14709851551956815 - nodes in this community are weakly interconnected._