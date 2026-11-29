import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { PrintRow } from '../lib/printRows'

export interface PrintColumn { label: string; right?: boolean }

const fmtDate = (d: Date) => d.toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Manila' })

/**
 * Print and PDF layout shared by every list: institution name, title, one table, footer.
 * It lives outside the app (a portal on body), is invisible on screen, and replaces the app when printing,
 * so collapsed sections, filters and buttons never affect what is printed.
 */
// appendix: pages after the table; only the schedule import comparison report uses it (CLAUDE.md section 9 exception).
export function PrintSheet({ title, meta = [], columns, rows, empty = 'Nothing to print.', appendix }: { title: string; meta?: string[]; columns: PrintColumn[]; rows: PrintRow[]; empty?: string; appendix?: ReactNode }) {
  const [printed, setPrinted] = useState(() => new Date())
  // The date on the page is the moment of printing, not when the screen was opened.
  useEffect(() => { const on = () => setPrinted(new Date()); window.addEventListener('beforeprint', on); return () => window.removeEventListener('beforeprint', on) }, [])
  const date = fmtDate(printed)
  return createPortal(
    <div className={appendix ? 'print-sheet has-appendix' : 'print-sheet'} aria-hidden="true">
      <div className="ps-head">
        <p className="ps-org">GRANBY COLLEGES OF SCIENCE AND TECHNOLOGY</p>
        <h1>{title}</h1>
        <p className="ps-meta">{[...meta, `Printed ${date}`].join(' · ')}</p>
      </div>
      {rows.length ? (
        <table className="ps-table">
          <thead><tr>{columns.map((c) => <th key={c.label} scope="col" className={c.right ? 'is-right' : undefined}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => r.kind === 'group'
              ? <tr key={i} className="ps-group"><th colSpan={columns.length} scope="colgroup">{r.cells[0]}</th></tr>
              : <tr key={i} className={`ps-${r.kind}`}>{r.cells.map((c, j) => <td key={j} className={columns[j]?.right ? 'is-right' : undefined}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      ) : <p className="ps-empty">{empty}</p>}
      {appendix && <div className="ps-appendix">{appendix}</div>}
      <footer className="ps-foot">Granby Colleges of Science and Technology · {title}</footer>
    </div>,
    document.body,
  )
}
