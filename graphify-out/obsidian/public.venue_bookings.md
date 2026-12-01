---
source_file: "supabase/migrations/0023_campus_facilities.sql"
type: "code"
community: "Community 15"
location: "L23"
tags:
  - graphify/code
  - graphify/EXTRACTED
  - community/Community_15
---

# public.venue_bookings

## Connections
- [[0023_campus_facilities.sql]] - `contains` [EXTRACTED]
- [[public]] - `references` [EXTRACTED]
- [[public.cancel_venue_booking()]] - `writes_to` [EXTRACTED]
- [[public.profiles]] - `references` [EXTRACTED]
- [[public.reserve_venue()]] - `writes_to` [EXTRACTED]
- [[venue_open]] - `triggers` [EXTRACTED]

#graphify/code #graphify/EXTRACTED #community/Community_15