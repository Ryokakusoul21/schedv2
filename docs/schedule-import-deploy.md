# Schedule import: deploy checklist

Steps to put the schedule import (PDF review, typed corrections, learning, approval) on the live Supabase project. Do them in order. Each SQL file is safe to run more than once.

## 1. Database (Supabase SQL editor)

| Step | File | What it adds |
|---|---|---|
| 1 | `supabase/migrations/0020_import_review.sql` | Stored review, flagged questions, saved answers, rules |
| 2 | `supabase/migrations/0021_import_learning.sql` | Edit and forget saved answers |
| 3 | `supabase/migrations/0022_import_approval.sql` | Confirm is refused while any question is open |
| 4 | `supabase/real-rooms.sql` | Annex Complab and Annex AVR; Annex building active again |
| 5 | `supabase/real-rooms-update.sql` | Every room's capacity becomes 55; GA-310 is named so "GA Complab" in a schedule matches it |

Earlier migrations up to `0019` must already be applied. Run steps 4 and 5 in that order: step 5 changes rooms that already exist (capacities of 30, 40 or 50; a capacity the Registrar set to anything else is left alone).

## 2. Edge Functions

```
supabase functions deploy parse-schedule
supabase functions deploy import-chat
```

- `parse-schedule` now refuses files that are not class schedules and no longer accepts spreadsheets.
- `import-chat` is new. It needs the same secrets as the booking chat (`GEMINI_API_KEY`, `ALLOWED_ORIGIN`; optional `AI_MODEL`, `AI_MODEL_NLP`); no new secret. Before deployment, set verified stable model IDs and run `node scripts/check-gemini-model.mjs` from the app root. For this key, `gemini-2.5-flash` returned 404. `gemini-3.1-flash-lite` passed the synthetic schedule-photo benchmark (2/2), but the fixtures do not establish production accuracy; it scored 54/105 on the separate booking NLP benchmark and is not approved as the NLP/global default.

## 3. App

```
npm run build
```

Then deploy `dist/` as usual. The PDF library (`pdfjs-dist`) loads only when a head uploads a PDF.

## 4. Check after deploying

1. Sign in as a Head of Department and open **Schedule → Import schedule**.
2. Upload a CSV file: it must be refused.
3. Upload a photo that is not a schedule: it must be refused ("not a class schedule").
4. Upload the semester PDF: the review must open with the original and imported pages side by side.
5. Type a correction such as "Move 1A Math on Monday to GA 309": a preview must appear; nothing changes until **Confirm**.
6. Answer every question, continue, check, confirm. Print the **Comparison PDF**.
7. Upload the same PDF again: fewer questions, with "Used N saved answers" shown.

## 5. Tests before each release

```
npm run test:import
```

Runs every import suite and the accuracy report (`artifacts/import-accuracy.json`, every field must be 100%). Browser suites also run when `PLAYWRIGHT_MODULE` is set and the dev server is running. The real PDF and its expected result live in `scripts/fixtures/` and are never committed; without them, the suites that need them skip.

## Not covered by tests

- Real AI replies for photos and typed corrections. The tests use simulated replies.
- Printing on paper. The report is checked as a PDF.
- Schedules in a different layout from this school's template. They fall back to the AI reader.
