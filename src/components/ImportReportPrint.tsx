import type React from 'react'
import { PrintSheet } from './PrintSheet'
import type { ExtractedPage } from '../lib/pdfGrid'
import type { Report } from '../lib/importReport'
import { badgeSvg, sheetSvg, type Mark, type Sheet } from '../lib/importLayout'

/** Schedule import comparison: the numbered difference table, then one landscape page per section with problems. */
export function ImportReportPrint({ report, pages, sheets, images, marks }: {
  report: Report; pages: ExtractedPage[]; sheets: (Sheet | null)[]; images: Map<number, string>; marks: Map<string, Mark>
}) {
  const appendix = report.sections.map((s) => {
    const page = pages.find((p) => p.page === s.page), sheet = sheets.find((x) => x?.page === s.page)
    const nums = report.numbers.get(s.page) ?? new Map<string, number>()
    if (!page || !sheet) return null
    const ratio = { '--ratio': String(page.width / page.height) } as React.CSSProperties
    return (
      <section key={s.page} className="ps-pair">
        <h2>{s.section}</h2>
        <div className="ps-pair-row">
          <figure>
            <figcaption>In the PDF</figcaption>
            <div className="ps-page" style={ratio}>
              {images.get(s.page) && <img src={images.get(s.page)} alt="" />}
              <div className="ps-overlay" dangerouslySetInnerHTML={{ __html: badgeSvg(page, nums, marks) }} />
            </div>
          </figure>
          <figure>
            <figcaption>Imported</figcaption>
            <div className="ps-page" style={ratio} dangerouslySetInnerHTML={{ __html: sheetSvg(sheet, marks, nums) }} />
          </figure>
        </div>
      </section>
    )
  })
  return <PrintSheet title={report.title} meta={report.meta} columns={report.columns} rows={report.rows} empty="No problems found." appendix={appendix} />
}
