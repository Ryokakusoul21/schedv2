# Graph Report - roomwise  (2026-12-03)

## Corpus Check
- 284 files · ~245,292 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2469 nodes · 6393 edges · 135 communities (109 shown, 26 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 65 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2e1ba447`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RoomWise decisions
- ReviewChat.tsx
- RoomTimeline.tsx
- passwordReset.ts
- templates.ts
- ImportReview
- schedule.ts
- ImportReview.tsx
- bookings
- test-db.mjs
- cx
- test-import-review.mjs
- pdfGrid.ts
- ai.ts
- submit-photo/index.ts
- public
- profiles
- nlp-booking/index.ts
- Buildings.tsx
- Buildings.tsx
- Calendar.tsx
- App.tsx
- importMatch.ts
- nlp.ts
- importCheck.ts
- SavedAnswers
- rooms
- HeadDashboard.tsx
- main.tsx
- schedule_imports
- test-nlp-accuracy.mjs
- importDiff.ts
- FloorPlan.tsx
- ChangeDeps
- rooms
- package.json
- importCommand.ts
- printRows.ts
- Dialog
- RoomWise project map
- test-import-browser.mjs
- test-nlp-blind-time.mjs
- RegistrarDashboard.tsx
- credentials.ts
- AssistantChat.tsx
- Bookings.tsx
- Activity log
- test-room-timeline-browser.mjs
- test-ui.mjs
- SignIn.tsx
- AGENTS.md: RoomWise
- Setting up RoomWise on your own Supabase project
- test-ai.mjs
- supabase.ts
- walk-in/index.ts
- import-accuracy.mjs
- importLayout.ts
- CLAUDE.md: RoomWise
- NotificationPanel.tsx
- room_utilization
- AppShell.tsx
- dependencies
- check-seed.mjs
- test-ai-scheduling-browser.mjs
- 0004_find_waitlist_recurrence_notify.sql
- compilerOptions
- Button
- ref_node_fs
- 0020_import_review.sql
- ResetPassword.tsx
- DepartmentSchedules.tsx
- test-import-report.mjs
- 0005_ai_features.sql
- passwordLinks.ts
- ProgramEditor
- assistant_suggestions
- scripts
- theme.ts
- test-import-review-browser.mjs
- vite
- make-brand.mjs
- test-timetable-browser.mjs
- ui.tsx
- Schedule import: deploy checklist
- publish_floor_plan
- Book.tsx
- test-import-report-browser.mjs
- test-pdf-reader-browser.mjs
- useBooking.ts
- useStaffData.ts
- test-auth.mjs
- account-email-webhook/index.ts
- test-import-expected.mjs
- Notifications.tsx
- handleCompleteReset
- imports
- imports
- imports
- imports
- imports
- imports
- imports
- pg_roles
- imports
- BookingActivityChart.tsx
- merge-departments.sql
- @phosphor-icons/react
- imports
- imports
- vercel.json
- test-print-browser.mjs
- manilaDate
- RoomDirectory.tsx
- view.tsx
- IssueDeps
- SchedulingCopilot.tsx
- Hero.tsx
- matchRoom

## God Nodes (most connected - your core abstractions)
1. `Button()` - 96 edges
2. `cx()` - 89 edges
3. `RoomWise decisions` - 88 edges
4. `Skeleton()` - 71 edges
5. `react` - 70 edges
6. `profiles` - 63 edges
7. `bookings` - 63 edges
8. `Card()` - 61 edges
9. `@phosphor-icons/react` - 59 edges
10. `rooms` - 58 edges

## Surprising Connections (you probably didn't know these)
- `2026-11-22 · Find a room redesign` --references--> `useFindRooms()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useBooking.ts
- `2026-11-24 AI Scheduling floating assistant` --references--> `useMyBookings()`  [INFERRED]
  docs/DECISIONS.md → src/hooks/useData.ts
- `2026-11-27 · Schedule import accuracy: Stage 8 (comparison report)` --references--> `renderPageImages()`  [INFERRED]
  docs/activity-log.md → src/lib/pdfRead.ts
- `2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections)` --references--> `ImportCommand`  [INFERRED]
  docs/activity-log.md → supabase/functions/_shared/import-chat.ts
- `2026-11-27 · After Stage 14: model, GA Complab, capacity 55` --references--> `diffImport()`  [INFERRED]
  docs/activity-log.md → src/lib/importDiff.ts

## Import Cycles
- None detected.

## Communities (135 total, 26 thin omitted)

### Community 0 - "RoomWise decisions"
Cohesion: 0.02
Nodes (85): 2026-11-20: Buildings campus directory approved, 2026-11-20: Bulk room QR export per building, 2026-11-20: Consistent sizing across all workspaces, 2026-11-20: Department Head redesign approved, 2026-11-20: Faculty dashboard redesign, 2026-11-20: Supplied mobile reference, 2026-11-21: Buildings readability and navigation improvements, 2026-11-21: Enterprise administration overview redesign (+77 more)

### Community 1 - "ReviewChat.tsx"
Cohesion: 0.08
Nodes (39): a1, a2, classes, h1, h2, h3, open, other (+31 more)

### Community 2 - "RoomTimeline.tsx"
Cohesion: 0.14
Nodes (35): RoomTimeline(), down(), fit(), isFree(), minuteAt(), move(), TimelineDate(), TimelineScope (+27 more)

### Community 3 - "passwordReset.ts"
Cohesion: 0.18
Nodes (16): GONE, handleCheckToken(), handleRequestReset(), hashToken(), issueLink(), LinkKind, LookupRow, MAX_LINKS_PER_HOUR (+8 more)

### Community 4 - "templates.ts"
Cohesion: 0.18
Nodes (16): pathFor(), POST(), json(), POST(), appUrl(), baseUrl(), Email, Env (+8 more)

### Community 5 - "ImportReview"
Cohesion: 0.08
Nodes (27): aliases, answers, auto, first, newRules, open2, pages, refs (+19 more)

### Community 6 - "schedule.ts"
Cohesion: 0.18
Nodes (15): RFC-4180, cellToString(), CSV_TEMPLATE, DAY_WORDS, headerKey(), HEADERS, hhmm(), normalizeTime() (+7 more)

### Community 7 - "ImportReview.tsx"
Cohesion: 0.06
Nodes (45): 2026-11-27 · Schedule import accuracy: Stage 9 (review screen), mount(), ImportReportPrint(), EDITABLE, ImportReview(), finish(), go(), say() (+37 more)

### Community 8 - "bookings"
Cohesion: 0.11
Nodes (22): bookings, bookings_room_idx, bookings_user_idx, check_in(), decide_booking(), escalate_overdue(), faculty_dashboard(), notifications (+14 more)

### Community 9 - "test-db.mjs"
Cohesion: 0.06
Nodes (16): as(), asRole(), [cs, ed], db, edhead, find(), hoursSearch(), ids (+8 more)

### Community 10 - "cx"
Cohesion: 0.15
Nodes (27): ColumnChart(), Panel(), cx(), StatCard(), useAccountAnalytics(), useAnalytics(), Accounts(), Activity() (+19 more)

### Community 11 - "test-import-review.mjs"
Cohesion: 0.15
Nodes (9): caps, caps50, m, pages, refs, rows, start, start50 (+1 more)

### Community 12 - "pdfGrid.ts"
Cohesion: 0.06
Nodes (29): caps, m, pages, qs, refs, rows, task, Box (+21 more)

### Community 13 - "ai.ts"
Cohesion: 0.07
Nodes (41): zod, cfg, client, rooms, cors, day, input, reply (+33 more)

### Community 14 - "submit-photo/index.ts"
Cohesion: 0.10
Nodes (30): imagescript@^3.20.4, imagescript, cases, cfg, client, rectangle(), syntheticRoom(), anonymize() (+22 more)

### Community 15 - "public"
Cohesion: 0.11
Nodes (22): walk_in(), rank_rooms(), send_reminders(), ai_check_and_log(), _head_dept(), rank_rooms(), send_photo_reminders(), delete_import_alias() (+14 more)

### Community 16 - "profiles"
Cohesion: 0.09
Nodes (22): admin_users(), can_book_now(), has_role(), is_booking_approver(), my_department(), audit(), audit_log, has_role() (+14 more)

### Community 17 - "nlp-booking/index.ts"
Cohesion: 0.12
Nodes (16): @supabase/supabase-js, cors, reply, cors, reply, cors, reply, cors (+8 more)

### Community 18 - "Buildings.tsx"
Cohesion: 0.08
Nodes (47): ActionsMenu(), BuildingDialog(), BuildingQrExportDialog(), print(), sheet(), fmtDate(), PrintSheet(), useBuildingPhotoUrls() (+39 more)

### Community 19 - "Buildings.tsx"
Cohesion: 0.09
Nodes (36): dayLabel(), KIND, TimetableDialog(), to12(), todayKey(), Designation, RoomStatusValue, useBusyBlocks() (+28 more)

### Community 20 - "Calendar.tsx"
Cohesion: 0.12
Nodes (23): 2026-11-22 · Academic calendar redesign with automatic terms, cal, Calendar, useCalendar, useTermClassCounts(), useWrite(), currentYear(), daysBetween() (+15 more)

### Community 21 - "App.tsx"
Cohesion: 0.08
Nodes (42): Account, AdminDashboard, Analytics, App(), Approvals, Book, BookingAccess(), Bookings (+34 more)

### Community 22 - "importMatch.ts"
Cohesion: 0.11
Nodes (25): savedAliases, codes, rooms, words(), buildImport(), cleanText(), DAY_NUM, importNorm() (+17 more)

### Community 23 - "nlp.ts"
Cohesion: 0.11
Nodes (25): q(), addDays(), buildQuery(), DateResult, describeDate(), handleNlp(), hasAmbiguousClockTime(), iso() (+17 more)

### Community 24 - "importCheck.ts"
Cohesion: 0.11
Nodes (14): rooms, CheckCode, checkImport(), CheckIssue, clashes(), DAY, fmt(), hours() (+6 more)

### Community 25 - "SavedAnswers"
Cohesion: 0.48
Nodes (7): day(), SavedAnswers(), aliasRow(), roomCode(), ruleRow(), save(), shown()

### Community 26 - "rooms"
Cohesion: 0.11
Nodes (13): qr_token(), revoke_provisional(), revoke_room_qr(), room_qr_link(), room_scan(), head_dashboard(), cancel_booking(), photo_eligibility() (+5 more)

### Community 27 - "HeadDashboard.tsx"
Cohesion: 0.15
Nodes (30): 2026-11-22 · Department Head dashboard redesign, 2026-11-22 · Sidebar: navigation only, collapsible, InlineError(), Pill(), Tone, useApprovals(), useDecide(), useDeptRoomBookings() (+22 more)

### Community 29 - "schedule_imports"
Cohesion: 0.19
Nodes (9): academic_calendar, schedule_imports, confirm_schedule_import(), schedule_analyze(), term_class_counts(), department_schedules(), confirm_schedule_import(), schedule_analyze() (+1 more)

### Community 30 - "test-nlp-accuracy.mjs"
Cohesion: 0.08
Nodes (21): cases, clarify, unsupported, accuracyFields, args, clarifications, config, emptyExtraction (+13 more)

### Community 31 - "importDiff.ts"
Cohesion: 0.11
Nodes (19): 2026-11-27 · Schedule import accuracy: Stage 7 (automatic comparison), pdfjs-dist, mount(), printReport(), printApproved(), CellMark, cellMarks(), DAY (+11 more)

### Community 32 - "FloorPlan.tsx"
Cohesion: 0.06
Nodes (56): bound(), boxKind(), campusName(), containFurniture(), DragState, featureSeed, FloorPlanEditor(), addFeature() (+48 more)

### Community 34 - "rooms"
Cohesion: 0.14
Nodes (26): book_room(), approval_requests, book_room(), buildings, departments, rooms, registrar_dashboard(), can_review_room() (+18 more)

### Community 35 - "package.json"
Cohesion: 0.10
Nodes (25): devDependencies, autoprefixer@^10.6.2, @electric-sql/pglite@^0.5.16, postcss@^8.5.33, tailwindcss@^3.4.19, @types/qrcode@^1.5.6, @types/react@^18.3.31, @types/react-dom@^18.3.7 (+17 more)

### Community 36 - "importCommand.ts"
Cohesion: 0.15
Nodes (19): 2026-11-27 · Schedule import accuracy: Stage 12 (learning loop), answerOne(), Applied, cap(), clock(), Ctx, DAY, DAY_NUM (+11 more)

### Community 37 - "printRows.ts"
Cohesion: 0.14
Nodes (13): f3, f4, f9, buildingRows(), byCode(), floorGroups(), plural(), PrintBuilding (+5 more)

### Community 38 - "Dialog"
Cohesion: 0.11
Nodes (35): read-excel-file, save(), Dialog(), FileDrop(), FloorDialog(), save(), Field(), ImportRoomsDialog() (+27 more)

### Community 39 - "RoomWise project map"
Cohesion: 0.08
Nodes (23): Academic calendar workspace, Administrative overview (2026-11-21), Building bulk QR export (2026-11-20), Buildings directory and room QR signs (2026-11-20), Commands, Data model (`supabase/migrations/0001`-`0008`), Database function access (migration 0006), Department dashboard work area (+15 more)

### Community 40 - "test-import-browser.mjs"
Cohesion: 0.10
Nodes (13): aiCalls, aiRow, errors, expectError(), expectPreview(), file(), files, main (+5 more)

### Community 41 - "test-nlp-blind-time.mjs"
Cohesion: 0.12
Nodes (17): checkGeminiModel(), main(), cases, examples, allowedKeys, envPath, loadLocalAiEnv(), parseEnv() (+9 more)

### Community 42 - "RegistrarDashboard.tsx"
Cohesion: 0.18
Nodes (18): issues, liveRooms, rooms, useRoomUtilization(), activityTotal(), facilityIssues(), leastUsedRooms(), occupancySummary() (+10 more)

### Community 43 - "credentials.ts"
Cohesion: 0.08
Nodes (17): create(), createDeps(), ActiveBody, ActiveDeps, ChangeBody, CreateBody, CreateDeps, FORBIDDEN_ADMIN (+9 more)

### Community 44 - "AssistantChat.tsx"
Cohesion: 0.21
Nodes (12): EXAMPLES, Msg, Props, toWindow(), BookingExtras, Focus, askAssistant(), AssistantReply (+4 more)

### Community 45 - "Bookings.tsx"
Cohesion: 0.16
Nodes (20): VenueReservations(), useCancelBooking(), useLeaveWaitlist(), useMyWaitlist(), finalResult(), MyPhoto, photoEligibility(), Result (+12 more)

### Community 46 - "Activity log"
Cohesion: 0.10
Nodes (20): 2026-11-27 · After Stage 14: model, GA Complab, capacity 55, 2026-11-27 · Schedule import accuracy: Stage 10 (questions), 2026-11-27 · Schedule import accuracy: Stage 11 (typed corrections), 2026-11-27 · Schedule import accuracy: Stage 13 (approve and save), 2026-11-27 · Schedule import accuracy: Stage 14 (testing and release), 2026-11-27 · Schedule import accuracy: Stage 3 (PDF reader), 2026-11-27 · Schedule import accuracy: Stage 5 (checks), 2026-11-27 · Schedule import accuracy: Stage 8 (comparison report) (+12 more)

### Community 47 - "test-room-timeline-browser.mjs"
Cohesion: 0.13
Nodes (18): allRooms(), at(), bookings, buildings, catalog(), clickAt(), day(), errors (+10 more)

### Community 48 - "test-ui.mjs"
Cohesion: 0.18
Nodes (5): buildings, ctx, D, floors, rooms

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
Cohesion: 0.09
Nodes (13): base, cfgOpus, ctx, fakeClient(), parsed, reason(), rooms, Schema (+5 more)

### Community 53 - "supabase.ts"
Cohesion: 0.11
Nodes (28): qrcode, ConfirmButton(), upload(), photoData(), VenueEditor(), save(), printVenueQr(), readVenueSign() (+20 more)

### Community 54 - "walk-in/index.ts"
Cohesion: 0.17
Nodes (4): Note, cors, metres(), onCampus()

### Community 55 - "import-accuracy.mjs"
Cohesion: 0.13
Nodes (15): checks, DAY, E, F, got, key(), m, ms (+7 more)

### Community 56 - "importLayout.ts"
Cohesion: 0.14
Nodes (18): 2026-11-27 · Schedule import accuracy: Stage 6 (redraw in the original layout), badge(), badgeSvg(), clock(), DAY_COL, esc(), FILL, layoutSheet() (+10 more)

### Community 57 - "CLAUDE.md: RoomWise"
Cohesion: 0.12
Nodes (15): 0. THE PRIME DIRECTIVES (read every session), 1. QUESTION PROTOCOL (every prompt), 2. STICK TO THE SPEC, 3.5 TECH STACK (Vite, not Next.js), 3. PRODUCT SPEC, 4. HOW TO THINK AND WORK (high-intelligence standard), 5. DESIGN SYSTEM (locked), 6. HARD NEVERS (+7 more)

### Community 58 - "NotificationPanel.tsx"
Cohesion: 0.22
Nodes (13): ago(), dayKey(), NotificationPanel(), TONE, useNotifications(), useUnread(), action(), ATTENTION (+5 more)

### Community 60 - "AppShell.tsx"
Cohesion: 0.20
Nodes (19): AccountActions(), ApprovalsBadge(), AppShell(), link(), item(), MoreSheet(), navFor(), NavItem (+11 more)

### Community 61 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @fontsource-variable/inter@^5.3.0, nodemailer@6.9.16, pdfjs-dist@6.5.438, @phosphor-icons/react@^2.1.10, qr-scanner@^1.4.2, qrcode@^1.5.4, react@^18.3.1 (+9 more)

### Community 62 - "check-seed.mjs"
Cohesion: 0.13
Nodes (10): boot, db, dev, n(), secret, seed, BROWSER, failed (+2 more)

### Community 63 - "test-ai-scheduling-browser.mjs"
Cohesion: 0.29
Nodes (3): errors, launcher, panel

### Community 64 - "0004_find_waitlist_recurrence_notify.sql"
Cohesion: 0.12
Nodes (15): waitlist, book_recurring(), bookings_freed(), bookings_freed_t, can_book_now(), find_rooms(), join_waitlist(), leave_waitlist() (+7 more)

### Community 65 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 66 - "Button"
Cohesion: 0.07
Nodes (51): qr-scanner, react-router-dom, ResetLinkCard(), Button(), Card(), EmptyState(), ErrorState(), SectionTitle() (+43 more)

### Community 67 - "ref_node_fs"
Cohesion: 0.23
Nodes (3): allowed, assets, entry

### Community 68 - "0020_import_review.sql"
Cohesion: 0.31
Nodes (7): import_aliases, import_issues, import_issues_open, import_rules, resolve_import_issue(), save_import_review(), save_import_rule()

### Community 70 - "ResetPassword.tsx"
Cohesion: 0.19
Nodes (11): AuthCard(), submit(), PasswordField(), post(), ResetPassword(), submit(), COMMON, generateTempPassword() (+3 more)

### Community 71 - "DepartmentSchedules.tsx"
Cohesion: 0.26
Nodes (16): Empty(), addDays(), band(), DAYS, DepartmentSchedules(), DeptCard(), hrs(), localDay() (+8 more)

### Community 72 - "test-import-report.mjs"
Cohesion: 0.08
Nodes (20): before, before50, diffs, issues, m, pages, rooms, rooms50 (+12 more)

### Community 73 - "0005_ai_features.sql"
Cohesion: 0.16
Nodes (10): room_photos, ai_usage, ai_usage_user_idx, book_recurring(), contest_photo(), create_schedule_import(), record_photo(), review_photo() (+2 more)

### Community 74 - "passwordLinks.ts"
Cohesion: 0.25
Nodes (14): POST(), lookup(), gmailMailer(), mailFailureReason(), fail(), issueDeps(), json(), lookupToken() (+6 more)

### Community 75 - "ProgramEditor"
Cohesion: 0.48
Nodes (6): clean(), ProgramEditor(), addMany(), has(), rename(), restore()

### Community 76 - "assistant_suggestions"
Cohesion: 0.36
Nodes (6): assistant_find_rooms(), assistant_outcomes, assistant_suggestions, assistant_suggestions_owner, book_suggestion(), rank_rooms()

### Community 77 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, postbuild, preview, test:auth-dist, test:import, test:nlp-accuracy (+1 more)

### Community 78 - "theme.ts"
Cohesion: 0.22
Nodes (10): ThemeToggle(), apply(), media(), Palette, PALETTES, read(), readPalette(), ThemePref (+2 more)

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

### Community 83 - "ui.tsx"
Cohesion: 0.11
Nodes (26): @phosphor-icons/react, react, @tanstack/react-query, CameraDialog(), PhotoMenu(), Props, FormError(), inputCls (+18 more)

### Community 84 - "Schedule import: deploy checklist"
Cohesion: 0.25
Nodes (7): 1. Database (Supabase SQL editor), 2. Edge Functions, 3. App, 4. Check after deploying, 5. Tests before each release, Not covered by tests, Schedule import: deploy checklist

### Community 85 - "publish_floor_plan"
Cohesion: 0.52
Nodes (5): floors, floor_plan_drafts, floor_plan_layouts, publish_floor_plan(), save_floor_plan_draft()

### Community 86 - "Book.tsx"
Cohesion: 0.17
Nodes (17): CampusFloorPicker(), FloorPlanView(), canReserve(), Slot, usePublishedFloorPlans(), Book(), chooseFloor(), clearSearch() (+9 more)

### Community 87 - "test-import-report-browser.mjs"
Cohesion: 0.29
Nodes (5): errors, first, rooms, sizes, task

### Community 88 - "test-pdf-reader-browser.mjs"
Cohesion: 0.29
Nodes (6): E, errors, extra, have, missing, want

### Community 89 - "useBooking.ts"
Cohesion: 0.16
Nodes (15): addDays(), BookConfirm(), Props, BookArgs, FindArgs, FindResult, FoundRoom, rpc() (+7 more)

### Community 90 - "useStaffData.ts"
Cohesion: 0.07
Nodes (37): generate(), load(), revoke(), AcademicLevel, AccountAnalytics, AdminDash, Analytics, AnalyticsScope (+29 more)

### Community 91 - "test-auth.mjs"
Cohesion: 0.24
Nodes (8): activeDeps(), change(), changeDeps(), good, NOW, sendTemp(), setActive(), tempDeps()

### Community 93 - "test-import-expected.mjs"
Cohesion: 0.33
Nodes (3): DAYS, E, rooms

### Community 95 - "Notifications.tsx"
Cohesion: 0.30
Nodes (10): disablePush(), enablePush(), getPushState(), KEY, pushConfigured, PushState, pushSupported(), toKey() (+2 more)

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

### Community 104 - "pg_roles"
Cohesion: 0.24
Nodes (7): lock_down_functions(), lock_down_functions(), lock_down_functions(), lock_down_functions(), password_reset_tokens, password_reset_tokens_profile, revoke_user_sessions()

### Community 105 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 121 - "@phosphor-icons/react"
Cohesion: 0.17
Nodes (19): Action, DashboardFrame(), DashboardTile(), StatusDot(), rpc(), useBookingLocation(), useFacultyDash(), useLatestFlaggedPhoto() (+11 more)

### Community 122 - "imports"
Cohesion: 0.50
Nodes (3): imports, @supabase/supabase-js, zod

### Community 127 - "test-print-browser.mjs"
Cohesion: 0.33
Nodes (4): B, depts, floors, rooms

### Community 128 - "manilaDate"
Cohesion: 0.35
Nodes (11): AssistantChat(), extrasFor(), retime(), say(), search(), send(), RoomResults(), manilaDate() (+3 more)

### Community 129 - "RoomDirectory.tsx"
Cohesion: 0.31
Nodes (10): Availability, AvailabilityLabel(), DirectoryRoomDetails(), floorName(), Reservation(), roomAvailability(), statusLabel, fmtTime() (+2 more)

### Community 130 - "view.tsx"
Cohesion: 0.28
Nodes (8): Ctx, read(), View, viewLabel, ViewProvider(), setView(), ViewState, write()

### Community 132 - "SchedulingCopilot.tsx"
Cohesion: 0.53
Nodes (5): readOpen(), saveOpen(), SchedulingCopilot(), toggle(), useMyBookings()

### Community 133 - "Hero.tsx"
Cohesion: 0.43
Nodes (3): Hero(), BuildingIllustration(), todayLong()

### Community 134 - "matchRoom"
Cohesion: 0.67
Nodes (4): 2026-11-27 · Schedule import accuracy: Stage 4 (cleaning and matching), matchRoom(), keys(), squash()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 971 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `ui.tsx` to `ReviewChat.tsx`, `RoomDirectory.tsx`, `RoomTimeline.tsx`, `SchedulingCopilot.tsx`, `Hero.tsx`, `view.tsx`, `ImportReview.tsx`, `cx`, `Buildings.tsx`, `Buildings.tsx`, `Calendar.tsx`, `App.tsx`, `HeadDashboard.tsx`, `main.tsx`, `FloorPlan.tsx`, `package.json`, `Dialog`, `RegistrarDashboard.tsx`, `AssistantChat.tsx`, `Bookings.tsx`, `SignIn.tsx`, `supabase.ts`, `importLayout.ts`, `NotificationPanel.tsx`, `AppShell.tsx`, `dependencies`, `Button`, `ResetPassword.tsx`, `DepartmentSchedules.tsx`, `theme.ts`, `Book.tsx`, `useBooking.ts`, `Notifications.tsx`, `BookingActivityChart.tsx`, `@phosphor-icons/react`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **What connects `RFC-4180` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `RoomWise decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.023255813953488372 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `nlp-booking/index.ts` to `package.json`, `templates.ts`, `passwordLinks.ts`, `ai.ts`, `submit-photo/index.ts`, `SignIn.tsx`, `supabase.ts`, `account-email-webhook/index.ts`, `dependencies`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `ReviewChat.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07585568917668825 - nodes in this community are weakly interconnected._
- **Why does `cx()` connect `cx` to `manilaDate`, `ReviewChat.tsx`, `RoomDirectory.tsx`, `RoomTimeline.tsx`, `ImportReview.tsx`, `Buildings.tsx`, `Buildings.tsx`, `SavedAnswers`, `HeadDashboard.tsx`, `FloorPlan.tsx`, `Dialog`, `RegistrarDashboard.tsx`, `AssistantChat.tsx`, `Bookings.tsx`, `NotificationPanel.tsx`, `AppShell.tsx`, `Button`, `DepartmentSchedules.tsx`, `ui.tsx`, `Book.tsx`, `Notifications.tsx`, `@phosphor-icons/react`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `RoomTimeline.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14487179487179488 - nodes in this community are weakly interconnected._