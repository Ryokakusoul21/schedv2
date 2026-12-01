# Graph Report - roomwise  (2026-12-02)

## Corpus Check
- 282 files · ~241,139 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2419 nodes · 6280 edges · 133 communities (108 shown, 25 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b1a79af3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- importReport.ts
- Book
- passwordLinks.ts
- importDiff.ts
- ImportReview.tsx
- schedule.ts
- ImportReview.tsx
- bookings
- test-db.mjs
- ui.tsx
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
- Book.tsx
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
- importCommand.ts
- BuildingDetail.tsx
- Dialog
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- BuildingDetail.tsx
- credentials.ts
- templates.ts
- Bookings.tsx
- Activity log
- test-room-timeline-browser.mjs
- test-ui.mjs
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- FormError
- walk-in/index.ts
- import-accuracy.mjs
- AssistantChat.tsx
- CLAUDE.md: RoomWise
- NotificationPanel.tsx
- room_utilization
- AppShell.tsx
- dependencies
- check-seed.mjs
- Notifications.tsx
- RegistrarDashboard.tsx
- compilerOptions
- Card
- ref_node_fs
- 0020_import_review.sql
- Hero.tsx
- passwordReset.ts
- HeadDashboard.tsx
- TimetableDialog.tsx
- theme.ts
- ProgramEditor
- ChangeDeps
- scripts
- DepartmentSchedules.tsx
- test-import-review-browser.mjs
- vite
- make-brand.mjs
- test-timetable-browser.mjs
- Account.tsx
- Schedule import: deploy checklist
- RoomDirectory.tsx
- test-ai-scheduling-browser.mjs
- test-import-report.mjs
- test-pdf-reader-browser.mjs
- roomQrExport.ts
- useStaffData.ts
- ResetPassword.tsx
- auth.tsx
- test-import-expected.mjs
- CreateDeps
- Campus3D.tsx
- handleCompleteReset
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
- @phosphor-icons/react
- imports
- imports
- vercel.json
- test-print-browser.mjs
- Users.tsx
- lock_down_functions
- view.tsx
- IssueDeps
- SchedulingCopilot.tsx

## God Nodes (most connected - your core abstractions)
1. `Button()` - 96 edges
2. `cx()` - 87 edges
3. `RoomWise decisions` - 85 edges
4. `Skeleton()` - 71 edges
5. `react` - 69 edges
6. `profiles` - 63 edges
7. `bookings` - 63 edges
8. `Card()` - 61 edges
9. `@phosphor-icons/react` - 58 edges
10. `rooms` - 58 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts
- `2026-11-22 · Sidebar: navigation only, collapsible` --references--> `useApprovals()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useApprovals.ts
- `2026-11-22 · Academic calendar redesign with automatic terms` --references--> `yearOf()`  [INFERRED]
  docs/DECISIONS.md → src/lib/academic.ts
- `2026-11-24 AI Scheduling floating assistant` --references--> `useMyBookings()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts
- `2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching)` --references--> `matchRoom()`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/schedule.ts

## Import Cycles
- None detected.

## Communities (133 total, 25 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.02
Nodes (82): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+74 more)

### Community 1 - "importReport.ts"
Cohesion: 0.08
Nodes (24): caps, m, pages, qs, refs, rows, task, Action (+16 more)

### Community 2 - "Book"
Cohesion: 0.14
Nodes (35): RoomTimeline(), down(), fit(), isFree(), minuteAt(), move(), TimelineDate(), TimelineScope (+27 more)

### Community 3 - "passwordLinks.ts"
Cohesion: 0.25
Nodes (13): POST(), lookup(), gmailMailer(), mailFailureReason(), fail(), issueDeps(), json(), lookupToken() (+5 more)

### Community 4 - "importDiff.ts"
Cohesion: 0.14
Nodes (15): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), CellMark, cellMarks(), DAY, DAY_NUM, days(), Diff (+7 more)

### Community 5 - "ImportReview.tsx"
Cohesion: 0.07
Nodes (33): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), aliases, answers, auto, first, newRules, open2, pages (+25 more)

### Community 6 - "schedule.ts"
Cohesion: 0.08
Nodes (33): RFC-4180, 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), file(), cfg, client, rooms, cors, reply (+25 more)

### Community 7 - "ImportReview.tsx"
Cohesion: 0.06
Nodes (44): 2026-11-27 · Schedule import accuracy: Stage 9 (review screen), mount(), PasswordInput(), ReviewResult, DAYS, keyed(), Kind, Row (+36 more)

### Community 8 - "bookings"
Cohesion: 0.07
Nodes (39): is_booking_approver(), approval_requests, audit(), audit_log, bookings, bookings_room_idx, bookings_user_idx, check_in() (+31 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "ui.tsx"
Cohesion: 0.13
Nodes (20): @phosphor-icons/react, react, inputCls, EDITABLE, Override, Tab, ReviewChat(), ChatEntry (+12 more)

### Community 11 - "test-import-review.mjs"
Cohesion: 0.15
Nodes (9): caps, caps50, m, pages, refs, rows, start, start50 (+1 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.07
Nodes (23): rooms, Box, collectPage(), cx(), cy(), Day, DAY_WORDS, DAYS (+15 more)

### Community 13 - "ai.ts"
Cohesion: 0.08
Nodes (30): 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), zod@^4.6.7, zod, useImportChat(), cors, day, input, reply (+22 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.10
Nodes (30): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), AiConfig (+22 more)

### Community 15 - "public"
Cohesion: 0.11
Nodes (23): room_photos, walk_in(), rank_rooms(), send_reminders(), ai_check_and_log(), _head_dept(), rank_rooms(), record_photo() (+15 more)

### Community 16 - "profiles"
Cohesion: 0.07
Nodes (31): admin_users(), book_room(), can_book_now(), has_role(), my_department(), book_room(), departments, profiles (+23 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.09
Nodes (20): @supabase/supabase-js@^2.119.1, @supabase/supabase-js, decode64(), verified(), cors, reply, cors, reply (+12 more)

### Community 18 - "campus.ts"
Cohesion: 0.10
Nodes (24): BuildingStatus, Department, Designation, RoomStatusValue, BlockBox, BUILDING_STATUSES, buildingsCsv(), BuildingSort (+16 more)

### Community 19 - "Buildings.tsx"
Cohesion: 0.14
Nodes (18): BuildingDialog(), useBuildingPhotoUrls(), useWrite(), buildingCampus(), filterBuildings(), fmtHours(), sortBuildings(), statsFor() (+10 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.14
Nodes (21): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), currentYear(), daysBetween(), Level (+13 more)

### Community 21 - "App.tsx"
Cohesion: 0.10
Nodes (36): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+28 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.06
Nodes (41): savedAliases, codes, rooms, CheckCode, checkImport(), CheckIssue, clashes(), DAY (+33 more)

### Community 23 - "nlp.ts"
Cohesion: 0.12
Nodes (24): q(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp(), hasAmbiguousClockTime(), iso() (+16 more)

### Community 24 - "Book.tsx"
Cohesion: 0.17
Nodes (16): CampusFloorPicker(), FloorPlanView(), canReserve(), Slot, Book(), chooseFloor(), clearSearch(), inspectRoom() (+8 more)

### Community 25 - "cx"
Cohesion: 0.48
Nodes (7): day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown()

### Community 26 - "rooms"
Cohesion: 0.13
Nodes (12): qr_token(), revoke_provisional(), revoke_room_qr(), room_qr_link(), room_scan(), head_dashboard(), photo_eligibility(), assign_building_campus (+4 more)

### Community 27 - "Analytics.tsx"
Cohesion: 0.17
Nodes (26): InlineError(), Panel(), Analytics, AnalyticsScope, Accounts(), Activity(), addDays(), Analytics() (+18 more)

### Community 29 - "0005_ai_features.sql"
Cohesion: 0.09
Nodes (19): academic_calendar, schedule_imports, ai_usage, ai_usage_user_idx, book_recurring(), can_review_room(), confirm_schedule_import(), contest_photo() (+11 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "importLayout.ts"
Cohesion: 0.10
Nodes (25): 2026-11-27 · Schedule import accuracy: Stage 6 (redraw in the original layout), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report), mount(), ImportReportPrint(), printReport(), printApproved(), badge(), badgeSvg() (+17 more)

### Community 32 - "FloorPlan.tsx"
Cohesion: 0.06
Nodes (52): bound(), boxKind(), campusName(), containFurniture(), DragState, featureSeed, FloorPlanEditor(), addFeature() (+44 more)

### Community 33 - "useAuth"
Cohesion: 0.22
Nodes (11): ActionsMenu(), ProfileMenuBody(), Avatar(), CameraDialog(), initials(), PhotoMenu(), useAuth(), useAvatarActions() (+3 more)

### Community 34 - "buildings"
Cohesion: 0.12
Nodes (24): buildings, room_status_now(), rooms, book_room(), _building_code(), buildings_defaults(), buildings_defaults_t, floors (+16 more)

### Community 35 - "devDependencies"
Cohesion: 0.12
Nodes (23): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+15 more)

### Community 36 - "importCommand.ts"
Cohesion: 0.14
Nodes (17): Applied, cap(), clock(), Ctx, DAY, DAY_NUM, findPages(), findRoom() (+9 more)

### Community 37 - "BuildingDetail.tsx"
Cohesion: 0.12
Nodes (18): f3, f4, f9, fmtDate(), PrintColumn, PrintSheet(), buildingRows(), byCode() (+10 more)

### Community 38 - "Dialog"
Cohesion: 0.12
Nodes (31): save(), BuildingQrExportDialog(), print(), sheet(), Dialog(), FileDrop(), FloorDialog(), save() (+23 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.11
Nodes (12): aiCalls, aiRow, errors, expectError(), expectPreview(), files, main, noOverflow() (+4 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "BuildingDetail.tsx"
Cohesion: 0.24
Nodes (15): usePublishFloorPlan(), useRoomUtilization(), useSaveFloorPlanDraft(), designationLabel(), filterRooms(), lookup(), purposeLabel(), RoomFilter (+7 more)

### Community 43 - "credentials.ts"
Cohesion: 0.09
Nodes (24): activeDeps(), change(), changeDeps(), create(), createDeps(), good, NOW, setActive() (+16 more)

### Community 44 - "templates.ts"
Cohesion: 0.20
Nodes (15): pathFor(), POST(), json(), POST(), appUrl(), baseUrl(), Email, Env (+7 more)

### Community 45 - "Bookings.tsx"
Cohesion: 0.12
Nodes (29): addDays(), BookConfirm(), Props, Props, BookArgs, FindArgs, FindResult, FoundRoom (+21 more)

### Community 46 - "Activity log"
Cohesion: 0.11
Nodes (17): 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stages 1 and 2, 2026-11-29 · Local release checks, 2026-11-30 · Architectural floor-plan editor (+9 more)

### Community 47 - "test-room-timeline-browser.mjs"
Cohesion: 0.13
Nodes (18): allRooms(), at(), bookings, buildings, catalog(), clickAt(), day(), errors (+10 more)

### Community 48 - "test-ui.mjs"
Cohesion: 0.18
Nodes (5): buildings, ctx, D, floors, rooms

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
Nodes (10): base, cfgOpus, ctx, fakeClient(), parsed, reason(), rooms, Schema (+2 more)

### Community 53 - "FormError"
Cohesion: 0.16
Nodes (21): ConfirmButton(), FormError(), photoData(), VenueEditor(), save(), printVenueQr(), readVenueSign(), VenueQr() (+13 more)

### Community 54 - "walk-in/index.ts"
Cohesion: 0.17
Nodes (4): Note, cors, metres(), onCampus()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.09
Nodes (20): n(), checks, DAY, E, F, got, key(), m (+12 more)

### Community 56 - "AssistantChat.tsx"
Cohesion: 0.15
Nodes (22): AssistantChat(), extrasFor(), retime(), say(), search(), send(), EXAMPLES, Msg (+14 more)

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "NotificationPanel.tsx"
Cohesion: 0.21
Nodes (14): ago(), dayKey(), NotificationPanel(), TONE, useNotifications(), useUnread(), action(), ATTENTION (+6 more)

### Community 60 - "AppShell.tsx"
Cohesion: 0.23
Nodes (15): AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor(), NavItem (+7 more)

### Community 61 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, @fontsource-variable/inter@^5.3.0, nodemailer@6.9.16, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1, react-dom@^18.3.1 (+6 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.29
Nodes (5): boot, db, dev, secret, seed

### Community 63 - "Notifications.tsx"
Cohesion: 0.25
Nodes (10): disablePush(), enablePush(), getPushState(), KEY, pushConfigured, PushState, pushSupported(), toKey() (+2 more)

### Community 64 - "RegistrarDashboard.tsx"
Cohesion: 0.18
Nodes (18): issues, liveRooms, rooms, Building, activityTotal(), facilityIssues(), leastUsedRooms(), occupancySummary() (+10 more)

### Community 65 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 66 - "Card"
Cohesion: 0.08
Nodes (37): qr-scanner, react-router-dom, @tanstack/react-query, Card(), EmptyState(), ErrorState(), SectionTitle(), StatCard() (+29 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.23
Nodes (9): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule(), delete_import_alias() (+1 more)

### Community 70 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 71 - "passwordReset.ts"
Cohesion: 0.18
Nodes (16): GONE, handleCheckToken(), handleRequestReset(), hashToken(), issueLink(), LinkKind, LookupRow, MAX_LINKS_PER_HOUR (+8 more)

### Community 72 - "HeadDashboard.tsx"
Cohesion: 0.15
Nodes (26): 2026-11-22 · Department Head dashboard redesign, Tone, ApprovalRow, useApprovals(), useDecide(), HeadDash, useDeptRoomBookings(), useProvisional() (+18 more)

### Community 73 - "TimetableDialog.tsx"
Cohesion: 0.24
Nodes (15): dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), useBusyBlocks(), addDaysKey(), hhmm() (+7 more)

### Community 74 - "theme.ts"
Cohesion: 0.22
Nodes (10): ThemeToggle(), apply(), media(), Palette, PALETTES, read(), readPalette(), ThemePref (+2 more)

### Community 75 - "ProgramEditor"
Cohesion: 0.48
Nodes (6): clean(), ProgramEditor(), addMany(), has(), rename(), restore()

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "DepartmentSchedules.tsx"
Cohesion: 0.19
Nodes (20): ColumnChart(), Empty(), Pill(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard() (+12 more)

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

### Community 83 - "Account.tsx"
Cohesion: 0.23
Nodes (10): Account(), AccountTab(), Appearance(), lastSignIn(), LEGACY, NameRow(), Section(), Tab (+2 more)

### Community 84 - "Schedule import: deploy checklist"
Cohesion: 0.25
Nodes (7): 1. Database (Supabase SQL editor), 2. Edge Functions, 3. App, 4. Check after deploying, 5. Tests before each release, Not covered by tests, Schedule import: deploy checklist

### Community 85 - "RoomDirectory.tsx"
Cohesion: 0.27
Nodes (11): Availability, AvailabilityLabel(), DirectoryRoom, DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel (+3 more)

### Community 86 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 87 - "test-import-report.mjs"
Cohesion: 0.09
Nodes (17): pdfjs-dist@6.5.438, pdfjs-dist, before, before50, errors, first, rooms, sizes (+9 more)

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "roomQrExport.ts"
Cohesion: 0.20
Nodes (11): qrcode, generate(), load(), revoke(), revokeRoomQr(), roomQrLink(), allActiveRooms(), ExportRoom (+3 more)

### Community 90 - "useStaffData.ts"
Cohesion: 0.10
Nodes (26): AcademicLevel, AccountAnalytics, AdminDash, BuildingPurpose, BusyBlock, CalendarEntry, ClassRow, DeptBookingRow (+18 more)

### Community 91 - "ResetPassword.tsx"
Cohesion: 0.28
Nodes (9): authButton, AuthCard(), authField, ForgotPassword(), PasswordField(), post(), ResetPassword(), submit() (+1 more)

### Community 92 - "auth.tsx"
Cohesion: 0.24
Nodes (10): AuthState, Ctx, configured, AdminUser, Booking, FacultyDash, Profile, Role (+2 more)

### Community 93 - "test-import-expected.mjs"
Cohesion: 0.33
Nodes (3): DAYS, E, rooms

### Community 95 - "Campus3D.tsx"
Cohesion: 0.33
Nodes (9): useBuildings, useFloors, useRoomList, buildingStatusLabel(), Campus3D(), defaultWindow(), hours(), Scene (+1 more)

### Community 96 - "handleCompleteReset"
Cohesion: 0.29
Nodes (3): CompleteDeps, handleCompleteReset(), TokenDeps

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
Cohesion: 0.25
Nodes (4): lock_down_functions(), password_reset_tokens, password_reset_tokens_profile, revoke_user_sessions()

### Community 105 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 121 - "@phosphor-icons/react"
Cohesion: 0.22
Nodes (16): Action, DashboardFrame(), DashboardTile(), Skeleton(), StatusDot(), rpc(), useBookingLocation(), useFacultyDash() (+8 more)

### Community 122 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 127 - "test-print-browser.mjs"
Cohesion: 0.33
Nodes (4): B, depts, floors, rooms

### Community 128 - "Users.tsx"
Cohesion: 0.11
Nodes (22): read-excel-file, onFile(), ResetLinkCard(), refreshPeople(), sendResetLink(), useAdminUsers(), useCreateUser(), useResetPassword() (+14 more)

### Community 129 - "lock_down_functions"
Cohesion: 0.47
Nodes (3): lock_down_functions(), lock_down_functions(), lock_down_functions()

### Community 130 - "view.tsx"
Cohesion: 0.28
Nodes (8): Ctx, read(), View, viewLabel, ViewProvider(), setView(), ViewState, write()

### Community 132 - "SchedulingCopilot.tsx"
Cohesion: 0.43
Nodes (6): 2026-11-24 AI Scheduling floating assistant, readOpen(), saveOpen(), SchedulingCopilot(), toggle(), useMyBookings()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 944 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `RoomWise decisions` connect `RoomWise decisions` to `HeadDashboard.tsx`, `SchedulingCopilot.tsx`, `Calendar.tsx`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.024096385542168676 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `devDependencies`, `passwordLinks.ts`, `schedule.ts`, `ImportReview.tsx`, `templates.ts`, `ai.ts`, `submit-photo/index.ts`, `SignIn.tsx`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `importReport.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08387096774193549 - nodes in this community are weakly interconnected._
- **Why does `react` connect `ui.tsx` to `Users.tsx`, `Book`, `view.tsx`, `SchedulingCopilot.tsx`, `ImportReview.tsx`, `Buildings.tsx`, `Calendar.tsx`, `App.tsx`, `Book.tsx`, `Analytics.tsx`, `main.tsx`, `importLayout.ts`, `FloorPlan.tsx`, `useAuth`, `devDependencies`, `BuildingDetail.tsx`, `Dialog`, `BuildingDetail.tsx`, `Bookings.tsx`, `SignIn.tsx`, `FormError`, `AssistantChat.tsx`, `NotificationPanel.tsx`, `AppShell.tsx`, `dependencies`, `RegistrarDashboard.tsx`, `Card`, `Hero.tsx`, `HeadDashboard.tsx`, `TimetableDialog.tsx`, `theme.ts`, `DepartmentSchedules.tsx`, `Account.tsx`, `RoomDirectory.tsx`, `ResetPassword.tsx`, `auth.tsx`, `Campus3D.tsx`, `BookingActivityChart.tsx`, `@phosphor-icons/react`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Book` be split into smaller, more focused modules?**
  _Cohesion score 0.14487179487179488 - nodes in this community are weakly interconnected._