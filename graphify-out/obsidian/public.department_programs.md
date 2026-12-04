---
source_file: "supabase/migrations/0045_department_program_management.sql"
type: "code"
community: "Community 70"
location: "L4"
tags:
  - graphify/code
  - graphify/EXTRACTED
  - community/Community_70
---

# public.department_programs

## Connections
- [[0045_department_program_management.sql]] - `contains` [EXTRACTED]
- [[department_programs_active_name_uq]] - `indexes` [EXTRACTED]
- [[department_programs_sync]] - `triggers` [EXTRACTED]
- [[public.department_management_overview()]] - `reads_from` [EXTRACTED]
- [[public.departments]] - `references` [EXTRACTED]
- [[public.manage_department_structure()]] - `writes_to` [EXTRACTED]
- [[public.sync_department_program_names()]] - `reads_from` [EXTRACTED]

#graphify/code #graphify/EXTRACTED #community/Community_70