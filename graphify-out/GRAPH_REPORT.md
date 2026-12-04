# Graph Report - roomwise  (2026-12-05)

## Corpus Check
- 311 files · ~281,180 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2736 nodes · 7082 edges · 141 communities (116 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 68 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `855f6dce`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- importQuestions.ts
- cx
- passwordReset.ts
- RoomScan.tsx
- HeadDashboard.tsx
- schedule.ts
- useSchedule.ts
- academic_calendar
- test-db.mjs
- Analytics.tsx
- ImportReview
- pdfGrid.ts
- AppShell.tsx
- submit-photo/index.ts
- public
- profiles
- nlp-booking/index.ts
- test-import-report.mjs
- campus.ts
- Calendar.tsx
- App.tsx
- importMatch.ts
- nlp.ts
- supabase.ts
- FloorPlan.tsx
- rooms
- FloorPlanEditor
- importLayout.ts
- AssistantChat.tsx
- test-nlp-accuracy.mjs
- @supabase/supabase-js
- FloorPlanScene.tsx
- Campus3D.tsx
- 0005_ai_features.sql
- package.json
- ImportReview.tsx
- printRows.ts
- RegistrarDashboard.tsx
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- ai.ts
- credentials.ts
- passwordLinks.ts
- registrar_apply_copilot_change
- Activity log
- test-room-timeline-browser.mjs
- Book
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- BuildingQrExportDialog.tsx
- walk-in/index.ts
- import-accuracy.mjs
- ScheduleImport.tsx
- CLAUDE.md: RoomWise
- Button
- useStaffData.ts
- Button
- dependencies
- check-seed.mjs
- RegistrarOperationsCopilot.tsx
- bookings
- compilerOptions
- DepartmentSchedules.tsx
- ref_node_fs
- 0020_import_review.sql
- public.manage_department_structure
- test-auth.mjs
- test-ai-scheduling-browser.mjs
- 0004_find_waitlist_recurrence_notify.sql
- cx
- IssueDeps
- Users.tsx
- scripts
- BuildingDetail.tsx
- test-import-review-browser.mjs
- importCommand.ts
- make-brand.mjs
- test-timetable-browser.mjs
- book_room
- Schedule import: deploy checklist
- floors
- TempDeps
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- imports
- schedule-ai.ts
- test-print-browser.mjs
- test-ui.mjs
- test-import-expected.mjs
- ScheduleImport
- Schedule.tsx
- imports
- imports
- imports
- imports
- imports
- imports
- imports
- 0032_password_reset_links.sql
- imports
- BookingActivityChart.tsx
- merge-departments.sql
- useData.ts
- imports
- imports
- vercel.json
- ResetPassword.tsx
- RoomDirectory.tsx
- vite
- imports
- SectionSchedulePrint.tsx
- assistant_suggestions
- Hero.tsx
- movePointer
- SchedulingCopilot.tsx
- RowProps
- ImportClassList.tsx
- fit
- matchRoom
- account-email-webhook/index.ts

## God Nodes (most connected - your core abstractions)
1. `Button()` - 99 edges
2. `RoomWise decisions` - 94 edges
3. `cx()` - 87 edges
4. `profiles` - 84 edges
5. `bookings` - 79 edges
6. `rooms` - 79 edges
7. `Skeleton()` - 74 edges
8. `react` - 72 edges
9. `Card()` - 61 edges
10. `@phosphor-icons/react` - 61 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts
- `2026-11-27 Ã‚Â· Schedule import accuracy: Stage 8 (comparison report)` --references--> `renderPageImages()`  [INFERRED]
  docs/activity-log.md → src/lib/pdfRead.ts
- `2026-11-27 Ã‚Â· Schedule import accuracy: Stage 11 (typed corrections)` --references--> `ImportCommand`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/import-chat.ts
- `2026-11-27 Ã‚Â· Schedule import accuracy: Stage 12 (learning loop)` --references--> `applyAnswer()`  [INFERRED]
  docs/activity-log.md → src/lib/importReviewState.ts
- `2026-11-27 Ã‚Â· After Stage 14: model, GA Complab, capacity 55` --references--> `diffImport()`  [INFERRED]
  docs/activity-log.md → src/lib/importDiff.ts

## Import Cycles
- None detected.

## Communities (141 total, 25 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.02
Nodes (90): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+82 more)

### Community 1 - "importQuestions.ts"
Cohesion: 0.07
Nodes (29): caps, m, pages, qs, refs, rows, task, a1 (+21 more)

### Community 2 - "cx"
Cohesion: 0.16
Nodes (33): RoomTimeline(), TimelineDate(), usePhone(), DOW, heat(), RoomCards(), Sel, short() (+25 more)

### Community 3 - "passwordReset.ts"
Cohesion: 0.12
Nodes (16): CompleteDeps, GONE, handleCompleteReset(), hashToken(), issueLink(), LinkKind, LookupRow, MAX_LINKS_PER_HOUR (+8 more)

### Community 4 - "RoomScan.tsx"
Cohesion: 0.11
Nodes (21): Props, Slot, BookArgs, FindArgs, FindResult, FoundRoom, rpc(), SeriesResult (+13 more)

### Community 5 - "HeadDashboard.tsx"
Cohesion: 0.17
Nodes (29): ColumnChart(), Empty(), InlineError(), Panel(), Pill(), Tone, cx(), useDeptRoomBookings() (+21 more)

### Community 6 - "schedule.ts"
Cohesion: 0.19
Nodes (15): RFC-4180, rowsFromParsed(), cellToString(), CSV_TEMPLATE, DAY_WORDS, headerKey(), HEADERS, hhmm() (+7 more)

### Community 7 - "useSchedule.ts"
Cohesion: 0.18
Nodes (16): 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 9 (review screen), ImportResult, loadLearning(), ReviewAnswer, ReviewIssue, rpc(), StagedImport, toRpcRows() (+8 more)

### Community 8 - "academic_calendar"
Cohesion: 0.14
Nodes (14): academic_calendar, schedule_imports, confirm_schedule_import(), schedule_analyze(), term_class_counts(), confirm_schedule_import(), schedule_analyze(), confirm_schedule_import() (+6 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "Analytics.tsx"
Cohesion: 0.15
Nodes (29): useAccountAnalytics(), useAnalytics(), useDepartmentOperationsAnalytics(), Accounts(), Activity(), addDays(), Analytics(), Approvals() (+21 more)

### Community 11 - "ImportReview"
Cohesion: 0.07
Nodes (35): aliases, answers, auto, first, newRules, open2, pages, refs (+27 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.05
Nodes (34): pdfjs-dist, rooms, caps, caps50, m, pages, refs, rows (+26 more)

### Community 13 - "AppShell.tsx"
Cohesion: 0.06
Nodes (56): react-router-dom, AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor() (+48 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.11
Nodes (29): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), anonymize() (+21 more)

### Community 15 - "public"
Cohesion: 0.08
Nodes (23): lock_down_functions(), send_reminders(), ai_check_and_log(), _head_dept(), record_photo(), send_photo_reminders(), lock_down_functions(), set_avatar() (+15 more)

### Community 16 - "profiles"
Cohesion: 0.06
Nodes (46): admin_users(), book_room(), can_book_now(), has_role(), is_booking_approver(), my_department(), approval_requests, audit() (+38 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.12
Nodes (17): @supabase/supabase-js, cors, reply, cors, reply, cors, reply, cors (+9 more)

### Community 18 - "test-import-report.mjs"
Cohesion: 0.08
Nodes (26): react-dom, before, before50, diffs, issues, m, pages, rooms (+18 more)

### Community 19 - "campus.ts"
Cohesion: 0.06
Nodes (62): ActionsMenu(), BuildingDialog(), DashboardTile(), dayLabel(), KIND, TimetableDialog(), to12(), todayKey() (+54 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.13
Nodes (22): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useTermClassCounts(), useWrite(), currentYear(), daysBetween(), Level (+14 more)

### Community 21 - "App.tsx"
Cohesion: 0.06
Nodes (37): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+29 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.09
Nodes (30): savedAliases, codes, rooms, Alias, buildImport(), cleanText(), DAY_NUM, FACULTY_SUFFIXES (+22 more)

### Community 23 - "nlp.ts"
Cohesion: 0.10
Nodes (28): q(), cleanText(), readChatBody(), strs(), addDays(), buildQuery(), DateResult, describeDate() (+20 more)

### Community 24 - "supabase.ts"
Cohesion: 0.08
Nodes (40): @tanstack/react-query, PasswordInput(), ago(), dayKey(), NotificationPanel(), TONE, ReferencePhoto(), upload() (+32 more)

### Community 25 - "FloorPlan.tsx"
Cohesion: 0.15
Nodes (16): campusName(), featureSeed, detectRooms(), snapEdge(), FloorPlanView(), furnitureSizes, snap(), statusText() (+8 more)

### Community 26 - "rooms"
Cohesion: 0.20
Nodes (10): qr_token(), revoke_room_qr(), room_scan(), walk_in(), photo_eligibility(), assign_building_campus, can_book_now(), public.assign_building_campus() (+2 more)

### Community 27 - "FloorPlanEditor"
Cohesion: 0.11
Nodes (14): FloorPlanEditor(), addFeature(), addOpening(), addRoom(), addWall(), applyDetections(), chooseItem(), focusCanvas() (+6 more)

### Community 28 - "importLayout.ts"
Cohesion: 0.12
Nodes (18): 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 6 (redraw in the original layout), badge(), badgeSvg(), clock(), DAY_COL, esc(), FILL, layoutSheet() (+10 more)

### Community 29 - "AssistantChat.tsx"
Cohesion: 0.16
Nodes (18): AssistantChat(), extrasFor(), retime(), say(), search(), send(), EXAMPLES, Msg (+10 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "@supabase/supabase-js"
Cohesion: 0.21
Nodes (18): pathFor(), POST(), gmailMailer(), mailFailureReason(), json(), POST(), appUrl(), baseUrl() (+10 more)

### Community 32 - "FloorPlanScene.tsx"
Cohesion: 0.13
Nodes (20): DragState, boxBounds(), BoxItem, BoxSymbol(), DoorWindow(), Edge, fillFor(), FloorPlanScene() (+12 more)

### Community 33 - "Campus3D.tsx"
Cohesion: 0.19
Nodes (20): addDays(), BookConfirm(), Props, RoomResults(), useBook(), useJoinWaitlist(), useRoomsNow(), usePublishedFloorPlans() (+12 more)

### Community 34 - "0005_ai_features.sql"
Cohesion: 0.10
Nodes (13): find_rooms(), ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), contest_photo(), create_schedule_import(), find_rooms() (+5 more)

### Community 35 - "package.json"
Cohesion: 0.10
Nodes (25): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+17 more)

### Community 36 - "ImportReview.tsx"
Cohesion: 0.07
Nodes (39): EDITABLE, answer(), Override, Tab, Actions(), Group, KIND, ReviewChat() (+31 more)

### Community 37 - "printRows.ts"
Cohesion: 0.15
Nodes (12): f3, f4, f9, buildingRows(), byCode(), floorGroups(), plural(), PrintBuilding (+4 more)

### Community 38 - "RegistrarDashboard.tsx"
Cohesion: 0.16
Nodes (20): issues, liveRooms, rooms, Department, useRegistrarDash(), useRoomUtilization(), activityTotal(), facilityIssues() (+12 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (25): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+17 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.11
Nodes (12): aiCalls, aiRow, errors, expectError(), expectPreview(), files, main, noOverflow() (+4 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "ai.ts"
Cohesion: 0.07
Nodes (31): zod@^4.6.7, zod, cors, day, input, reply, cors, ParsedPlan (+23 more)

### Community 43 - "credentials.ts"
Cohesion: 0.09
Nodes (14): ActiveBody, ActiveDeps, ChangeBody, ChangeDeps, CreateBody, CreateDeps, FORBIDDEN_ADMIN, handleCreateUser() (+6 more)

### Community 44 - "passwordLinks.ts"
Cohesion: 0.18
Nodes (16): POST(), lookup(), fail(), issueDeps(), json(), lookupToken(), Service, serviceClient() (+8 more)

### Community 45 - "registrar_apply_copilot_change"
Cohesion: 0.18
Nodes (5): registrar_apply_copilot_change(), departments_guard_head_assignment, departments_sync_head_roles_update, public.admin_save_user(), public.sync_department_head_roles()

### Community 46 - "Activity log"
Cohesion: 0.06
Nodes (34): 2026-11-27 Ã‚Â· After Stage 14: model, GA Complab, capacity 55, 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 10 (questions), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 11 (typed corrections), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 12 (learning loop), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 5 (checks) (+26 more)

### Community 47 - "test-room-timeline-browser.mjs"
Cohesion: 0.13
Nodes (18): allRooms(), at(), bookings, buildings, catalog(), clickAt(), day(), errors (+10 more)

### Community 48 - "Book"
Cohesion: 0.17
Nodes (17): CampusFloorPicker(), canReserve(), useEquipmentOptions(), useFindRooms(), Book(), chooseFloor(), clearSearch(), inspectRoom() (+9 more)

### Community 49 - "SignIn.tsx"
Cohesion: 0.20
Nodes (14): authButton, authField, CalI(), DoorI(), FEATURES, ShieldI(), Svg(), ForgotForm() (+6 more)

### Community 50 - "AGENTS.md: RoomWise"
Cohesion: 0.11
Nodes (17): 0. Read first, every session, 10. Known open items (see `docs/DECISIONS.md` section C), 1. Working agreement, 2. Stack (keep it), 3. Product rules that must never break, 4. Hard nevers, 5. Database conventions, 6. Design system (locked) (+9 more)

### Community 51 - "Setting up RoomWise on your own Supabase project"
Cohesion: 0.11
Nodes (16): 1. Create the project and note three values, 2. Apply the database, 3. First admin (and optional demo data), 4. Authentication settings, 5. Run the app, 6. Edge Functions (needed for QR walk-in, account management, AI, notifications), 7. Background jobs, 8. What the live check will cover (+8 more)

### Community 52 - "test-ai.mjs"
Cohesion: 0.08
Nodes (18): qr-scanner, base, cfgOpus, ctx, fakeClient(), parsed, reason(), rooms (+10 more)

### Community 53 - "BuildingQrExportDialog.tsx"
Cohesion: 0.13
Nodes (17): qrcode, generate(), load(), revoke(), Building, revokeRoomQr(), roomQrLink(), rpc() (+9 more)

### Community 54 - "walk-in/index.ts"
Cohesion: 0.17
Nodes (4): Note, cors, metres(), onCampus()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.13
Nodes (15): checks, DAY, E, F, got, key(), m, ms (+7 more)

### Community 56 - "ScheduleImport.tsx"
Cohesion: 0.09
Nodes (32): 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 7 (automatic comparison), mount(), mount(), ImportReportPrint(), ReviewResult, detailsFromRows(), fromDraft(), keyed() (+24 more)

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "Button"
Cohesion: 0.11
Nodes (30): @phosphor-icons/react, react, Field(), inputCls, KIND_LABEL, BtnProps, Status, Tone (+22 more)

### Community 59 - "useStaffData.ts"
Cohesion: 0.09
Nodes (25): AcademicLevel, AccountAnalytics, AdminDash, AnalyticsScope, BuildingPurpose, BuildingStatus, BusyBlock, CalendarEntry (+17 more)

### Community 60 - "Button"
Cohesion: 0.10
Nodes (46): 2026-11-22 · Sidebar: navigation only, collapsible, ConfirmButton(), FormError(), Card(), EmptyState(), ErrorState(), SectionTitle(), Skeleton() (+38 more)

### Community 61 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, @fontsource-variable/inter@^5.3.0, nodemailer@6.9.16, pdfjs-dist@6.5.438, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1 (+7 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.13
Nodes (10): boot, db, dev, n(), secret, seed, BROWSER, failed (+2 more)

### Community 63 - "RegistrarOperationsCopilot.tsx"
Cohesion: 0.14
Nodes (15): 2026-12-04: Registrar copilot moves to the floating launcher; larger launcher, Ctx, ctx, listeners, Plan, readOpen(), RegistrarOperationsCopilot(), toggle() (+7 more)

### Community 64 - "bookings"
Cohesion: 0.07
Nodes (50): bookings, bookings_room_idx, bookings_user_idx, buildings, check_in(), faculty_dashboard(), notifications, notifications_user_idx (+42 more)

### Community 65 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 66 - "DepartmentSchedules.tsx"
Cohesion: 0.28
Nodes (15): addDays(), band(), DAYS, DepartmentSchedules(), DeptCard(), hrs(), localDay(), longDay() (+7 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.23
Nodes (9): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule(), delete_import_alias() (+1 more)

### Community 70 - "public.manage_department_structure"
Cohesion: 0.21
Nodes (7): department_programs_active_name_uq, department_programs_sync, public.department_management_overview(), public.department_programs, public.department_schedules(), public.manage_department_structure(), public.sync_department_program_names()

### Community 71 - "test-auth.mjs"
Cohesion: 0.19
Nodes (11): activeDeps(), change(), changeDeps(), create(), createDeps(), good, NOW, sendTemp() (+3 more)

### Community 72 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 73 - "0004_find_waitlist_recurrence_notify.sql"
Cohesion: 0.10
Nodes (14): decide_booking(), book_recurring(), bookings_freed_t, can_book_now(), cancel_booking(), decide_booking(), join_waitlist(), leave_waitlist() (+6 more)

### Community 74 - "cx"
Cohesion: 0.48
Nodes (7): day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown()

### Community 76 - "Users.tsx"
Cohesion: 0.09
Nodes (26): read-excel-file, onFile(), ResetLinkCard(), Button(), refreshPeople(), sendTempPassword(), useAdminUsers(), useCreateUser() (+18 more)

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "BuildingDetail.tsx"
Cohesion: 0.12
Nodes (37): save(), BuildingQrExportDialog(), print(), sheet(), Dialog(), FileDrop(), FloorDialog(), save() (+29 more)

### Community 79 - "test-import-review-browser.mjs"
Cohesion: 0.22
Nodes (3): clash, open(), rooms

### Community 80 - "importCommand.ts"
Cohesion: 0.12
Nodes (20): useImportChat(), Applied, cap(), clock(), Ctx, DAY, DAY_NUM, findPages() (+12 more)

### Community 81 - "make-brand.mjs"
Cohesion: 0.22
Nodes (6): CX, CY, inner, mask, R, seal

### Community 82 - "test-timetable-browser.mjs"
Cohesion: 0.22
Nodes (5): buildings, errors, floors, main, rooms

### Community 83 - "book_room"
Cohesion: 0.24
Nodes (4): book_room(), bookings_instructor_idx, lock_down_functions(), room_day()

### Community 84 - "Schedule import: deploy checklist"
Cohesion: 0.25
Nodes (7): 1. Database (Supabase SQL editor), 2. Edge Functions, 3. App, 4. Check after deploying, 5. Tests before each release, Not covered by tests, Schedule import: deploy checklist

### Community 85 - "floors"
Cohesion: 0.15
Nodes (16): floors, lock_down_functions(), floor_plan_drafts, floor_plan_layouts, publish_floor_plan(), save_floor_plan_draft(), lock_down_functions(), publish_floor_plan() (+8 more)

### Community 87 - "test-import-report-browser.mjs"
Cohesion: 0.29
Nodes (5): errors, first, rooms, sizes, task

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 90 - "schedule-ai.ts"
Cohesion: 0.14
Nodes (14): file(), cfg, client, rooms, cors, reply, decodeBase64(), MAX_SCHEDULE_BYTES (+6 more)

### Community 91 - "test-print-browser.mjs"
Cohesion: 0.33
Nodes (4): B, depts, floors, rooms

### Community 92 - "test-ui.mjs"
Cohesion: 0.18
Nodes (5): buildings, ctx, D, floors, rooms

### Community 93 - "test-import-expected.mjs"
Cohesion: 0.33
Nodes (3): DAYS, E, rooms

### Community 95 - "ScheduleImport"
Cohesion: 0.20
Nodes (3): ScheduleImport(), useParseScheduleFile(), useCalendar

### Community 96 - "Schedule.tsx"
Cohesion: 0.20
Nodes (12): manilaStart(), ScheduleClassRow, useScheduleClasses(), addDays(), ClassCard(), dayInManila(), Mode, mondayOf() (+4 more)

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

### Community 104 - "0032_password_reset_links.sql"
Cohesion: 0.50
Nodes (3): password_reset_tokens, password_reset_tokens_profile, revoke_user_sessions()

### Community 105 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 121 - "useData.ts"
Cohesion: 0.20
Nodes (16): Confirmed class timetable (2026-12-04), DashboardFrame(), StatusDot(), rpc(), useBookingLocation(), useFacultyDash(), useLatestFlaggedPhoto(), useNextClass() (+8 more)

### Community 122 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 127 - "ResetPassword.tsx"
Cohesion: 0.19
Nodes (11): AuthCard(), submit(), PasswordField(), post(), ResetPassword(), submit(), COMMON, generateTempPassword() (+3 more)

### Community 128 - "RoomDirectory.tsx"
Cohesion: 0.23
Nodes (13): Availability, AvailabilityLabel(), DirectoryRoom, DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel (+5 more)

### Community 129 - "vite"
Cohesion: 0.25
Nodes (6): vite@^8.3.8, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^6.3.0, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 130 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 131 - "SectionSchedulePrint.tsx"
Cohesion: 0.21
Nodes (11): clockLabel(), DAY_INDEX, DAYS, minute(), Page(), SectionSchedulePrint(), DepartmentScheduleImport, HeldImport (+3 more)

### Community 132 - "assistant_suggestions"
Cohesion: 0.39
Nodes (5): assistant_find_rooms(), assistant_outcomes, assistant_suggestions, assistant_suggestions_owner, book_suggestion()

### Community 133 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 134 - "movePointer"
Cohesion: 0.31
Nodes (13): bound(), boxKind(), containFurniture(), addFurniture(), duplicateSelected(), movePointer(), nudgeSelected(), rotateSelected() (+5 more)

### Community 135 - "SchedulingCopilot.tsx"
Cohesion: 0.43
Nodes (6): 2026-11-24 AI Scheduling floating assistant, readOpen(), saveOpen(), SchedulingCopilot(), toggle(), useMyBookings()

### Community 137 - "ImportClassList.tsx"
Cohesion: 0.15
Nodes (9): ClassRow(), clock(), DAYS, Filter, ImportClassList(), ListRow, Props, Room (+1 more)

### Community 138 - "fit"
Cohesion: 0.60
Nodes (5): down(), fit(), isFree(), minuteAt(), move()

### Community 139 - "matchRoom"
Cohesion: 0.67
Nodes (4): 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 4 (cleaning and matching), matchRoom(), keys(), squash()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1078 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `RoomWise decisions` connect `RoomWise decisions` to `Calendar.tsx`, `RegistrarOperationsCopilot.tsx`, `Button`, `SchedulingCopilot.tsx`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.02197802197802198 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `RoomDirectory.tsx`, `cx`, `RoomScan.tsx`, `HeadDashboard.tsx`, `Hero.tsx`, `SchedulingCopilot.tsx`, `ImportClassList.tsx`, `Analytics.tsx`, `AppShell.tsx`, `test-import-report.mjs`, `campus.ts`, `Calendar.tsx`, `App.tsx`, `supabase.ts`, `FloorPlan.tsx`, `importLayout.ts`, `AssistantChat.tsx`, `FloorPlanScene.tsx`, `Campus3D.tsx`, `package.json`, `ImportReview.tsx`, `RegistrarDashboard.tsx`, `Book`, `SignIn.tsx`, `test-ai.mjs`, `BuildingQrExportDialog.tsx`, `ScheduleImport.tsx`, `Button`, `dependencies`, `RegistrarOperationsCopilot.tsx`, `DepartmentSchedules.tsx`, `Users.tsx`, `BuildingDetail.tsx`, `Schedule.tsx`, `BookingActivityChart.tsx`, `ResetPassword.tsx`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **Should `importQuestions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0728744939271255 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `package.json`, `ai.ts`, `passwordLinks.ts`, `account-email-webhook/index.ts`, `submit-photo/index.ts`, `SignIn.tsx`, `supabase.ts`, `schedule-ai.ts`, `dependencies`, `@supabase/supabase-js`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `passwordReset.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12333333333333334 - nodes in this community are weakly interconnected._