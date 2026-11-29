/** Rows for the printed table layout (PrintSheet). Pure, so the grouping and totals are testable. */
export type PrintCell = string | number
export interface PrintRow { kind: 'row' | 'group' | 'subtotal' | 'total'; cells: PrintCell[] }

export interface PrintFloor { id: string; name: string; level: number }
export interface PrintRoom { floorId: string; code: string; detail: string; assignment: string; seats: number; status: string; active: boolean }
export interface PrintGroup { floor: PrintFloor; rooms: PrintRoom[]; seats: number }

const byCode = (a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, undefined, { numeric: true })
/** A room name without its code in front, so the printed code column and name are not repeated ("GA-303 Lecture room" becomes "Lecture room"). */
export function nameWithoutCode(code: string, name: string): string {
  const n = name.trim()
  if (!n.toLowerCase().startsWith(code.toLowerCase())) return n
  return n.slice(code.length).replace(/^[\s\-–:·]+/, '') || n
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Rooms grouped by floor, lowest floor first, rooms in natural order. Floors with nothing to print are left out. Seats count active rooms only. */
export function floorGroups(floors: PrintFloor[], rooms: PrintRoom[]): PrintGroup[] {
  return [...floors].sort((a, b) => a.level - b.level)
    .map((floor) => {
      const list = rooms.filter((r) => r.floorId === floor.id).sort(byCode)
      return { floor, rooms: list, seats: list.filter((r) => r.active).reduce((n, r) => n + r.seats, 0) }
    })
    .filter((g) => g.rooms.length)
}

/** Table rows for one building: a heading per floor, its rooms, a floor subtotal, then a grand total. Columns: room, name and type, assignment, seats, status. */
export function roomRows(groups: PrintGroup[]): PrintRow[] {
  if (!groups.length) return []
  const rows: PrintRow[] = []
  for (const g of groups) {
    rows.push({ kind: 'group', cells: [g.floor.name] })
    for (const r of g.rooms) rows.push({ kind: 'row', cells: [r.code, r.detail, r.assignment, r.seats, r.status] })
    rows.push({ kind: 'subtotal', cells: ['', plural(g.rooms.length, 'room'), '', g.seats, ''] })
  }
  const rooms = groups.reduce((n, g) => n + g.rooms.length, 0), seats = groups.reduce((n, g) => n + g.seats, 0)
  rows.push({ kind: 'total', cells: ['Total', plural(rooms, 'room'), '', seats, ''] })
  return rows
}

export interface PrintBuilding { code: string; name: string; purpose: string; status: string; floors: number; rooms: number; seats: number; hours: string }

/** One row per building plus a total. Columns: code, building, purpose, status, floors, rooms, seats, operating hours. */
export function buildingRows(list: PrintBuilding[]): PrintRow[] {
  if (!list.length) return []
  const sum = (k: 'floors' | 'rooms' | 'seats') => list.reduce((n, b) => n + b[k], 0)
  return [
    ...list.map((b): PrintRow => ({ kind: 'row', cells: [b.code, b.name, b.purpose, b.status, b.floors, b.rooms, b.seats, b.hours] })),
    { kind: 'total', cells: ['Total', plural(list.length, 'building'), '', '', sum('floors'), sum('rooms'), sum('seats'), ''] },
  ]
}
