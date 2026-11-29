// Browser harness for the Stage 8 print test: runs the full import chain on a PDF URL and mounts the comparison report.
import { createRoot } from 'react-dom/client'
import { readSchedulePdf, renderPageImages } from '../src/lib/pdfRead'
import { buildImport } from '../src/lib/importMatch'
import { checkImport } from '../src/lib/importCheck'
import { cellMarks, diffImport } from '../src/lib/importDiff'
import { layoutSheet } from '../src/lib/importLayout'
import { buildReport } from '../src/lib/importReport'
import { ImportReportPrint } from '../src/components/ImportReportPrint'
import '../src/styles/print.css'

export async function mount(url: string, rooms: { id: string; code: string; short_code: string; name: string; capacity: number }[]) {
  const blob = await (await fetch(url)).blob()
  const pages = await readSchedulePdf(blob)
  const m = buildImport(pages, rooms)
  const issues = [...m.issues, ...checkImport(pages, m.classes, rooms)]
  const diffs = diffImport(pages, m.classes, (id) => id, (id) => rooms.find((r) => r.id === id)?.name)
  const report = buildReport(pages, issues, diffs, { file: 'UPDATED CLASS SCHEDULE 1ST SEM SY2627.pdf' })
  const images = await renderPageImages(blob, report.sections.map((s) => s.page))
  const marks = cellMarks(diffs, issues)
  const sheets = pages.map((p) => layoutSheet(p, m.classes, (id) => id))
  const host = document.createElement('div'); document.body.appendChild(host)
  createRoot(host).render(<ImportReportPrint report={report} pages={pages} sheets={sheets} images={images} marks={marks} />)
  await new Promise((r) => setTimeout(r, 500))
  return { sections: report.sections.length, rows: report.rows.length }
}
