import { createPortal } from 'react-dom'
import type { SectionSchedule } from '../lib/sectionSchedule'
import { fmtTime } from '../lib/format'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAY_INDEX = [1, 2, 3, 4, 5, 6]
const MINUTES_START = 6 * 60
const SLOT_COUNT = 32
const minute = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
const dayName = (day: number | null) => day === null ? '' : DAYS[DAY_INDEX.indexOf(day)]
const clockLabel = (minutes: number) => fmtTime(new Date(`2020-01-01T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00+08:00`))

function Page({ section, term }: { section: SectionSchedule; term: string }) {
  const classes = section.classes.filter(row => row.day !== null && row.start && row.end).sort((a, b) => (a.day ?? 0) - (b.day ?? 0) || a.start.localeCompare(b.start))
  return <article className="section-schedule-page">
    <header className="section-schedule-heading">
      <h1>GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY</h1>
      <h2>{section.program}</h2>
      <p>{term}</p>
      <strong>SCHEDULE OF CLASSES</strong>
    </header>
    <dl className="section-schedule-meta">
      <div><dt>Program</dt><dd>{section.program}</dd></div>
      <div><dt>Year</dt><dd>{section.year || 'Not provided'}</dd></div>
      <div><dt>Section</dt><dd>{section.section}</dd></div>
      <div><dt>Adviser</dt><dd>{section.adviser || 'Not provided'}</dd></div>
      <div><dt>No. of Students</dt><dd>{section.studentCount ?? 'Not provided'}</dd></div>
    </dl>
    <div className="section-schedule-grid" style={{ gridTemplateRows: `24px repeat(${SLOT_COUNT}, minmax(15px, 1fr))` }}>
      <b className="section-grid-time-head">TIME</b>
      {DAYS.map((day, index) => <b key={day} className="section-grid-day-head" style={{ gridColumn: index + 2, gridRow: 1 }}>{day.toUpperCase()}</b>)}
      {Array.from({ length: SLOT_COUNT }, (_, slot) => <div key={`time-${slot}`} className="section-grid-time" style={{ gridColumn: 1, gridRow: slot + 2 }}>{clockLabel(MINUTES_START + slot * 30)}</div>)}
      {Array.from({ length: SLOT_COUNT * DAYS.length }, (_, cell) => {
        const slot = Math.floor(cell / DAYS.length), day = cell % DAYS.length
        return <div key={`cell-${cell}`} className="section-grid-cell" style={{ gridColumn: day + 2, gridRow: slot + 2 }} />
      })}
      {classes.map((row, index) => {
        const day = DAY_INDEX.indexOf(row.day!)
        if (day < 0) return null
        const start = Math.max(0, Math.floor((minute(row.start) - MINUTES_START) / 30))
        const end = Math.min(SLOT_COUNT, Math.max(start + 1, Math.ceil((minute(row.end) - MINUTES_START) / 30)))
        if (start >= SLOT_COUNT || end <= 0) return null
        return <div key={`${row.course_code}-${row.subject}-${row.day}-${row.start}-${index}`} className="section-grid-event" style={{ gridColumn: day + 2, gridRow: `${start + 2} / ${end + 2}` }}>
          {row.course_code && <b>{row.course_code}</b>}<strong>{row.subject}</strong><span>{fmtTime(new Date(`2020-01-01T${row.start}:00+08:00`))} – {fmtTime(new Date(`2020-01-01T${row.end}:00+08:00`))}</span><span>{row.room_text || row.room_id || (row.no_room ? 'No room needed' : '')}</span><span>{row.instructor || 'Instructor not provided'}</span>
        </div>
      })}
    </div>
    <table className="section-subject-table"><thead><tr><th>SUBJ CODE</th><th>SUBJECT TITLE</th><th>UNITS</th><th>INSTRUCTORS</th></tr></thead><tbody>
      {[...new Map(section.classes.map(row => [`${row.course_code ?? ''}|${row.subject}|${row.instructor ?? ''}`, row])).values()].map((row, index) => <tr key={`${row.course_code}-${row.subject}-${index}`}><td>{row.course_code || '—'}</td><td>{row.subject}</td><td>{row.units ?? '—'}</td><td>{row.instructor || '—'}</td></tr>)}
    </tbody></table>
  </article>
}

export function SectionSchedulePrint({ sections, term, rooms, printing = false }: { sections: SectionSchedule[]; term: string; rooms: { id: string; code: string; name: string }[]; printing?: boolean }) {
  const pages = sections.map(section => <Page key={`${section.program}-${section.year}-${section.section}`} section={{ ...section, classes: section.classes.map(row => ({ ...row, room_text: rooms.find(room => room.id === row.room_id)?.code ?? row.room_text })) }} term={term} />)
  const content = <div className="section-schedule-booklet">{pages}</div>
  return <><div className="section-schedule-screen" aria-label="Section schedule PDF preview">{pages.map((page, index) => <div key={`${sections[index].program}-${sections[index].year}-${sections[index].section}`} className="section-schedule-scroll">{page}</div>)}</div>{printing && createPortal(content, document.body)}</>
}
