# Activity log

## 2026-12-04 - Head of Department Analytics

Expanded the existing Analytics page for Heads with an academic-term date filter, a searchable department Faculty table (active status, ad hoc bookings, assigned classes, and booked hours), confirmed class counts by weekday, class versus other booking hours by room, and a clearer Faculty / Schedule / Rooms / Requests layout. The new `department_operations_analytics()` RPC returns named Faculty data only after checking the caller's Head of Department role and deriving their department on the server. Existing room utilization, request outcomes, date filters, and aggregate-only Registrar/Super Administrator views remain in place. Migration 0037 and database tests added. Database suite passed 230 checks; typecheck and production build passed. Browser/mobile layout and hosted Supabase were not verified.

## 2026-12-04 - Department assignment picker candidates

Updated the Registrar's Head and Deputy pickers to follow the user's clarification: active Faculty remain eligible even when they also have the Super Administrator role. Existing eligible assignments are treated as valid. Typecheck and production build passed.

## 2026-12-04 Ã‚Â· Registrar-managed Head of Department role

Aligned the Head of Department role with Registrar head/deputy assignments using database triggers, including normalization of existing profiles and protection against direct role edits. Super Administrator role controls now mark this role as Registrar-managed, and account creation and bulk import reject attempts to assign it directly. Registrar assignment pickers allow active Faculty to be selected; their role is granted by the database when assigned. Registrar profile visibility is limited to active Faculty candidates and current heads. Added database coverage for assignment, removal, multiple assignments and attempted manual changes. Typecheck, production build, auth suite (42 checks) and database suite (227 checks) passed.

## 2026-12-04 Ã‚Â· Schedule instructors linked to Faculty accounts

Schedule import now matches instructor names to a unique active Faculty account in the importing department. The Head reviews each suggested link before confirmation and can leave a match unassigned; ambiguous, unmatched and missing names stay unassigned. Added optional instructor capture for AI/photo and table parsing, plus a separate `bookings.instructor_id` link that preserves the Head as importer. Assigned Faculty can see their class reservations in My Bookings, their dashboard and the room timeline; the database verifies department membership at staging and confirmation and limits visibility to the assigned Faculty. Migration 0036 adds the link and privacy policies. Typecheck and production build passed; database suite passed 229 checks, auth 42, AI 60 and import matching 12. Browser and live Supabase checks were not run.

- 2026-11-22: Merged room-booking project rules into CLAUDE.md (section 9, features 7 to 10, design rules).
- 2026-11-22: Applied CLAUDE.md rules: full labels, institution name, dark mode tokens, light-text trims.
- 2026-11-22: Added analytics (migration 0010, /analytics page, nav items, db tests 176/176).
- 2026-11-22: Registrar department schedule cards + timetable dialog (migration 0011, db tests 177/177).
- 2026-11-22: Academic calendar redesign (years, automatic term status, migration 0012).
- 2026-11-23: Added Junior High School, Elementary and Pre-elementary departments to supabase/departments.sql and seed.sql (13 departments in total).
- 2026-11-23: Demo departments (Computer Science, Education, Engineering) removed from seed; supabase/remove-demo-departments.sql moves their people, rooms, bookings, imports, head and deputy to the real departments and deletes them on the live project.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stages 1 and 2
- Migration `0020_import_review.sql`: `schedule_imports.extracted/file_name/reviewed_at`; `import_issues`, `import_aliases`, `import_rules` (read-only by RLS, written via `save_import_review`, `resolve_import_issue`, `save_import_rule`, all head-only and audited).
- Real PDF copied to `scripts/fixtures/schedule-1st-sem-2026.pdf`; expected result `schedule-1st-sem-2026.expected.json` (25 pages, 183 classes, 68 known source problems). Fixtures are git-ignored (CLAUDE.md section 9 exemption).
- Tests: `scripts/test-import-expected.mjs` 8/8; `scripts/test-db.mjs` 183 passed, 1 failed (the existing "college departments 0" failure).
- Correction: GD-407 is a real room; the unknown rooms are GA Complab, Annex Complab, Annex AVR and TBA.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 3 (PDF reader)
- Added `pdfjs-dist` 6.5.438 (approved). `src/lib/pdfGrid.ts` rebuilds the grid from drawn borders (time rows, day columns, blocks spanning several days, header, subject table, block positions); `src/lib/pdfRead.ts` loads pdf.js in the browser only when needed. Not wired into the upload screen yet (Stage 4).
- Tests: `node scripts/test-pdf-reader.mjs` 4/4 (183/183 classes on day, time, subject and room; 25/25 headers and subject tables; no warnings). `node scripts/test-pdf-reader-browser.mjs` (dev server + PLAYWRIGHT_MODULE) matches exactly in Chrome, 25 pages in about 2.2 s.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 4 (cleaning and matching)
- `src/lib/importMatch.ts`: cleans text, matches subjects to each page's own subject table (exact, saved alias, then word-prefix and Jaro-Winkler similarity), rooms through the existing `matchRoom` plus room aliases, instructors across all pages (initials ignored, aliases first). Produces matched classes, issues and booking-preview rows (practicum excluded, multi-day blocks expanded).
- `supabase/real-rooms.sql`: GA-COMPLAB, ANNEX-COMPLAB, ANNEX-AVR added; Annex building reactivated.
- Expected result updated: 33 known problems (room unknown flags gone; initial-only name differences no longer flagged).
- Tests: `scripts/test-import-match.mjs` 8/8; reader 4/4; expected 8/8; database 184 passed, 1 failed (existing "college departments 0").

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 5 (checks)
- `src/lib/importCheck.ts`: hours per week vs units (yellow), listed subject with no class (red), same-section overlap (red), class size over room capacity (red), room used by two sections at once (red), instructor teaching two classes at once (red). Reports only; never changes data.
- Real PDF: 19 hours mismatches, 1 missing subject (BSCS-4A CS Thesis Writing 2), 1 over capacity (BSIT-1A, 52 vs 50), 9 room clashes and 5 instructor clashes. All 14 clashes checked by hand against the printed times and added to the expected result (47 known problems).
- Tests: `scripts/test-import-check.mjs` 7/7; match 8/8; expected 8/8; reader 4/4; type check clean.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 6 (redraw in the original layout)
- `pdfGrid.ts` now returns each page's grid (day columns, every time-row border, subject table position).
- `src/lib/importLayout.ts`: `layoutSheet` places imported classes on that grid from their imported day and times (not from the printed box), so wrong data shows as a moved block; `sheetSvg` draws the page in page points with optional red/yellow/green/orange marks (escaped text).
- Tests: `scripts/test-import-layout.mjs` 5/5 (all 183 redrawn blocks land on the printed blocks within 0.5 pt; a changed day/time moves the block). Side-by-side images in `artifacts/import-layout/` (pages 1 and 11).

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 7 (automatic comparison)
- `src/lib/importDiff.ts`: `diffImport` compares extracted and imported data per cell (missing class, extra class, moved day, moved time, changed subject, changed room, changed instructor from the subject table); `cellMarks` picks one mark per cell (red > missing > purple > orange > yellow > green).
- `importLayout.ts`: missing classes drawn as grey dashed outlines at their printed position; purple and missing marks added.
- Tests: `scripts/test-import-diff.mjs` 4/4 (an untouched real import differs only by the 6 subject renames and 2 instructor fixes; a deliberately broken copy reports all 5 changes); layout 5/5, match 8/8, check 7/7, reader 4/4; type check clean.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 8 (comparison report)
- Decision: option B (narrow exception to the one-table print rule, recorded in CLAUDE.md section 9 and DECISIONS.md); output is the browser print dialog.
- `src/lib/importReport.ts`: numbered difference table grouped by section (red, then yellow, then changes), summary in the meta line, "Before Review" and "Approved" versions (Result column and change log).
- `PrintSheet` gained an optional `appendix`; `ImportReportPrint.tsx` adds one landscape page per section with problems: original page image (`renderPageImages`) with numbered marks, and the redrawn page with the same numbers. The report's footer prints in the page margin (named pages `report` and `pair`).
- Real PDF: 26 printed pages (5 portrait table pages, 21 landscape side-by-side pages). `artifacts/import-report/report.pdf`.
- Tests: `scripts/test-import-report.mjs` 4/4, `scripts/test-import-report-browser.mjs` 5/5, existing `test-print-browser.mjs` PASS; layout, diff, check, match, reader and print-rows suites pass; type check and build pass.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 9 (review screen)
- Spec amended (CLAUDE.md feature 1, DECISIONS.md): schedule import takes only PDF and photo; Excel, CSV, the CSV template, the spreadsheet AI path and manual entry (Add a class) removed. Bulk room import keeps CSV and Excel.
- `parse-schedule`: AI now returns `is_schedule`; the server answers `not_schedule` (422) for files that are not class schedules; spreadsheet text input removed.
- `ScheduleImport.tsx`: digital PDF -> `ImportReview`; photo or scanned PDF -> AI reader -> existing preview; Continue hands rows to the existing Check and Confirm (shared booking function unchanged). Review data and answers saved once with the first staged import (`useSaveReview`: `save_import_review` + `resolve_import_issue` with aliases).
- `ImportReview.tsx` + `importReviewState.ts`: original page (image with clickable, numbered cells), imported page (redrawn, clickable), problem list with suggestion buttons, room picker and Keep as printed; Undo; Previous/Next problem; Overlay; Comparison PDF (print dialog). Checks re-run after every answer. Phones: tabs; tablet: problems below; desktop: three columns; both pages always the same size.
- Tests: `test-import-review.mjs` 7/7; `test-import-review-browser.mjs` 33 checks at 320/390/430/768/1280/1920/1440; `test-import-browser.mjs` rewritten for the new rules and passing in the app; all earlier import suites pass; type check and build pass. Database 184/1 and AI 53/2 failures are the existing "college departments 0" and model-default tests.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 10 (questions)
- Decision (user replied "go"): fixed sentence templates filled with facts (no AI, nothing sent out), English only, chat-style panel.
- `src/lib/importQuestions.ts`: one question per problem kind (15 kinds, including instructor clashes) with its answer buttons; one 12-hour time format.
- `src/components/ReviewChat.tsx`: RoomWise questions as message bubbles (numbered, red or yellow), answer buttons under each; answered questions collapse to the question line plus "your reply" with Undo; open questions first. Replaces the old problem list in `ImportReview`; phone tab renamed Questions.
- Tests: `scripts/test-import-questions.mjs` 5/5 (all 47 real problems produce a clean question; exact wording for six kinds); review browser test 34 checks; import browser test passes; type check and build pass.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 11 (typed corrections)
- `supabase/functions/import-chat` + `_shared/import-chat.ts`: validated request (300 characters, size-limited context), rate limit, one structured command (`ImportCommand`), no tools, nothing saved. Prompt treats the message as untrusted data.
- `src/lib/importCommand.ts`: plans each command into exact, previewed changes (ambiguous section asks which; unknown room or section refused; over-broad commands refused; time changes refused). Instructor names matched locally.
- `ReviewTyping.tsx` in the review chat: your message, RoomWise reply or a preview with Confirm and Cancel. Confirmed changes are stored as overrides so Undo of a button answer keeps them; room rules are saved with the import (`save_import_rule`).
- Tests: `scripts/test-import-command.mjs` 11/11; review browser test now 41 checks (7 typed-correction checks with a simulated AI); all import suites, type check, build and the import browser test pass. Database 184/1 and AI 53/2 are the existing unrelated failures.
- Not deployed: the `import-chat` and updated `parse-schedule` Edge Functions, migration 0020 and the room seed still need to go to live Supabase.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 12 (learning loop)
- `src/lib/importLearning.ts`: room rules become aliases; saved hour and unscheduled-subject rules answer their questions up front; new rules from "keep as printed" answers; dated notes of every saved answer used. `importMatch` now reports which aliases it used. `applyAnswer` refuses a name or subject answer on any other kind of question.
- Review: "Used N saved answers" per section; rule answers show "Saved answer from Nov 27" and can be undone; new rules saved with the import.
- `SavedAnswers.tsx` on the Schedule page (collapsed): rooms, subjects, instructors, rules; edit, forget (inline confirm), switch rules. Migration `0021_import_learning.sql`.
- Real PDF: first import 47 questions, second import of the same PDF 19 (only clashes, capacity, TBA and the incomplete name remain).
- Tests: `scripts/test-import-learning.mjs` 5/5; database 185 passed, 1 failed (existing); review browser 47 checks; import browser test with Saved answers passes at 390 and 1440; type check and build pass.
- Live Supabase still needs migrations 0020 and 0021, the room seed, and the `import-chat` and updated `parse-schedule` Edge Functions.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 13 (approve and save)
- Migration `0022_import_approval.sql`: trigger refuses `preview -> confirmed` while any `import_issues` row is open; whole confirm (bookings included) rolls back; stamps `reviewed_at`.
- `ScheduleImport.tsx`: Confirm locked until the review is saved (status line, Try again on failure); done screen adds Comparison PDF (Approved: Result column, changes, change log from answer timestamps). Answers now carry `at` and `label`.
- Tests: database 186 passed, 1 failed (existing "college departments 0"; new approval test passes); app browser test runs the full flow on the real PDF (answer all, continue, check, failed save then retry, confirm, approved report prints, learned rules saved); all import suites, review browser test, type check and build pass.
- Live Supabase still needs migrations 0020, 0021, 0022, the room seed, and the `import-chat` and updated `parse-schedule` Edge Functions.

## 2026-11-27 Ã‚Â· Schedule import accuracy: Stage 14 (testing and release)
- `npm run test:import` (`scripts/test-import-all.mjs`): 13 node suites (including the database and `scripts/import-accuracy.mjs`) and 4 browser suites; 17 of 17 passed.
- Accuracy report: every field 100% (headers 25/25, subject tables 25/25, day, time, subject and room as printed and as matched 183/183, problems found 47/47, no false problems). Saved to `artifacts/import-accuracy.json`.
- Fixed stale tests: department test (four colleges, decision 2026-11-23), now 187/187; bulk QR browser test (Export menu) passes.
- `docs/schedule-import-deploy.md`: database, Edge Functions, app, after-deploy checks, release tests.
- AI default model mismatch (`gemini-2.5-flash` in code vs `claude-opus-5-5` in DECISIONS) was settled the same day: Gemini is correct.

## 2026-11-27 Ã‚Â· After Stage 14: model, GA Complab, capacity 55
- User answers: model is `gemini-2.5-flash`; "GA Complab" is GA-310; every room capacity 55.
- AI tests rewritten for the Gemini request (55/55). DECISIONS default 5 corrected.
- `real-rooms.sql`: GA-COMPLAB removed, GA-310 named "(GA Complab)", all rooms 55 (Annex too); `real-rooms-update.sql` upgrades existing databases.
- `importDiff.diffImport` takes an optional room-name lookup so the printed name "GA Complab" on GA-310 is not reported as a changed room (ImportReview and the approved report pass it).
- Expected result: GA Complab rooms -> GA-310; capacity problem removed (46 known problems). Tests and counts updated (16 must fix, 30 to check, 46 questions, second import 18); capacity answers are tested with rooms that hold 50. New match test for GA Complab and the Annex rooms.
- Verified: `npm run test:import` 17 of 17 (database 187/187), AI 55/55, type check and build clean.

## 2026-11-29 Ã‚Â· Local release checks

Initialized Git in the app folder. The database suite now applies every numbered migration in sequence and exercises avatar storage policies, avatar paths and profile names. The build checks its auth assets, and the browser suite checks the signed-out entry points and the forced password-change screen against the production bundle. The staging procedure is in `docs/staging-checklist.md`.

On the local review branch, all 27 migrations applied in PGlite and 220 database tests passed. The NLP fixture passed 34 simulated cases per language. A separate checkout at `bf6c6ec` passed 211 database checks through `0026`. The checklist covers 11 deployable functions. Hosted deployment, device checks and live Gemini scoring await a staging project.

## 2026-11-30 Ã‚Â· Independent booking time evaluation

Added a focused 105-case date, start-time and capacity set with a live runner. `gemini-3.1-flash-lite` passed the minimal model access check using the local API key and an ephemeral model override. Two structured evaluation attempts stalled with repeated request timeouts; the latest stopped at 15/105 before an accuracy summary, so no score or promotion decision was made. The focused set does not replace the full multilingual promotion benchmark. Staging remains unavailable while the Supabase account is at its free-project limit.

## 2026-11-30 Ã‚Â· Campus floor plan

Added campus, building and floor map navigation to Faculty and Head of Department room search, plus Registrar-only room and floor-feature layout editing with draft save and publish. Added migration 0029 with separate draft and published storage, RLS, validation and audit logging. Typecheck and production build passed; no browser or database migration suite was run.

## 2026-11-30 Ã‚Â· Architectural floor-plan editor

Replaced rectangle-only layout blocks with a shared SVG floor-plan scene: merged room walls, doors with swing arcs, windows, corridor paths, stair treads and direction, entrance symbols, and top-down furniture/equipment glyphs. Expanded Registrar editing with a semantic palette, room-hosted doors/windows/furniture, grid and nearby-edge snapping, rotation, keyboard nudging, selection inspector, and preview. Updated migration 0029 layout validation for the new item model and switched the room-search map to the same renderer. Typecheck passed. Production build and database migration suite were not run for this refinement; migration is not deployed.

## 2026-11-30 Ã‚Â· Expandable floor-plan editor

Added a maximize/minimize control to the Registrar plan editor. Expanded mode uses a fixed full-viewport workspace with a wider canvas and persistent palette; Escape exits, and body scrolling is restored afterward. Typecheck and production build checked after implementation.

## 2026-11-30 Ã‚Â· Floor-plan keyboard controls

Added visible keyboard help and canvas shortcuts for nudging, fine nudging, rotating, removing, draft saving, and clearing selection. Existing toolbar controls remain available. Verified with TypeScript and production build.

## 2026-11-30 Ã‚Â· Floor-plan structure and furniture placement

Made placed walls/corridors/stairs/entrances/elevators/restrooms selectable from a sidebar list, including corridor plans that overlap room graphics. Pointer movement is smooth with near-grid snapping, and structural shapes have resize handles. Furniture placement and dragging are constrained to its host room. Room drag now derives all child positions from the original pointer-down snapshot (fixing cumulative drift); resizing keeps furniture inside and respects the largest hosted object. Typecheck and production build passed.

## 2026-11-30 Ã‚Â· Floor-plan openings and active rooms

Enabled mouse dragging for doors and windows; dragging selects the nearest host-room wall and updates opening position. Stairs now support Up/Down direction in the inspector and SVG symbol. Registrar room placement filters archived rooms and strips archived room-bound objects from drafts; published map layouts are filtered against the active catalog. Migration 0029 validates active room membership and publishes against active-room coverage. Typecheck passed; production build pending.

## 2026-11-30 Ã‚Â· Floor-plan duplication and inspector placement

Added a Duplicate action for selected non-room plan objects, including structure, doors/windows, furniture, and equipment; copies receive a new layout ID, inherit their parent-room relationship, and become the active selection. Moved selected-element properties from the bottom of the palette into a floating panel at the upper-left of the canvas. Typecheck and production build checked.

## 2026-12-02 Ã‚Â· Password links

Replaced temporary passwords and the Supabase recovery session with single-use emailed links: migration 0032, `_shared/passwordReset.ts`, three Vercel routes, Forgot password and Reset password pages, Users page notice, tests. Not committed or deployed.
- 2026-12-03: Super Administrator and bulk import now email a temporary password (api/send-temp-password, migration 0033, auth tests 42/42).

## 2026-12-04 Ã‚Â· Floor plan image import and 3D campus rooms

Added PNG/JPEG/WebP tracing underlays to the Registrar floor plan editor, stored as private floor-scoped images and displayed in booking maps. Browser image processing suggests enclosed regions and assigns them to unplaced rooms in top-to-bottom order for Registrar review; labels are not recognized. Publishing preserves the source image path. Published room rectangles and partitions render as 3D interior floor plates in Campus3D; selecting a room shows its existing reference photo. Migration 0034 adds source image metadata/storage and updates function lockdown to make `import_norm` and `revoke_user_sessions` system-only. Typecheck and production build pass; database suite passes 222 tests. Not deployed; CAD import and browser/mobile visual checks were not run.

## 2026-12-04 Ã‚Â· QR room timeline and booking choices

Room QR now shows a scoped day/week timeline to Faculty and Heads, with Book now retaining the location/Wi-Fi checked walk-in flow and Book for later opening normal booking confirmation from a free timeline slot. Selecting a busy interval or scanning a currently unavailable room requests alternatives through the existing assistant room search and database ranking; choices remain subject to `BookConfirm`. Non-booking roles remain status-only. Typecheck and production build passed. Browser/mobile and live Supabase checks were not run.

## 2026-12-04 Â· Confirmed schedule views, PDF, and next-class cards

The existing Schedule page now shows confirmed classes to Heads by department and Faculty by confirmed instructor-to-account link. Added Day/Week views, academic-term calendar-date filtering, and print/PDF of persisted confirmed rows. Faculty has a Schedule sidebar entry. Head and Faculty dashboards show the next confirmed class with a link to Schedule. Migration `0038_schedule_timetable.sql` adds the role-scoped next-class RPC and separates class cards from personal booking cards. Typecheck passed, production build passed (including auth-dist postbuild), and database suite passed (231/231). No live Supabase deployment or browser/mobile visual check was performed.

## 2026-12-04 Â· Floor-plan label extraction and dimensions

Extended floor-plan import with Registrar-only Gemini label reading, connected-region overlays, catalog match suggestions, and an explicit review/apply step. Added building width and length (meters or feet, stored in meters), two-point per-floor scale calibration saved with draft/published plans, room-size readouts, and calibrated dimensions in the Campus 3D building footprint. Migration `0039_floor_plan_dimensions.sql` adds dimension and calibration storage. Typecheck and production build pass; PGlite database suite passes 232 checks. Browser image/OCR accuracy and live Edge Function/Gemini behavior were not verified; the Edge Function and migration have not been deployed.
Removed the Plan scale / two-point calibration panel and its editor interaction, plus the room-detection helper copy shown above it. Building width and length inputs remain; saved scale metadata continues to be read for existing plans.
Redesigned detected-area review with concise label-reader fallback text, matched/unmatched progress indicators, selectable highlighted regions on the plan, a larger scrollable list, and persistent actions with a clear disabled-state explanation. Typecheck and production build pass. Visual browser/mobile checks were not run.Deployed the `detect-floor-plan` Edge Function to the production Supabase project and configured its `GEMINI_API_KEY` secret from the local environment. Confirmed the function endpoint is live and rejects an anonymous request with HTTP 401. An authenticated Registrar image-to-label request was not exercised end to end.Expanded floor-plan detection review to assign areas to existing rooms, add named non-bookable Storage room/Office features, leave areas unassigned, or remove an area from the suggestion list or canvas. Added migration `0040_floor_plan_spaces.sql` and database coverage to ensure added spaces do not create bookable room records. Typecheck and database checks pass; browser and live migration checks were not run.Resolved the production `Unknown floor feature` save error by applying migration `0040_floor_plan_spaces.sql` to the connected Supabase database. Verified the live save function accepts both feature types and remains executable only by authenticated users, not anon. The project has no `supabase_migrations.schema_migrations` table, so the SQL was applied directly; a signed-in editor save was not replayed from this session.Redesigned the Registrar floor-plan editor with zoom/fit, hide/widen tools controls, grouped collapsible panels, a contextual inspector in the tools panel, room search, and sticky save/preview/publish actions with nearby status and errors. Typecheck and production build pass. Browser/mobile visual checks were not run.## 2026-12-04 Â· Floor-plan label request transport fix

Changed `detect-floor-plan` to receive the private Storage object path and download the image server-side, instead of sending the full base64 image in the function request. If label reading is unreachable, the editor now still displays detected regions for manual room matching and tells the Registrar the function must be deployed. Typecheck and production build pass. Live Edge Function invocation was not available to verify.
## 2026-12-04 Â· Account email status lifecycleChanged account credential email tracking to Pending â†’ Sent â†’ Delivered or Failed. Gmail SMTP acceptance records Sent; verified Resend webhook events can confirm Delivered or Failed. Added migration `0041_account_email_lifecycle.sql`, migrated legacy statuses, updated Users filters/badges and Analytics aggregates, and enabled automatic refresh. Typecheck/build and database checks not run yet; migration and function changes are not deployed.## 2026-12-04 Â· Super Administrator department leadership assignmentsMoved head and deputy assignment controls into the Super Administrator Users workspace and made the Registrar Departments view read-only for those fields. Migration `0042_admin_department_leadership.sql` adds an admin-only, audited assignment RPC, blocks direct Registrar assignment changes, and requires assigned leaders to remain active Faculty; existing role synchronization remains assignment-driven. Typecheck passed; build and database checks were not run. Migration is not deployed.## 2026-12-04 Â· Registrar campus operations analyticsAdded a building filter to the campus analytics RPC and analytics summary, plus utilization by building, department, and room with booked and available operating hours. Approval outcomes now include per-department pending, approved, declined, overdue, and median time. Empty booking periods retain room and approval summaries, and no-show rate is unavailable when there are no bookings to measure. Typecheck passed; build and database checks were not run. Migration `0043_registrar_analytics_filters.sql` is not deployed.
## 2026-12-05 · Program and section schedule PDF

Head of Department Schedule now groups confirmed schedule imports by program and section for a selected term and prints one combined landscape PDF with a separate timetable page per section. Digital PDF import carries program, year, adviser, student count, course code, and units into the reviewed schedule; scanned PDF reading also requests these fields. The export includes all reviewed source rows, even when a row is temporarily held from room booking. Typecheck and production build passed; browser PDF layout and database migration were not run/deployed.