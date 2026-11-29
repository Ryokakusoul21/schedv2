import { useState } from 'react'
import { CheckCircle, DownloadSimple, WarningCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { downloadText } from '../lib/image'
import { campusError, useRefreshCampus } from '../hooks/useCampus'
import { useBuildings, useDepartments, useFloors, useRoomList } from '../hooks/useStaffData'
import { ROOM_IMPORT_TEMPLATE, rowsFromRoomTable, type RoomImportRow } from '../lib/campus'
import { cellsToTable, parseCsv } from '../../supabase/functions/_shared/schedule.ts'
import { Button, Card } from './ui'
import { Dialog } from './Dialog'
import { FileDrop } from './FileDrop'
import { detectFile } from '../lib/fileKind'

const MAX_ROWS = 500

/** Import rooms from a CSV or Excel file: choose a file, review every row (problems are explained), then import the valid ones. */
export function ImportRoomsDialog({ onClose }: { onClose: () => void }) {
  const refresh = useRefreshCampus()
  const buildings = useBuildings(), floors = useFloors(), rooms = useRoomList(), depts = useDepartments()
  const [rows, setRows] = useState<RoomImportRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<{ added: number; unassigned: number } | null>(null)

  const ready = !!(buildings.data && floors.data && rooms.data && depts.data)
  const valid = (rows ?? []).filter((r) => r.value), invalid = (rows ?? []).filter((r) => !r.value)

  const onFile = async (file: File) => {
    setErr(null); setRows(null)
    const k = await detectFile(file)
    if (k === 'xls') return setErr('Old Excel format. Save it as .xlsx and try again.')
    if (k !== 'csv' && k !== 'excel') return setErr('Rooms import reads Excel or CSV files only.')
    try {
      const table = k === 'excel' ? cellsToTable((await (await import('read-excel-file/browser')).readSheet(file)) as unknown[][]) : parseCsv(await file.text())
      if (table.length > MAX_ROWS + 1) return setErr(`That file has more than ${MAX_ROWS} rows. Split it into smaller files.`)
      const parsed = rowsFromRoomTable(table, { buildings: buildings.data!, floors: floors.data!, rooms: rooms.data!, departments: depts.data! })
      if (!parsed.length) return setErr('No rooms were found in that file. Check it matches the template.')
      setRows(parsed)
    } catch { setErr('That file could not be read. Use the template, saved as .csv or .xlsx.') }
  }

  const run = async () => {
    setBusy(true); setErr(null)
    try {
      const values = valid.map((r) => r.value!)
      const { error } = await supabase.from('rooms').insert(values)   // all or nothing; floors are created from the floor number if missing
      if (error) throw error
      setDone({ added: values.length, unassigned: values.filter((v) => v.designation === 'unassigned').length })
      refresh()
    } catch (e) { setErr(campusError(e)) } finally { setBusy(false) }
  }

  if (done) {
    return (
      <Dialog title="Import rooms" onClose={onClose}>
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-semibold"><CheckCircle size={24} weight="fill" className="text-success" />{done.added} room{done.added === 1 ? '' : 's'} added</div>
          {done.unassigned > 0 && <p className="rounded-xl bg-accent-light p-3 text-sm text-warning">{done.unassigned} of them {done.unassigned === 1 ? 'is' : 'are'} <span className="font-semibold">Unassigned</span> and closed to booking until assigned.</p>}
          <Button className="w-full" onClick={onClose}>Done</Button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title="Import rooms" onClose={onClose} wide>
      <div className="space-y-4">
        <FileDrop hint="Excel or CSV · one row per room" disabled={!ready} onFile={(f) => void onFile(f)} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadText('roomwise-rooms-template.csv', ROOM_IMPORT_TEMPLATE)}><DownloadSimple size={20} />Download the template</Button>
        </div>
        {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}

        {rows && (
          <div className="space-y-3">
            <p className="text-sm"><span className="font-semibold text-success">{valid.length} ready</span>{invalid.length > 0 && <> · <span className="font-semibold text-danger">{invalid.length} with problems (will be skipped)</span></>}</p>
            {invalid.length > 0 && (
              <Card className="max-h-56 divide-y divide-line overflow-y-auto">
                {invalid.map((r) => (
                  <div key={r.line} className="flex gap-2 p-3 text-sm">
                    <WarningCircle size={20} className="mt-0.5 shrink-0 text-danger" />
                    <div className="min-w-0"><div className="font-semibold">Line {r.line}{r.shown.code ? ` · ${r.shown.code}` : ''}{r.shown.name ? ` · ${r.shown.name}` : ''}</div><ul className="text-ink-soft">{r.problems.map((p) => <li key={p}>{p}</li>)}</ul></div>
                  </div>
                ))}
              </Card>
            )}
            {valid.length > 0 && (
              <Card className="max-h-56 divide-y divide-line overflow-y-auto">
                {valid.map((r) => <div key={r.line} className="flex justify-between gap-2 px-3 py-2 text-sm"><span className="truncate"><span className="font-semibold">{r.value!.code}</span> · {r.value!.name}</span><span className="shrink-0 text-ink-soft">{r.value!.capacity} seats</span></div>)}
              </Card>
            )}
            <Button className="w-full" disabled={busy || valid.length === 0} onClick={() => void run()}>{busy ? 'Importing…' : valid.length ? `Import ${valid.length} room${valid.length === 1 ? '' : 's'}${invalid.length ? ` (skip ${invalid.length})` : ''}` : 'Nothing to import'}</Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}
