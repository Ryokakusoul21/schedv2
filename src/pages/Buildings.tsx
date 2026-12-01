import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { QrCode, Archive, CourtBasketball, MicrophoneStage, WarningCircle, Buildings as BuildingsIcon, CaretRight, Clock, DoorOpen, ImageSquare, MapPin, PencilSimple, Stack, UsersThree, MagnifyingGlass, Plus, Rows, SquaresFour, Printer, TableIcon, UploadSimple } from '@phosphor-icons/react'
import { useBuildingPhotoUrls } from '../hooks/useCampus'
import { useBuildings, useFloors, useRoomList, useWrite, type Building } from '../hooks/useStaffData'
import { Dialog } from '../components/Dialog'
import { FormError } from '../components/form'
import { BUILDING_STATUSES, buildingStatusLabel, filterBuildings, fmtHours, PURPOSES, purposeLabel, sortBuildings, statsFor, summarize, type BuildingSort } from '../lib/campus'
import { downloadText } from '../lib/image'
import { BuildingDialog } from '../components/BuildingDialog'
import { ImportRoomsDialog } from '../components/ImportRoomsDialog'
import { VenueEditor } from '../components/VenueEditor'
import { VenueQrDialog, printVenueQr } from '../components/VenueQr'
import { ActionsMenu } from '../components/ActionsMenu'
import { DashboardTile } from '../components/DashboardFrame'
import { Button, Card, EmptyState, ErrorState, Skeleton, cx } from '../components/ui'
import { inputCls } from '../components/form'
import { PrintSheet } from '../components/PrintSheet'
import { useVenues, type Venue } from '../hooks/useVenues'
import { campuses } from '../lib/venues'
import { buildingCampus, toCsv } from '../lib/campus'

const VIEW_KEY = 'rw-buildings-view'
const readView = (): 'cards' | 'table' => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table' } catch { return 'table' } }

function VenueIdentity({ venue, showStatus = true }: { venue: Venue; showStatus?: boolean }) {
  const Icon = venue.kind === 'Court' ? CourtBasketball : MicrophoneStage
  return <div className="directory-identity">
    {venue.photo ? <img src={venue.photo} className="directory-thumb" alt="" /> : <span className="directory-thumb"><Icon size={20} aria-hidden="true" /></span>}
    <div><Link className="directory-name" to={'/venues/' + venue.id}>{venue.campus} {venue.kind}</Link>
      {showStatus && <p className="directory-meta">{venue.status}</p>}</div>
  </div>
}

function BuildingStatus({ building }: { building: Building }) {
  return <span className={cx('directory-status', `directory-status--${building.status}`)}><span aria-hidden="true" />{buildingStatusLabel(building.status)}</span>
}

function BuildingIdentity({ building, photo, thumbnail = true }: { building: Building; photo?: string; thumbnail?: boolean; onEdit?: () => void }) {
  return <div className="directory-identity">
    {thumbnail && (photo ? <img src={photo} alt="" className="directory-thumb" loading="lazy" /> : <span className="directory-thumb"><BuildingsIcon size={20} aria-hidden="true" /></span>)}
    <div className="min-w-0"><div className="directory-name-row"><Link to={`/buildings/${building.id}`} className="directory-name">{building.name}</Link><span className="directory-code">{building.code}</span></div><div className="directory-meta">{building.location}</div></div>
  </div>
}

function OperatingHours({ building }: { building: Building }) {
  return <div className="directory-operating"><Clock size={16} aria-hidden="true" /><div><span>Operating hours</span><p>{fmtHours(building.opens_at, building.closes_at)}</p></div></div>
}

function BuildingMetrics({ floors, rooms, seats }: { floors: number; rooms: number; seats: number }) {
  return <dl className="directory-counts"><div><dt>Floors</dt><dd>{floors}</dd></div><div><dt>Rooms</dt><dd>{rooms}</dd></div><div><dt>Seat capacity</dt><dd>{seats.toLocaleString()}<span className="directory-metric-unit"> seats</span></dd></div></dl>
}

export default function Buildings() {
  const buildings = useBuildings(), floors = useFloors(), rooms = useRoomList()
  const venueQuery = useVenues()
  const campusVenues = venueQuery.data ?? []
  const [qrVenue, setQrVenue] = useState<Venue | null>(null)
  const closeQrVenue = useCallback(() => setQrVenue(null), [])
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null)
  const [printError, setPrintError] = useState<unknown>()
  const closeVenue = useCallback(() => setEditingVenue(null), [])
  const navigate = useNavigate()
  /** Whole row opens the building; clicks on links, buttons and menus keep their own behaviour. */
  const rowOpen = (b: Building) => (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a,button,summary,details,input,select')) navigate(`/buildings/${b.id}`) }
  const photos = useBuildingPhotoUrls((buildings.data ?? []).map(b => b.photo_path))
  const [q, setQ] = useState(''), [purpose, setPurpose] = useState(''), [status, setStatus] = useState('')
  const [sort, setSort] = useState<BuildingSort>('code')
  const [view, setViewState] = useState(readView)
  const [archiving, setArchiving] = useState<Building | null>(null)
  const bw = useWrite('buildings', ['buildings'])
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState<Building | null>(null), [importing, setImporting] = useState(false)
  const setView = (v: 'cards' | 'table') => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v) } catch { /* storage blocked */ } }
  const all = buildings.data ?? [], fl = floors.data ?? [], rm = rooms.data ?? []
  const stats = useMemo(() => new Map(all.map(b => [b.id, statsFor(b, fl, rm)])), [all, fl, rm])
  const sum = useMemo(() => summarize(all, fl, rm), [all, fl, rm])
  const list = useMemo(() => (all[0]?.code === undefined ? [] : sortBuildings(filterBuildings(all, rm, { q, purpose, status }), sort, stats)), [all, rm, q, purpose, status, sort, stats])
  const groups = [...campuses, 'Unassigned campus'].map(campus => ({
    campus,
    buildings: list.filter(b => (buildingCampus(b) || 'Unassigned campus') === campus),
    venues: campusVenues.filter(v => v.campus === campus && !purpose
      && (!status || ({ Operational: 'operational', 'Under maintenance': 'limited', Closed: 'closed' })[v.status] === status)
      && (campus + ' ' + v.kind).toLowerCase().includes(q.trim().toLowerCase())),
  })).filter(g => g.buildings.length || g.venues.length)
  const columns = ['Campus', 'Facility', 'Facility type', 'Code', 'Location', 'Purpose', 'Status', 'Floors', 'Rooms', 'Capacity', 'Opens', 'Closes']
  const records = groups.flatMap(g => [
    ...g.buildings.map(b => {
      const s = stats.get(b.id)!
      return [g.campus, b.name, 'Building', b.code, b.location, purposeLabel(b.purpose), buildingStatusLabel(b.status), s.floors, s.rooms, s.seats, b.opens_at.slice(0, 5), b.closes_at.slice(0, 5)]
    }),
    ...g.venues.map(v => [g.campus, g.campus + ' ' + v.kind, v.kind, '', v.location, '', v.status, '', '', v.capacity, '', '']),
  ])
  const loading = venueQuery.isLoading || buildings.isLoading || floors.isLoading || rooms.isLoading
  const behind = all.length > 0 && all[0].code === undefined
  const error = behind ? new Error('Database update needed: apply migration 0009_campus_structure.sql.') : buildings.error ?? floors.error ?? rooms.error
  const actions = (b: Building) => <ActionsMenu compact accessibleLabel={`Actions for ${b.name}`}><button onClick={() => setEditing(b)}>Edit building</button></ActionsMenu>
  const venueActions = (v: Venue) => <div className="directory-row-actions">
    <button type="button" className="bd-icon" title="View or print QR code" aria-label={`QR code for ${v.campus} ${v.kind}`} onClick={() => setQrVenue(v)}><QrCode size={16} /></button>
    <button type="button" className="bd-icon" title={`Edit ${v.kind.toLowerCase()}`} aria-label={`Edit ${v.campus} ${v.kind}`} onClick={() => setEditingVenue(v)}><PencilSimple size={16} /></button>
    <ActionsMenu compact accessibleLabel={`Actions for ${v.campus} ${v.kind}`}>
      <Link to={'/venues/' + v.id + '#timetable'}>View timetable</Link>
      <button onClick={() => { setPrintError(null); void printVenueQr(v).catch(setPrintError) }}><Printer size={16} />Print QR code</button>
    </ActionsMenu>
    <Link className="venue-chevron" to={'/venues/' + v.id + '#timetable'} aria-label={`View ${v.campus} ${v.kind} details and timetable`}><CaretRight size={16} /></Link>
  </div>
  const compactVenue = (v: Venue) => <div className="venue-summary">
    <VenueIdentity venue={v} />
    <p className="directory-meta">{v.kind} / Capacity: {v.capacity || 'Not recorded'}</p>
    {venueActions(v)}
  </div>
  const openBuilding = (b: Building) => <Link to={`/buildings/${b.id}`} className="directory-open" aria-label={`View floors & rooms in ${b.name}`}>View floors &amp; rooms</Link>
  const photo = (b: Building) => (b.photo_path ? photos.data?.get(b.photo_path) : undefined) ?? undefined
  const clear = () => { setQ(''); setPurpose(''); setStatus('') }

  return <div className="workspace-page workspace-page--wide building-directory building-directory--full">
    <PrintSheet title="Campus Facilities" meta={q || purpose || status ? ['Filtered list'] : []}
      columns={columns.map(label => ({ label }))} rows={records.map(cells => ({ kind: 'row', cells }))} empty="No facilities to print." />
    <div className="directory-heading"><div><h1>Campus Facilities</h1></div><div className="flex flex-wrap gap-2 print:hidden"><Link to="/campus-3d?mode=fac" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-primary"><Stack size={18} />3D campus view</Link><Button onClick={() => setAdding(true)}><Plus size={18} />Add building</Button></div></div>
    {!error && <section className="campus-metrics directory-stats" aria-label="Campus totals">{loading ? [0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-32" />) : <>
      <DashboardTile label="Buildings" value={sum.buildings.toLocaleString()} icon={<BuildingsIcon size={18} />} note={sum.operational < sum.buildings ? `${sum.buildings - sum.operational} not fully operational` : undefined} />
      <DashboardTile label="Courts" value={venueQuery.isError ? "—" : String(campusVenues.filter(v => v.kind === "Court").length)} icon={<MapPin size={18} />} />
      <DashboardTile label="Stages" value={venueQuery.isError ? "—" : String(campusVenues.filter(v => v.kind === "Stage").length)} icon={<MapPin size={18} />} />
      <DashboardTile label="Floors" value={sum.floors.toLocaleString()} icon={<Stack size={18} />} />
      <DashboardTile label="Rooms" value={sum.rooms.toLocaleString()} icon={<DoorOpen size={18} />} note={sum.notOpenRooms > 0 ? `${sum.notOpenRooms} closed to booking` : undefined} />
      <DashboardTile label="Seats" value={sum.seats.toLocaleString()} icon={<UsersThree size={18} />} />
    </>}</section>}
    <section className="directory-browser" aria-label="Building directory">
    <div className="directory-toolbar print:hidden">
      <div className="directory-search"><MagnifyingGlass size={18} aria-hidden="true" /><input type="search" aria-label="Search facilities" placeholder="Search campuses, facilities or rooms" value={q} onChange={e => setQ(e.target.value)} className={inputCls} /></div>
      <select aria-label="Filter by purpose" value={purpose} onChange={e => setPurpose(e.target.value)} className={`${inputCls} workspace-filter`}><option value="">All purposes</option>{PURPOSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)} className={`${inputCls} workspace-filter`}><option value="">All statuses</option>{BUILDING_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {groups.length > 0 && (q || purpose || status) && <button className="directory-clear" onClick={clear}>Clear filters</button>}
      <div className="directory-toolbar-end"><label className="directory-sort"><span>Sort by</span><select aria-label="Sort buildings" value={sort} onChange={e => setSort(e.target.value as BuildingSort)}><option value="code">Building code</option><option value="name">Name</option><option value="rooms">Most rooms</option><option value="seats">Most seats</option></select></label>
      <div role="group" aria-label="View" className="directory-view">{([['table', 'List', Rows], ['cards', 'Cards', SquaresFour]] as const).map(([v, l, Icon]) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}><Icon size={16} />{l}</button>)}</div>
    <ActionsMenu label="Tools"><button onClick={() => setImporting(true)}><UploadSimple size={18} />Import rooms</button><button disabled={!groups.length || loading || !!error} onClick={() => downloadText('campus-facilities.csv', toCsv([columns, ...records]))}><TableIcon size={18} />Export spreadsheet</button><button onClick={() => window.print()}><Printer size={18} />Print or save as PDF</button></ActionsMenu></div>
    </div>
    <FormError error={printError} />
    {venueQuery.isError && <ErrorState message={'Could not load courts and stages. ' + venueQuery.error.message} onRetry={() => venueQuery.refetch()} />}
    <p role="status" className="sr-only">{loading ? 'Loading buildings' : `${records.length} facilities`}</p>
    {error ? <ErrorState message={(error as Error).message} onRetry={() => { void buildings.refetch(); void floors.refetch(); void rooms.refetch() }} /> : loading ? <div className="space-y-3" role="status" aria-label="Loading directory">{[0, 1, 2].map(i => <Skeleton key={i} className="h-24" />)}</div>
      : !groups.length ? <Card><EmptyState icon={<MagnifyingGlass size={26} />} title="No facilities match" hint="Try another search or clear the filters." action={<Button variant="outline" onClick={clear}>Clear filters</Button>} /></Card>
      : groups.map(({ campus, buildings: list, venues }) => <section key={campus} className={view === 'cards' ? 'campus-card-section' : 'space-y-3 mt-4'}>
        <h2 className="text-lg font-semibold">{campus}</h2>
        {view === 'cards' ? <>
          {list.length > 0 && <div className="bcard-grid">{list.map(b => {
            const s = stats.get(b.id)!, url = photo(b)
            return <article className="bcard print-keep" key={b.id} aria-label={b.name}>
              <header className="bcard-header">
                <span className="bcard-thumbnail">{url ? <img src={url} alt="" loading="lazy" /> : <BuildingsIcon size={22} aria-hidden="true" />}</span>
                <div className="bcard-identity">
                  <div className="bcard-title"><h3><Link to={`/buildings/${b.id}`}>{b.name}</Link></h3><BuildingStatus building={b} /></div>
                  <p>{[b.code, purposeLabel(b.purpose), b.location].filter(Boolean).join(' · ')}</p>
                </div>
                <ActionsMenu compact accessibleLabel={`Actions for ${b.name}`}>
                  <button onClick={() => setEditing(b)}><PencilSimple size={18} />Edit details</button>
                  <button onClick={() => setEditing(b)}><ImageSquare size={18} />{url ? 'Change photo' : 'Add photo'}</button>
                  <button className="bcard-danger" onClick={() => setArchiving(b)}><Archive size={18} />Archive building</button>
                </ActionsMenu>
              </header>
              <p className="bcard-stats"><span><strong>{s.rooms}</strong> room{s.rooms === 1 ? '' : 's'}</span><span><strong>{s.floors}</strong> floor{s.floors === 1 ? '' : 's'}</span><span><strong>{s.seats.toLocaleString()}</strong> seat{s.seats === 1 ? '' : 's'}</span></p>
              {s.notOpen > 0 && <p className="bcard-warn"><WarningCircle size={15} aria-hidden="true" />{s.notOpen} room{s.notOpen === 1 ? '' : 's'} closed to booking</p>}
              <footer className="bcard-foot"><Clock size={15} aria-hidden="true" />Open {fmtHours(b.opens_at, b.closes_at)}</footer>
            </article>
          })}</div>}
          {venues.length > 0 && <ul className="campus-venues" aria-label={`${campus} venues`}>
            {venues.map(v => <li className="venue-entry" key={v.id}>{compactVenue(v)}</li>)}
          </ul>}
        </>
      : <>
        <div className="directory-table-wrap"><table className="directory-table"><caption className="sr-only">Campus buildings, room counts, capacity, and operational status</caption><thead><tr>{['Facility', 'Facility type', 'Floors', 'Rooms', 'Capacity', 'Status', 'Opening hours'].map(h => <th scope="col" key={h} className={h === 'Opening hours' ? 'directory-hours' : undefined}>{h}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{list.map(b => { const s = stats.get(b.id)!; return <tr key={b.id} className="directory-row-link" onClick={rowOpen(b)}>
          <th scope="row"><BuildingIdentity building={b} photo={photo(b)} onEdit={() => setEditing(b)} /></th><td>Building</td><td>{s.floors}</td><td>{s.rooms}{s.notOpen > 0 && <span className="directory-not-open">{s.notOpen} not open</span>}</td><td>{s.seats.toLocaleString()}</td><td><div className="directory-status-cell"><BuildingStatus building={b} /><span className="directory-chip">{purposeLabel(b.purpose)}</span></div></td><td className="directory-hours whitespace-nowrap">{fmtHours(b.opens_at, b.closes_at)}</td><td><div className="directory-row-actions">{actions(b)}<CaretRight size={16} className="directory-chevron" aria-hidden="true" /></div></td>
        </tr> })}{venues.map(v => <tr key={v.id}><th scope="row"><VenueIdentity venue={v} showStatus={false} /></th><td>{v.kind}</td><td colSpan={2} /><td>{v.capacity || 'Not recorded'}</td><td>{v.status}</td><td /><td>{venueActions(v)}</td></tr>)}</tbody></table></div>
        <ul className="directory-mobile">{list.map(b => { const s = stats.get(b.id)!; return <li key={b.id} className="print-keep"><div className="directory-card-heading"><BuildingIdentity building={b} photo={photo(b)} onEdit={() => setEditing(b)} />{actions(b)}</div><div className="directory-card-status"><BuildingStatus building={b} /><span>{purposeLabel(b.purpose)}</span></div><BuildingMetrics floors={s.floors} rooms={s.rooms} seats={s.seats} />{s.notOpen > 0 && <p className="directory-booking-note text-sm text-warning">{s.notOpen} rooms not open for booking</p>}<div className="directory-card-footer"><OperatingHours building={b} />{openBuilding(b)}</div></li> })}{venues.map(v => <li key={v.id}>{compactVenue(v)}</li>)}</ul>
      </>}</section>)}
    </section>
    {qrVenue && <VenueQrDialog venue={qrVenue} close={closeQrVenue} />}
    {editingVenue && <VenueEditor venue={editingVenue} close={closeVenue} />}
    {adding && <BuildingDialog onClose={() => setAdding(false)} />}{editing && <BuildingDialog building={editing} onClose={() => setEditing(null)} />}{importing && <ImportRoomsDialog onClose={() => setImporting(false)} />}
    {archiving && <Dialog title={`Archive ${archiving.name}?`} onClose={() => setArchiving(null)}>
      <p className="text-sm text-ink-soft">Hidden from the directory and room search. Rooms and booking history are kept.</p>
      <FormError error={bw.update.error} />
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => setArchiving(null)}>Cancel</Button>
        <Button variant="danger" disabled={bw.update.isPending} onClick={() => bw.update.mutate({ id: archiving.id, patch: { active: false } }, { onSuccess: () => setArchiving(null) })}>Archive building</Button></div>
    </Dialog>}
  </div>
}
